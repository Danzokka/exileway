//! Says which known icon a square shows.

use image::{imageops, Rgb, RgbImage, RgbaImage};

const GRID: u32 = 27;
const SHIFT: i32 = 2;
const BACKDROP: [f32; 3] = [12.0, 12.0, 60.0];

/// The picture of an item, small and over the same blue of the game.
#[derive(Debug, Clone)]
pub struct Icon {
    picture: RgbImage,
    pub(crate) grades: Vec<u32>,
}

impl Icon {
    /// Prepares a picture with transparency. `grades` are the numerals that the game may write over it.
    pub fn new(picture: &RgbaImage, grades: Vec<u32>) -> Self {
        let small = imageops::resize(picture, GRID, GRID, imageops::FilterType::Triangle);
        let picture = RgbImage::from_fn(GRID, GRID, |x, y| {
            let [r, g, b, a] = small.get_pixel(x, y).0;
            let part = f32::from(a) / 255.0;
            let over = |c: u8, back: f32| (f32::from(c) * part + back * (1.0 - part)) as u8;
            Rgb([over(r, BACKDROP[0]), over(g, BACKDROP[1]), over(b, BACKDROP[2])])
        });
        Icon { picture, grades }
    }
}

/// The square, without the numbers written over it.
pub(crate) fn shrink(square: &RgbImage) -> RgbImage {
    imageops::resize(square, GRID, GRID, imageops::FilterType::Triangle)
}

fn is_covered(x: i32, y: i32) -> bool {
    (y < 9 && x < 14) || (y > 16 && x > 13)
}

fn likeness(square: &RgbImage, icon: &Icon, dx: i32, dy: i32) -> f32 {
    let (mut n, mut a, mut b, mut aa, mut bb, mut ab) = (0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
    let size = GRID as i32;
    for y in SHIFT..size - SHIFT {
        for x in (SHIFT..size - SHIFT).filter(|x| !is_covered(*x, y)) {
            let seen = square.get_pixel(x as u32, y as u32).0;
            let known = icon.picture.get_pixel((x + dx) as u32, (y + dy) as u32).0;
            for c in 0..3 {
                let (s, k) = (f32::from(seen[c]), f32::from(known[c]));
                n += 1.0;
                a += s;
                b += k;
                aa += s * s;
                bb += k * k;
                ab += s * k;
            }
        }
    }
    let spread = (aa - a * a / n) * (bb - b * b / n);
    if spread <= 0.0 {
        0.0
    } else {
        (ab - a * b / n) / spread.sqrt()
    }
}

/// Icons from the most to the least alike, with how alike they are, from -1 to 1.
pub(crate) fn rank(square: &RgbImage, icons: &[Icon]) -> Vec<(usize, f32)> {
    let best = |icon: &Icon| {
        (-SHIFT..=SHIFT)
            .flat_map(|dy| (-SHIFT..=SHIFT).map(move |dx| (dx, dy)))
            .map(|(dx, dy)| likeness(square, icon, dx, dy))
            .fold(-1.0, f32::max)
    };
    let mut ranked: Vec<(usize, f32)> = icons.iter().map(best).enumerate().collect();
    ranked.sort_by(|a, b| b.1.total_cmp(&a.1));
    ranked
}
