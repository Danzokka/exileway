use std::env;
use std::ffi::OsStr;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};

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

/// Como [`quiet_command`], para um programa que [`stop_tree`] vai poder encerrar.
// shortcut: no Linux, Ctrl+C no terminal encerra só o `exway`, e não o programa; repassar o sinal se isso incomodar.
pub fn tree_command(program: impl AsRef<OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut command = quiet_command(program);
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(&mut command, 0);
    command
}

/// Encerra um programa de [`tree_command`] e o que ele abriu: um `.cmd` ou um programa empacotado roda o de verdade em outro processo.
pub fn stop_tree(child: &mut Child) {
    if matches!(child.try_wait(), Ok(None)) {
        let id = child.id();
        let mut command = if cfg!(windows) { quiet_command("taskkill") } else { quiet_command("kill") };
        if cfg!(windows) {
            command.args(["/T", "/F", "/PID", &id.to_string()]);
        } else {
            command.args(["-KILL", "--", &format!("-{id}")]);
        }
        let _ = command.stdout(Stdio::null()).stderr(Stdio::null()).status();
        let _ = child.kill();
    }
    let _ = child.wait();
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
