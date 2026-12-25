//! Reads the white numbers with a black outline that the game writes over an item.

use image::GrayImage;
use std::collections::HashSet;
use std::sync::LazyLock;

const LIKELY: f32 = 0.70;
/// Something this alike next to a digit may be another one that was not read.
const POSSIBLE: f32 = 0.55;
/// Below this a digit is shown to the person as uncertain.
const SURE: f32 = 0.82;
const LONGER: f32 = 0.09;
const MOST_GAP: i32 = 3;

struct Glyph {
    symbol: char,
    cells: Vec<(i32, i32, bool)>,
    ink: (i32, i32),
}

static DIGITS: LazyLock<Vec<Glyph>> = LazyLock::new(|| glyphs(include_str!("glyphs.txt")));
static NUMERALS: LazyLock<Vec<Glyph>> = LazyLock::new(|| glyphs(include_str!("numerals.txt")));

/// Every glyph starts at the same height, so the ones that go below the line keep their place.
fn glyphs(text: &str) -> Vec<Glyph> {
    let mut all: Vec<Glyph> = Vec::new();
    let mut y = 0;
    for line in text.lines() {
        if line.len() == 1 {
            all.push(Glyph { symbol: line.chars().next().unwrap_or(' '), cells: Vec::new(), ink: (i32::MAX, 0) });
            y = 0;
            continue;
        }
        let Some(glyph) = all.last_mut() else { continue };
        for (x, cell) in (0..).zip(line.bytes()).filter(|(_, cell)| *cell != b'.') {
            glyph.cells.push((x, y, cell == b'#'));
            if cell == b'#' {
                glyph.ink = (glyph.ink.0.min(x), glyph.ink.1.max(x));
            }
        }
        y += 1;
    }
    all
}

/// A text that was found, and whether every part of it was clear.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Reading {
    pub(crate) text: String,
    pub(crate) sure: bool,
}

struct Match {
    symbol: char,
    score: f32,
    weight: f32,
    ink: (i32, i32),
}

/// How much the pixels look like the glyph, from -1 to 1.
fn likeness(image: &GrayImage, glyph: &Glyph, left: i32, top: i32) -> f32 {
    let (mut n, mut ink, mut sum, mut squares, mut product) = (0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
    for (x, y, on) in &glyph.cells {
        let (x, y) = (left + x, top + y);
        if x < 0 || y < 0 || x >= image.width() as i32 || y >= image.height() as i32 {
            continue;
        }
        let value = f32::from(image.get_pixel(x as u32, y as u32).0[0]) / 255.0;
        n += 1.0;
        sum += value;
        squares += value * value;
        if *on {
            ink += 1.0;
            product += value;
        }
    }
    let spread = (squares - sum * sum / n) * (ink - ink * ink / n);
    if spread <= 0.05 || n < glyph.cells.len() as f32 * 0.9 {
        return 0.0;
    }
    (product - sum * ink / n) / spread.sqrt()
}

fn matches(image: &GrayImage, glyphs: &[Glyph], tops: std::ops::RangeInclusive<i32>) -> Vec<Match> {
    let mut found = Vec::new();
    for glyph in glyphs {
        for left in -1..image.width() as i32 {
            let score = tops.clone().map(|top| likeness(image, glyph, left, top)).fold(0.0, f32::max);
            if score >= POSSIBLE {
                let weight = (score - 0.5) * (glyph.cells.len() as f32).sqrt();
                found.push(Match { symbol: glyph.symbol, score, weight, ink: (left + glyph.ink.0, left + glyph.ink.1) });
            }
        }
    }
    found.sort_by(|a, b| b.weight.total_cmp(&a.weight));
    let mut kept: Vec<Match> = Vec::new();
    for one in found {
        if kept.iter().all(|k| one.ink.0 > k.ink.1 || one.ink.1 < k.ink.0) {
            kept.push(one);
        }
    }
    kept.sort_by_key(|m| m.ink.0);
    kept
}

/// The amount, which starts at the left edge.
pub(crate) fn amount(image: &GrayImage) -> Option<Reading> {
    let all = matches(image, &DIGITS, 0..=6);
    let mut end = 10 - MOST_GAP;
    let mut kept = Vec::new();
    let mut doubt = false;
    for one in all {
        if one.ink.0 > end + MOST_GAP {
            break;
        }
        end = one.ink.1;
        if one.score < LIKELY {
            doubt = true;
            break;
        }
        kept.push(one);
    }
    reading(&kept).map(|read| Reading { sure: read.sure && !doubt, ..read })
}

/// Which of the known grades is written at the right edge, and whether that is clear.
pub(crate) fn grade(image: &GrayImage, known: &[u32]) -> (Option<u32>, bool) {
    let end = image.width() as i32 - 7;
    let score = |word: &Glyph| {
        let left = end - word.ink.1;
        (left - 2..=left + 2).flat_map(|x| (0..=7).map(move |y| (x, y))).map(|(x, y)| likeness(image, word, x, y)).fold(0.0, f32::max)
    };
    let words: Vec<(u32, String, f32)> = known
        .iter()
        .map(|n| (*n, written(*n)))
        .map(|(n, text)| {
            let score = score(&word(&text));
            (n, text, score)
        })
        .collect();
    let Some(mut best) = words.iter().max_by(|a, b| a.2.total_cmp(&b.2)).filter(|w| w.2 >= LIKELY) else {
        return (None, words.iter().all(|w| w.2 < POSSIBLE));
    };
    // A short numeral is also the end of a longer one, so the longer wins when it is almost as good.
    let top = best.2;
    for longer in words.iter().filter(|w| top - w.2 < LONGER) {
        if longer.1.len() > best.1.len() && longer.1.ends_with(&best.1) {
            best = longer;
        }
    }
    let is_apart = |w: &&(u32, String, f32)| {
        if best.1.ends_with(&w.1) {
            (top - best.2 - LONGER).abs() > 0.015
        } else {
            best.2 - w.2 > LONGER + 0.015
        }
    };
    (Some(best.0), best.2 >= 0.75 && words.iter().filter(|w| w.0 != best.0).all(|w| is_apart(&w)))
}

/// One glyph with all the letters of a numeral.
fn word(text: &str) -> Glyph {
    let mut all = Glyph { symbol: ' ', cells: Vec::new(), ink: (0, 0) };
    let (mut end, mut last) = (0, ' ');
    for letter in text.chars() {
        let Some(glyph) = NUMERALS.iter().find(|g| g.symbol == letter) else { continue };
        let gap = if (last, letter) == ('I', 'I') { 3 } else { 2 };
        let shift = end + gap - glyph.ink.0;
        all.cells.extend(glyph.cells.iter().map(|(x, y, on)| (x + shift, *y, *on)));
        end = shift + glyph.ink.1;
        last = letter;
    }
    let ink: HashSet<(i32, i32)> = all.cells.iter().filter(|c| c.2).map(|c| (c.0, c.1)).collect();
    let mut seen = HashSet::new();
    all.cells.retain(|(x, y, on)| seen.insert((*x, *y, *on)) && (*on || !ink.contains(&(*x, *y))));
    all.ink = (0, end);
    all
}

fn reading(kept: &[Match]) -> Option<Reading> {
    (!kept.is_empty()).then(|| Reading { text: kept.iter().map(|m| m.symbol).collect(), sure: kept.iter().all(|m| m.score >= SURE) })
}

fn written(mut n: u32) -> String {
    let mut text = String::new();
    for (value, letters) in [(10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")] {
        while n >= value {
            text.push_str(letters);
            n -= value;
        }
    }
    text
}

#[cfg(test)]
pub(crate) fn write(square: &mut image::RgbaImage, amount: &str, grade: &str) {
    let mut put = |glyph: &Glyph, left: i32, top: i32| {
        for (x, y, on) in &glyph.cells {
            let shade = if *on { 255 } else { 0 };
            square.put_pixel((left + x) as u32, (top + y) as u32, image::Rgba([shade, shade, shade, 255]));
        }
    };
    let mut left = 4;
    for symbol in amount.chars() {
        if let Some(glyph) = DIGITS.iter().find(|g| g.symbol == symbol) {
            put(glyph, left - glyph.ink.0, 3);
            left += glyph.ink.1 - glyph.ink.0 + 2;
        }
    }
    if !grade.is_empty() {
        let word = word(grade);
        put(&word, 46 - word.ink.1, 32);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numerals_are_written_the_usual_way() {
        assert_eq!([3, 4, 14, 19, 20].map(written), ["III", "IV", "XIV", "XIX", "XX"]);
    }
}
