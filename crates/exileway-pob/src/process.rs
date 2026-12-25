use std::env;
use std::ffi::OsStr;
use std::path::PathBuf;
use std::process::Command;

/// A command that does not flash a console window when started from a Windows desktop app.
pub fn quiet_command(program: impl AsRef<OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut command = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

/// Acha um programa que a pessoa já instalou. Um app de janela nem sempre herda o PATH, então as pastas de costume vêm depois.
pub fn find_program(names: &[&str]) -> Option<PathBuf> {
    let home = env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from);
    let npm = env::var_os("APPDATA").map(|d| PathBuf::from(d).join("npm"));
    let winget = env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join("Microsoft/WinGet/Links"));
    let path = env::var_os("PATH").unwrap_or_default();
    let folders = env::split_paths(&path).chain(home.map(|h| h.join(".local/bin"))).chain(npm).chain(winget);
    folders.filter(|dir| dir.is_absolute()).flat_map(|dir| names.iter().map(move |n| dir.join(n))).find(|p| p.is_file())
}
