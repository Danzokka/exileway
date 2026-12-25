//! One picture of the stash, only when the player asks and only with the game in front.

use exileway_core::image::RgbImage;

/// The part of the game window where the stash opens; nothing when the game is not in front.
pub(crate) fn stash_side() -> Option<RgbImage> {
    native::stash_side()
}

#[cfg(windows)]
#[allow(unsafe_code)]
mod native {
    use exileway_core::image::RgbImage;
    use windows_sys::Win32::Foundation::{POINT, RECT};
    use windows_sys::Win32::Graphics::Gdi::{
        BitBlt, ClientToScreen, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits, ReleaseDC,
        SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, SRCCOPY,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetClientRect, GetForegroundWindow};

    pub(super) fn stash_side() -> Option<RgbImage> {
        if !crate::game::is_in_front() {
            return None;
        }
        let (mut at, mut size) = (POINT::default(), RECT::default());
        // SAFETY: both structures outlive the calls, and a window that closed only makes them fail.
        let known = unsafe {
            let game = GetForegroundWindow();
            GetClientRect(game, &mut size) != 0 && ClientToScreen(game, &mut at) != 0
        };
        let (width, height) = (size.right.min(size.bottom * 65 / 100), size.bottom);
        (known && width > 0 && height > 0).then(|| copy(at, width, height)).flatten()
    }

    fn copy(at: POINT, width: i32, height: i32) -> Option<RgbImage> {
        let mut pixels = vec![0u8; width as usize * height as usize * 4];
        let header = BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width,
            // Negative: the first line is the top one.
            biHeight: -height,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB,
            ..Default::default()
        };
        let mut info = BITMAPINFO { bmiHeader: header, ..Default::default() };
        // SAFETY: every handle made here is released here, and the buffer has 4 bytes for each pixel asked.
        let lines = unsafe {
            let screen = GetDC(std::ptr::null_mut());
            let memory = CreateCompatibleDC(screen);
            let bitmap = CreateCompatibleBitmap(screen, width, height);
            let old = SelectObject(memory, bitmap);
            let copied = BitBlt(memory, 0, 0, width, height, screen, at.x, at.y, SRCCOPY);
            SelectObject(memory, old);
            let lines = GetDIBits(memory, bitmap, 0, height as u32, pixels.as_mut_ptr().cast(), &mut info, DIB_RGB_COLORS);
            DeleteObject(bitmap);
            DeleteDC(memory);
            ReleaseDC(std::ptr::null_mut(), screen);
            if copied == 0 {
                0
            } else {
                lines
            }
        };
        let colors = pixels.as_chunks::<4>().0.iter().flat_map(|p| [p[2], p[1], p[0]]).collect();
        (lines == height).then(|| RgbImage::from_raw(width as u32, height as u32, colors)).flatten()
    }
}

#[cfg(not(windows))]
mod native {
    use exileway_core::image::RgbImage;

    pub(super) fn stash_side() -> Option<RgbImage> {
        None
    }
}
