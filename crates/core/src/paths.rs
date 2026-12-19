use anyhow::{bail, Result};
use crate::settings::Settings;
use serde::Serialize;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::UNIX_EPOCH;
use std::{env, fs};

const MARKER: &str = "vendor/pob/src/HeadlessWrapper.lua";
const SAVED_BUILDS: &str = "Documents/Path of Building (PoE2)/Builds";

pub fn root() -> Result<PathBuf> {
    if let Ok(dir) = env::var("POE2LAB_ROOT") {
        return Ok(dir.into());
    }
    let starts = [env::current_dir().ok(), env::current_exe().ok()];
    for start in starts.into_iter().flatten() {
        if let Some(dir) = start.ancestors().find(|d| d.join(MARKER).exists()) {
            return Ok(dir.to_path_buf());
        }
    }
    bail!("não achei {MARKER}: rode dentro do poe2-lab ou defina POE2LAB_ROOT")
}

/// Pastas de usuário do Windows: a do próprio usuário, ou todas as de /mnt/c quando roda no WSL.
pub fn windows_homes() -> Vec<PathBuf> {
    if cfg!(windows) {
        return env::var_os("USERPROFILE").map(PathBuf::from).into_iter().collect();
    }
    fs::read_dir("/mnt/c/Users").into_iter().flatten().flatten().map(|user| user.path()).collect()
}

/// Comando sem a janela de console que o Windows abriria a partir do app.
pub fn quiet(program: impl AsRef<OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

#[derive(Debug, Clone, Serialize)]
pub struct Build {
    pub name: String,
    /// Milissegundos desde 1970
    pub modified: u64,
}

fn local_builds(root: &Path) -> PathBuf {
    root.join("builds")
}

fn saved_builds() -> impl Iterator<Item = PathBuf> {
    windows_homes().into_iter().map(|home| home.join(SAVED_BUILDS))
}

pub fn modified(path: &Path) -> Option<u64> {
    Some(fs::metadata(path).ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64)
}

/// Builds do app e os salvos no PoB do Windows, do mais recente para o mais antigo.
pub fn builds(root: &Path) -> Vec<Build> {
    let mut found: Vec<Build> = Vec::new();
    for dir in saved_builds().chain([local_builds(root)]) {
        for file in fs::read_dir(dir).into_iter().flatten().flatten() {
            let path = file.path();
            let (Some("xml"), Some(name), Some(modified)) =
                (path.extension().and_then(|e| e.to_str()), path.file_stem().and_then(|n| n.to_str()), modified(&path))
            else {
                continue;
            };
            match found.iter_mut().find(|b| b.name == name) {
                Some(b) => b.modified = b.modified.max(modified),
                None => found.push(Build { name: name.into(), modified }),
            }
        }
    }
    found.sort_by_key(|b| std::cmp::Reverse(b.modified));
    found
}

/// O build escolhido nas configurações, ou o mais recente.
pub fn active_build(root: &Path) -> Result<PathBuf> {
    let all = builds(root);
    let chosen = Settings::load(root).build.filter(|name| all.iter().any(|b| b.name == *name));
    let Some(name) = chosen.or_else(|| all.first().map(|b| b.name.clone())) else {
        bail!("Nenhum build ainda: importe um personagem ou salve um build no Path of Building.");
    };
    sync_build(root, &name)
}

/// Copia o build salvo pelo PoB do Windows quando ele é mais novo que a cópia local.
pub fn sync_build(root: &Path, name: &str) -> Result<PathBuf> {
    if name.contains(['/', '\\']) {
        bail!("nome de build inválido: {name}");
    }
    let dir = local_builds(root);
    let local = dir.join(format!("{name}.xml"));
    for saved in saved_builds().map(|d| d.join(format!("{name}.xml"))) {
        if modified(&saved) > modified(&local) {
            fs::create_dir_all(&dir)?;
            fs::copy(&saved, &local)?;
        }
    }
    if !local.exists() {
        bail!("não achei o build {name}: salve no PoB ou importe o personagem");
    }
    Ok(local)
}

/// Grava por troca de arquivo, para quem lê nunca pegar pela metade.
pub fn write(path: &Path, bytes: &[u8]) -> Result<()> {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, bytes)?;
    fs::rename(&tmp, path)?;
    Ok(())
}
