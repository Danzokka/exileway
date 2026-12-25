use crate::{Error, Result, Settings};
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::cmp::Reverse;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use std::{env, fs};

const MARKER: &str = "vendor/pob/src/HeadlessWrapper.lua";
const SAVED_BUILDS: &str = "Documents/Path of Building (PoE2)/Builds";

/// A saved build.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Build {
    /// File name without extension.
    pub name: String,
    /// Last change, in milliseconds since 1970.
    pub modified: u64,
}

/// Folder where the engine, the builds and the settings live.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Root(PathBuf);

impl Root {
    /// Uses this folder without checking its content.
    pub fn new(path: impl Into<PathBuf>) -> Self {
        Root(path.into())
    }

    /// Finds the folder: `EXILEWAY_ROOT`, or the closest one around the executable.
    ///
    /// # Errors
    ///
    /// Fails when there is no Path of Building around the executable.
    pub fn discover() -> Result<Self> {
        if let Some(dir) = env::var_os("EXILEWAY_ROOT") {
            return Ok(Root(dir.into()));
        }
        // The folder has the engine that gets executed, so the current directory is not trusted.
        let executable = env::current_exe().map_err(|_| Error::RootNotFound)?;
        let found = executable.ancestors().find(|dir| dir.join(MARKER).exists()).map(|dir| Root(dir.into()));
        found.ok_or(Error::RootNotFound)
    }

    /// The folder itself.
    pub fn as_path(&self) -> &Path {
        &self.0
    }

    /// Folder with the screens, the tree and the collected data.
    pub fn ui(&self) -> PathBuf {
        self.0.join("ui")
    }

    pub(crate) fn local_builds(&self) -> PathBuf {
        self.0.join("builds")
    }

    /// Local builds and the ones saved by Path of Building on Windows, newest first.
    pub fn builds(&self) -> Vec<Build> {
        let mut found: Vec<Build> = Vec::new();
        for dir in saved_builds().chain([self.local_builds()]) {
            for file in fs::read_dir(dir).into_iter().flatten().flatten() {
                let Some(build) = build_at(&file.path()) else { continue };
                match found.iter_mut().find(|b| b.name == build.name) {
                    Some(known) => known.modified = known.modified.max(build.modified),
                    None => found.push(build),
                }
            }
        }
        found.sort_by_key(|b| Reverse(b.modified));
        found
    }

    /// Class and level of the newest copy of a build, without reading the rest of it.
    pub fn who(&self, name: &str) -> Option<(String, u32)> {
        let copies = saved_builds().chain([self.local_builds()]).map(|dir| dir.join(format!("{name}.xml")));
        who_in(&fs::read_to_string(copies.max_by_key(|file| modified_at(file))?).ok()?)
    }

    /// The build chosen in the settings, or the newest one.
    ///
    /// # Errors
    ///
    /// Fails when there is no build or it cannot be copied.
    pub fn active_build(&self) -> Result<PathBuf> {
        let all = self.builds();
        let chosen = Settings::load(self).build.filter(|name| all.iter().any(|b| b.name == *name));
        let name = chosen.or_else(|| all.first().map(|b| b.name.clone())).ok_or(Error::NoBuilds)?;
        self.sync_build(&name)
    }

    /// Brings the build saved by Path of Building when it is newer than the local copy.
    ///
    /// # Errors
    ///
    /// Fails when the name is invalid, the build does not exist or it cannot be copied.
    pub fn sync_build(&self, name: &str) -> Result<PathBuf> {
        if name.contains(['/', '\\', ':']) {
            return Err(Error::InvalidBuildName(name.into()));
        }
        let dir = self.local_builds();
        let local = dir.join(format!("{name}.xml"));
        for saved in saved_builds().map(|d| d.join(format!("{name}.xml"))) {
            if modified_at(&saved) > modified_at(&local) {
                fs::create_dir_all(&dir).and_then(|()| fs::copy(&saved, &local)).map_err(Error::file(&saved))?;
            }
        }
        if local.exists() {
            Ok(local)
        } else {
            Err(Error::BuildNotFound(name.into()))
        }
    }
}

impl AsRef<Path> for Root {
    fn as_ref(&self) -> &Path {
        &self.0
    }
}

fn build_at(path: &Path) -> Option<Build> {
    (path.extension()? == "xml").then_some(())?;
    Some(Build { name: path.file_stem()?.to_str()?.into(), modified: modified_at(path)? })
}

fn who_in(xml: &str) -> Option<(String, u32)> {
    let tag = xml.split_once("<Build ")?.1.split_once('>')?.0;
    let field = |key: &str| tag.split_once(&format!("{key}=\""))?.1.split_once('"').map(|(value, _)| value);
    let class = field("ascendClassName").filter(|name| !name.is_empty() && *name != "None").or_else(|| field("className"))?;
    Some((class.into(), field(" level").or_else(|| field("level"))?.parse().ok()?))
}

/// Windows user folders: the current one, or every one under `/mnt/c` when running on WSL.
pub(crate) fn windows_homes() -> Vec<PathBuf> {
    if cfg!(windows) {
        return env::var_os("USERPROFILE").map(PathBuf::from).into_iter().collect();
    }
    fs::read_dir("/mnt/c/Users").into_iter().flatten().flatten().map(|user| user.path()).collect()
}

/// Folders where Windows installs programs.
pub(crate) fn program_folders() -> Vec<PathBuf> {
    if cfg!(windows) {
        return ["ProgramFiles(x86)", "ProgramFiles"].into_iter().filter_map(env::var_os).map(PathBuf::from).collect();
    }
    ["/mnt/c/Program Files (x86)", "/mnt/c/Program Files"].map(PathBuf::from).into()
}

/// A Windows path as this system opens it.
pub(crate) fn windows_path(path: &str) -> PathBuf {
    match path.split_once(":\\") {
        Some((drive, rest)) if !cfg!(windows) => format!("/mnt/{}/{}", drive.to_lowercase(), rest.replace('\\', "/")).into(),
        _ => path.into(),
    }
}

pub(crate) fn saved_builds() -> impl Iterator<Item = PathBuf> {
    windows_homes().into_iter().map(|home| home.join(SAVED_BUILDS))
}

/// Last change of a file, in milliseconds since 1970.
pub(crate) fn modified_at(path: &Path) -> Option<u64> {
    Some(fs::metadata(path).ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64)
}

pub(crate) fn read_json<T: DeserializeOwned>(path: &Path) -> Result<T> {
    let bytes = fs::read(path).map_err(Error::file(path))?;
    serde_json::from_slice(&bytes).map_err(|source| Error::InvalidFile { path: path.into(), source })
}

/// Replaces the file in one step, so a reader never sees half of it.
pub(crate) fn write_atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    let temporary = path.with_extension("tmp");
    fs::write(&temporary, bytes).and_then(|()| fs::rename(&temporary, path)).map_err(Error::file(path))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn class_and_level_come_from_the_build_tag() {
        let who = who_in;
        let shadow =
            r#"<PathOfBuilding2><Build level="90" ascendClassName="Infiltrator" characterLevelAutoMode="false" className="Shadow">"#;
        assert_eq!(who(shadow), Some(("Infiltrator".into(), 90)));
        assert_eq!(who(r#"<Build className="Ranger" ascendClassName="None" level="1"/>"#), Some(("Ranger".into(), 1)));
        assert_eq!(who("<Tree/>"), None);
    }

    #[test]
    fn build_name_stays_in_the_builds_folder() {
        let root = Root::new("/nowhere");
        assert!(matches!(root.sync_build("../settings"), Err(Error::InvalidBuildName(_))));
        assert!(matches!(root.sync_build("no-such-build-here"), Err(Error::BuildNotFound(_))));
    }
}
