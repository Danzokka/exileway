//! Which priced items a picture of a stash tab shows, and how many of each. The picture never leaves the machine.

use crate::prices::{self, Prices, Quote, ICONS};
use crate::root::write_atomic;
use crate::{Error, Result, Root};
use base64::{engine::general_purpose::STANDARD, Engine};
use exileway_pob::Character;
use exileway_trade::DEFAULT_LEAGUE;
use exileway_vision::image::codecs::jpeg::JpegEncoder;
use exileway_vision::image::{self, RgbImage};
use exileway_vision::{Icon, Square};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;

const FOLDER: &str = "cache/market-icons";
const TIMEOUT: Duration = Duration::from_secs(15);
const DOWNLOADS: usize = 8;
const JPEG_QUALITY: u8 = 88;

/// Items of the exchange that share one picture and differ only by the grade.
struct Family<'a> {
    names: Vec<&'a str>,
}

impl Family<'_> {
    /// An item with its own picture has no numeral, unless it is one level of a gem.
    fn is_graded(&self) -> bool {
        self.names.len() > 1 || self.names[0].contains(" (Level ")
    }

    fn grades(&self) -> Vec<u32> {
        self.names.iter().filter(|_| self.is_graded()).filter_map(|name| grade_of(name)).collect()
    }

    fn named(&self, grade: Option<u32>) -> Option<&str> {
        if !self.is_graded() {
            return Some(self.names[0]);
        }
        let mut same = self.names.iter().filter(|name| grade_of(name) == grade);
        same.next().filter(|_| same.next().is_none()).copied()
    }
}

/// Numeral that the game writes over the picture of this item.
fn grade_of(name: &str) -> Option<u32> {
    if let Some((_, level)) = name.split_once(" (Level ") {
        return level.trim_end_matches(')').parse().ok();
    }
    [("Greater ", 2), ("Perfect ", 3)].iter().find(|(prefix, _)| name.starts_with(prefix)).map(|(_, grade)| *grade)
}

fn families(quotes: &[Quote]) -> BTreeMap<&str, Family<'_>> {
    let mut all: BTreeMap<&str, Family<'_>> = BTreeMap::new();
    for quote in quotes {
        if let Some(icon) = &quote.icon {
            all.entry(icon).or_insert_with(|| Family { names: Vec::new() }).names.push(&quote.name);
        }
    }
    all
}

/// Reads a picture file, as pasted by the player.
///
/// # Errors
///
/// Fails when it is not a picture, when there is no stash tab in it or without prices.
pub fn read_file(root: &Root, bytes: &[u8]) -> Result<Value> {
    let picture = image::load_from_memory(bytes).map_err(|_| Error::NotAPicture)?.to_rgb8();
    read(root, &picture)
}

/// Reads the items of the stash tab in a picture.
///
/// # Errors
///
/// Fails when there is no stash tab in it or without prices.
pub fn read(root: &Root, picture: &RgbImage) -> Result<Value> {
    let picture = without_inventory(picture);
    if exileway_vision::count_squares(&picture) == 0 {
        return Err(Error::NoStashTab);
    }
    let league = Character::load(&root.active_build()?)?.league.unwrap_or_else(|| DEFAULT_LEAGUE.into());
    let Prices { quotes, .. } = prices::load(root, &league).ok_or(Error::NoPrices(league))?;
    let families = families(&quotes);
    let icons = icons(&root.as_path().join(FOLDER), &families);
    let (known, icons): (Vec<&Family<'_>>, Vec<Icon>) = icons.into_iter().unzip();
    let squares = exileway_vision::read(&picture, &icons);
    if squares.iter().all(|s| s.icon.is_none()) {
        return Err(Error::NoStashTab);
    }
    let mut jpeg = Vec::new();
    picture.write_with_encoder(JpegEncoder::new_with_quality(&mut jpeg, JPEG_QUALITY)).map_err(|_| Error::NotAPicture)?;
    Ok(json!({
        "picture": format!("data:image/jpeg;base64,{}", STANDARD.encode(jpeg)),
        "width": picture.width(),
        "height": picture.height(),
        "squares": squares.iter().map(|s| described(s, &known)).collect::<Vec<_>>(),
    }))
}

fn described(square: &Square, known: &[&Family<'_>]) -> Value {
    let family = square.icon.map(|i| known[i]);
    let name = family.and_then(|f| f.named(square.grade));
    let is_sure = name.is_some() && square.is_clear && square.is_grade_clear && square.is_amount_clear;
    json!({
        "x": square.area.x, "y": square.area.y, "side": square.area.side,
        "name": name, "names": family.map_or(&[][..], |f| &f.names),
        "count": square.amount.unwrap_or(1), "sure": is_sure,
    })
}

/// The stash is at the left of the window, and the inventory, with the same squares, at the right.
fn without_inventory(picture: &RgbImage) -> RgbImage {
    let (width, height) = picture.dimensions();
    let is_window = width * 5 > height * 6;
    let stash = if is_window { width.min(height * 65 / 100) } else { width };
    image::imageops::crop_imm(picture, 0, 0, stash, height).to_image()
}

/// Pictures of the items, downloaded on the first time. One that fails is only not recognised.
fn icons<'a>(folder: &Path, families: &'a BTreeMap<&str, Family<'a>>) -> Vec<(&'a Family<'a>, Icon)> {
    let _ = fs::create_dir_all(folder);
    let agent = ureq::Agent::new_with_config(ureq::Agent::config_builder().timeout_global(Some(TIMEOUT)).user_agent("ExileWay").build());
    let one = |url: &str| -> Option<image::RgbaImage> {
        let file = folder.join(file_name(url)?);
        let bytes = match fs::read(&file) {
            Ok(bytes) => bytes,
            Err(_) => {
                let bytes = agent.get(url).call().ok()?.into_body().read_to_vec().ok()?;
                let _ = write_atomic(&file, &bytes);
                bytes
            }
        };
        Some(image::load_from_memory(&bytes).ok()?.to_rgba8())
    };
    let all: Vec<(&&str, &Family<'a>)> = families.iter().collect();
    let one = &one;
    thread::scope(|scope| {
        let parts: Vec<_> = all
            .chunks(all.len().div_ceil(DOWNLOADS).max(1))
            .map(|part| {
                scope.spawn(move || part.iter().filter_map(|(url, f)| Some((*f, Icon::new(&one(url)?, f.grades())))).collect::<Vec<_>>())
            })
            .collect();
        parts.into_iter().flat_map(|part| part.join().unwrap_or_default()).collect()
    })
}

/// The path of the address as one safe file name.
fn file_name(url: &str) -> Option<PathBuf> {
    let path = url.strip_prefix(ICONS)?.split('?').next()?;
    let safe: String = path.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
    let tail = safe.len().saturating_sub(150);
    Some(safe[tail..].into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grade_picks_one_item_of_the_family() {
        let orbs = Family { names: vec!["Chaos Orb", "Perfect Chaos Orb", "Greater Chaos Orb"] };
        assert_eq!(
            [None, Some(2), Some(3)].map(|g| orbs.named(g)),
            [Some("Chaos Orb"), Some("Greater Chaos Orb"), Some("Perfect Chaos Orb")]
        );
        let gems = Family { names: vec!["Uncut Skill Gem (Level 18)", "Uncut Skill Gem (Level 19)"] };
        assert_eq!((gems.grades(), gems.named(Some(19)), gems.named(None)), (vec![18, 19], Some("Uncut Skill Gem (Level 19)"), None));
        assert_eq!(Family { names: vec!["Greater Jeweller's Orb"] }.named(None), Some("Greater Jeweller's Orb"));
        assert_eq!(Family { names: vec!["Rune of Blades", "Rune of Dueling"] }.named(None), None);
    }

    #[test]
    fn inventory_stays_out() {
        assert_eq!(without_inventory(&RgbImage::new(1920, 1080)).width(), 702);
        assert_eq!(without_inventory(&RgbImage::new(642, 686)).width(), 642);
    }

    #[test]
    fn icon_never_leaves_its_folder() {
        assert_eq!(file_name("https://assets.poe.ninja/gen/../a.webp?x=1"), Some("gen----a-webp".into()));
        assert_eq!(file_name("https://elsewhere.net/a.webp"), None);
    }
}
