//! Finds the filled squares of the tab by the blue that the game paints behind an item.

use image::RgbImage;

const MIN_SIDE: u32 = 28;
const MIN_PIXELS: u32 = 24;

/// One square of the tab that holds an item.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Area {
    /// Left edge.
    pub x: u32,
    /// Top edge.
    pub y: u32,
    /// Width and height.
    pub side: u32,
}

#[derive(Debug, Clone, Copy)]
struct Patch {
    left: u32,
    top: u32,
    right: u32,
    bottom: u32,
    pixels: u32,
}

impl Patch {
    fn width(self) -> u32 {
        self.right - self.left + 1
    }

    fn height(self) -> u32 {
        self.bottom - self.top + 1
    }

    fn with(self, other: Patch) -> Patch {
        Patch {
            left: self.left.min(other.left),
            top: self.top.min(other.top),
            right: self.right.max(other.right),
            bottom: self.bottom.max(other.bottom),
            pixels: self.pixels + other.pixels,
        }
    }

    fn is_square(self) -> bool {
        self.width().abs_diff(self.height()) * 12 <= self.width() && self.width() >= MIN_SIDE
    }
}

fn is_backdrop([r, g, b]: [u8; 3]) -> bool {
    let (r, g, b) = (i32::from(r), i32::from(g), i32::from(b));
    (40..=110).contains(&b) && b >= r + 18 && b >= g + 24 && r < 60
}

fn patches(image: &RgbImage) -> Vec<Patch> {
    let (width, height) = image.dimensions();
    let mut open: Vec<bool> = image.pixels().map(|p| is_backdrop(p.0)).collect();
    let mut found = Vec::new();
    for start in 0..open.len() {
        if !std::mem::take(&mut open[start]) {
            continue;
        }
        let (x, y) = (start as u32 % width, start as u32 / width);
        let mut patch = Patch { left: x, top: y, right: x, bottom: y, pixels: 0 };
        let mut queue = vec![(x, y)];
        while let Some((x, y)) = queue.pop() {
            patch = patch.with(Patch { left: x, top: y, right: x, bottom: y, pixels: 1 });
            for (x, y) in [(x.wrapping_sub(1), y), (x + 1, y), (x, y.wrapping_sub(1)), (x, y + 1)] {
                if x < width && y < height && std::mem::take(&mut open[(y * width + x) as usize]) {
                    queue.push((x, y));
                }
            }
        }
        if patch.pixels >= MIN_PIXELS {
            found.push(patch);
        }
    }
    found
}

/// Filled squares, from top to bottom and from left to right.
pub(crate) fn find(image: &RgbImage) -> Vec<Area> {
    let mut patches = patches(image);
    let mut sides: Vec<u32> = patches.iter().filter(|p| p.is_square()).map(|p| p.width().max(p.height())).collect();
    sides.sort_unstable();
    let near = |side: u32| sides.iter().filter(|s| s.abs_diff(side) * 20 <= side).count();
    let Some(side) = sides.iter().copied().max_by_key(|s| near(*s)) else { return Vec::new() };
    let most = side + side / 16;
    patches.sort_by_key(|p| std::cmp::Reverse(p.pixels));
    // The item often cuts the blue in pieces, which together have the size of the square.
    let mut whole: Vec<Patch> = Vec::new();
    for patch in patches.into_iter().filter(|p| p.width() <= most && p.height() <= most) {
        let fits = |joined: Patch| joined.width() <= most && joined.height() <= most;
        match whole.iter_mut().find(|w| fits(w.with(patch))) {
            Some(joined) => *joined = joined.with(patch),
            None => whole.push(patch),
        }
    }
    let mut areas: Vec<Area> = whole
        .into_iter()
        .filter(|p| p.width() * 10 >= side * 9 && p.height() * 10 >= side * 9)
        .map(|p| Area { x: p.left, y: p.top, side: p.width().max(p.height()) })
        .collect();
    areas.sort_by_key(|a| (a.y / (side / 2), a.x));
    areas
}
