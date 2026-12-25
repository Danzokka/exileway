//! Reads the items and the amounts of a stash tab from one picture, on this machine.

mod icons;
mod slots;
mod text;

pub use icons::Icon;
pub use image;
use image::imageops::{self, FilterType};
use image::RgbImage;
pub use slots::Area;
use std::thread;

/// Side of a square in a game with 1080 lines, the size of the known letters.
const SIDE: u32 = 53;
/// Below this no icon is similar enough.
const KNOWN: f32 = 0.82;
const CLEAR_LEAD: f32 = 0.04;

/// What one square of the tab shows.
#[derive(Debug, Clone, PartialEq)]
pub struct Square {
    /// Where it is in the picture.
    pub area: Area,
    /// Index of the icon, when one is similar enough.
    pub icon: Option<usize>,
    /// Whether that icon is far ahead of the others.
    pub is_clear: bool,
    /// Amount written over the item; items that do not pile up have none.
    pub amount: Option<u64>,
    /// Whether every digit was clear.
    pub is_amount_clear: bool,
    /// Grade or level written as a Roman numeral.
    pub grade: Option<u32>,
    /// False when something is written there and it is not clear what.
    pub is_grade_clear: bool,
    /// How alike the icon is, and the one after it.
    pub scores: (f32, f32),
}

/// How many squares with an item the picture has, without saying which.
pub fn count_squares(picture: &RgbImage) -> usize {
    slots::find(picture).len()
}

/// Reads every square that holds an item. No squares means that the picture has no stash tab.
pub fn read(picture: &RgbImage, icons: &[Icon]) -> Vec<Square> {
    let areas = slots::find(picture);
    let share = areas.len().div_ceil(thread::available_parallelism().map_or(1, usize::from)).max(1);
    thread::scope(|scope| {
        let read = |part: &[Area]| part.iter().map(|area| square(picture, *area, icons)).collect::<Vec<_>>();
        let parts: Vec<_> = areas.chunks(share).map(|part| scope.spawn(move || read(part))).collect();
        parts.into_iter().flat_map(|part| part.join().unwrap_or_default()).collect()
    })
}

fn square(picture: &RgbImage, area: Area, icons: &[Icon]) -> Square {
    let cut = imageops::crop_imm(picture, area.x, area.y, area.side, area.side).to_image();
    let normal = if area.side.abs_diff(SIDE) <= 1 { cut } else { imageops::resize(&cut, SIDE, SIDE, FilterType::CatmullRom) };
    let gray = imageops::grayscale(&normal);
    let part = |x, y, w: u32, h: u32| imageops::crop_imm(&gray, x, y, w.min(gray.width() - x), h.min(gray.height() - y)).to_image();
    let amount = text::amount(&part(0, 0, 44, 20));
    let ranked = icons::rank(&icons::shrink(&normal), icons);
    let icon = ranked.first().filter(|r| r.1 >= KNOWN).map(|r| r.0);
    let (grade, is_grade_clear) = icon.map_or((None, true), |i| text::grade(&part(14, 28, 39, 25), &icons[i].grades));
    let score = |n: usize| ranked.get(n).map_or(0.0, |r| r.1);
    Square {
        area,
        icon,
        is_clear: score(0) - score(1) >= CLEAR_LEAD,
        is_amount_clear: amount.as_ref().is_some_and(|a| a.sure),
        amount: amount.and_then(|a| a.text.parse().ok()),
        grade,
        is_grade_clear,
        scores: (score(0), score(1)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgb, Rgba, RgbaImage};

    /// Not the art of the game: each one is a disc with its own colour and hole.
    fn art(color: [u8; 3], hole: i32) -> RgbaImage {
        RgbaImage::from_fn(108, 108, |x, y| {
            let (dx, dy) = (x as i32 - 54, y as i32 - 54);
            let far = dx * dx + dy * dy;
            let is_hole = dx > 0 && dx < hole && dy.abs() < hole;
            Rgba([color[0], color[1], color[2], if far < 44 * 44 && !is_hole { 255 } else { 0 }])
        })
    }

    fn tab(items: &[(&RgbaImage, &str, &str)]) -> RgbImage {
        let mut picture = RgbImage::from_pixel(80 * items.len() as u32 + 40, 100, Rgb([40, 34, 26]));
        for (n, (art, amount, grade)) in items.iter().enumerate() {
            let mut square = RgbaImage::from_pixel(SIDE, SIDE, Rgba([12, 12, 60, 255]));
            imageops::overlay(&mut square, &imageops::resize(*art, SIDE, SIDE, FilterType::Triangle), 0, 0);
            text::write(&mut square, amount, grade);
            let square = image::DynamicImage::ImageRgba8(square).to_rgb8();
            imageops::replace(&mut picture, &square, 20 + 80 * n as i64, 20);
        }
        picture
    }

    #[test]
    fn reads_items_amounts_and_grades() {
        let (gold, red) = (art([220, 180, 70], 0), art([200, 40, 30], 22));
        let icons = [Icon::new(&gold, vec![2, 3]), Icon::new(&red, Vec::new())];
        let picture = tab(&[(&gold, "1,204", "III"), (&red, "37", ""), (&gold, "8", "II"), (&gold, "56", "")]);
        let read = read(&picture, &icons);
        let seen: Vec<_> = read.iter().map(|s| (s.icon, s.amount, s.grade)).collect();
        assert_eq!(
            seen,
            [(Some(0), Some(1204), Some(3)), (Some(1), Some(37), None), (Some(0), Some(8), Some(2)), (Some(0), Some(56), None)]
        );
        assert!(read.iter().all(|s| s.is_clear && s.is_grade_clear), "{read:?}");
    }

    #[test]
    fn unknown_item_has_no_name() {
        let icons = [Icon::new(&art([220, 180, 70], 0), Vec::new())];
        assert_eq!(read(&tab(&[(&art([30, 200, 60], 30), "4", "")]), &icons)[0].icon, None);
    }

    #[test]
    fn picture_without_a_tab_has_no_squares() {
        assert_eq!(count_squares(&RgbImage::from_pixel(300, 300, Rgb([40, 34, 26]))), 0);
    }
}
