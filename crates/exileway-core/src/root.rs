use crate::share::file_safe;
use crate::{Error, Result, Settings};
use exileway_pob::{read_build, Character};
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::cmp::Reverse;
use std::collections::BTreeMap;
#[cfg(target_os = "linux")]
use std::ffi::OsString;
use std::fs::File;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use std::{env, fs, process};

const MARKER: &str = "vendor/pob/src/HeadlessWrapper.lua";
/// Onde fica tudo o que o personagem de exemplo gera, longe dos dados da pessoa.
const EXAMPLE_FOLDER: &str = "cache/example";
/// Inventado para o app; ninguém joga com ele.
const EXAMPLE: &str = include_str!("example.xml");
const SAVED_BUILDS: &str = "Documents/Path of Building (PoE2)/Builds";
/// Onde o Path of Building nativo do Linux salva, dentro da pasta de dados da pessoa.
#[cfg(target_os = "linux")]
const LINUX_SAVED_BUILDS: &str = "RustyPathOfBuilding2/userdata/Path of Building (PoE2)/Builds";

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
pub struct Root {
    path: PathBuf,
    example: bool,
}

impl Root {
    /// Uses this folder without checking its content.
    pub fn new(path: impl Into<PathBuf>) -> Self {
        Root { path: path.into(), example: false }
    }

    /// Finds the folder: `EXILEWAY_ROOT`, or the closest one around the executable.
    ///
    /// # Errors
    ///
    /// Fails when there is no Path of Building around the executable.
    pub fn discover() -> Result<Self> {
        if let Some(dir) = env::var_os("EXILEWAY_ROOT") {
            return Ok(Root::new(dir));
        }
        // The folder has the engine that gets executed, so the current directory is not trusted.
        let executable = env::current_exe().map_err(|_| Error::RootNotFound)?;
        let found = executable.ancestors().find(|dir| dir.join(MARKER).exists()).map(Root::new);
        found.ok_or(Error::RootNotFound)
    }

    /// O mesmo app com só o personagem de exemplo, em uma pasta nova: nada daqui lê ou grava os dados da pessoa.
    ///
    /// # Errors
    ///
    /// Falha quando a pasta não pode ser gravada.
    pub fn open_example(&self, name: &str) -> Result<Self> {
        let example = Root { example: true, ..self.clone() };
        let folder = example.data();
        if folder.exists() {
            fs::remove_dir_all(&folder).map_err(Error::file(&folder))?;
        }
        for dir in [example.local_builds(), folder.join("ui")] {
            fs::create_dir_all(&dir).map_err(Error::file(&dir))?;
        }
        write_atomic(&example.local_builds().join(format!("{}.xml", file_safe(name))), EXAMPLE.as_bytes())?;
        // As preferências valem no exemplo; o que é de um personagem, não.
        Settings { build: None, plan: None, main_skills: BTreeMap::new(), other_builds: Vec::new(), ..Settings::load(self) }
            .save(&example)?;
        Ok(example)
    }

    /// Se é a pasta do personagem de exemplo.
    pub fn is_example(&self) -> bool {
        self.example
    }

    /// Pasta do programa: motor, dados do jogo e o que não é de ninguém. O que é da pessoa fica em [`Root::data`].
    pub fn as_path(&self) -> &Path {
        &self.path
    }

    /// Pasta dos dados da pessoa, ou do exemplo enquanto ele está em uso.
    pub fn data(&self) -> PathBuf {
        if self.example {
            self.path.join(EXAMPLE_FOLDER)
        } else {
            self.path.clone()
        }
    }

    /// As medições do personagem em uso, que as telas leem.
    pub fn measurements(&self) -> PathBuf {
        self.data().join("ui/data.json")
    }

    /// Folder with the screens and the tree.
    pub fn ui(&self) -> PathBuf {
        self.path.join("ui")
    }

    pub(crate) fn local_builds(&self) -> PathBuf {
        self.data().join("builds")
    }

    /// Pastas dos builds; o exemplo não vê os do Path of Building.
    fn build_folders(&self) -> impl Iterator<Item = PathBuf> {
        let saved = (!self.example).then(saved_builds);
        saved.into_iter().flatten().chain([self.local_builds()])
    }

    /// Local builds and the ones saved by Path of Building, newest first.
    pub fn builds(&self) -> Vec<Build> {
        let mut found: Vec<Build> = Vec::new();
        for dir in self.build_folders() {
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
        who_in(&fs::read_to_string(self.newest_copy(name)?).ok()?)
    }

    fn newest_copy(&self, name: &str) -> Option<PathBuf> {
        let copies = self.build_folders().map(|dir| dir.join(format!("{name}.xml")));
        copies.max_by_key(|file| modified_at(file))
    }

    /// Onde está um build que não é o ativo. Nada é copiado: a cópia teria a data de hoje e passaria por save novo.
    pub(crate) fn find_build(&self, name: &str) -> Result<PathBuf> {
        if name.contains(['/', '\\', ':']) {
            return Err(Error::InvalidBuildName(name.into()));
        }
        self.newest_copy(name).filter(|file| file.exists()).ok_or_else(|| Error::BuildNotFound(name.into()))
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

    /// Lê um build com a skill principal escolhida no app; o arquivo fica como o Path of Building salvou.
    ///
    /// # Errors
    ///
    /// Fails when the file cannot be read or is not a build.
    pub fn character(&self, build: &Path) -> Result<Character> {
        self.character_as(build, &build.file_stem().unwrap_or_default().to_string_lossy())
    }

    /// Um arquivo com a skill principal escolhida para o build `name`.
    pub(crate) fn character_as(&self, file: &Path, name: &str) -> Result<Character> {
        let mut character = Character::load(file)?;
        let chosen = Settings::load(self).main_skills.get(name).and_then(|main| main.find(&character.groups));
        character.main_group = chosen.unwrap_or(character.main_group);
        Ok(character)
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
        for saved in self.build_folders().map(|d| d.join(format!("{name}.xml"))) {
            bring(&saved, &local)?;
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
        &self.path
    }
}

/// Traz um build do Path of Building quando ele é mais novo, com a data do save.
fn bring(saved: &Path, local: &Path) -> Result<()> {
    // A data vem antes do texto: se outro save chegar no meio, a próxima leitura traz de novo.
    let date = |file: &Path| fs::metadata(file).and_then(|data| data.modified()).ok();
    let newer = date(saved);
    if newer <= date(local) {
        return Ok(());
    }
    match read_build(saved) {
        Ok(xml) => {
            let dir = local.parent().unwrap_or(local);
            fs::create_dir_all(dir).map_err(Error::file(dir))?;
            replace(local, xml.as_bytes(), newer)
        }
        // Um save pela metade não troca a última cópia boa; a próxima leitura tenta de novo.
        Err(exileway_pob::Error::UnfinishedBuild { .. }) if local.exists() => Ok(()),
        Err(error) => Err(error.into()),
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

/// Pastas onde o Path of Building salva neste computador.
pub(crate) fn saved_builds() -> impl Iterator<Item = PathBuf> {
    let folders = windows_homes().into_iter().map(|home| home.join(SAVED_BUILDS));
    #[cfg(target_os = "linux")]
    let folders = folders.chain(linux_builds(env::var_os("XDG_DATA_HOME"), env::var_os("HOME")));
    folders
}

#[cfg(target_os = "linux")]
fn linux_builds(data: Option<OsString>, home: Option<OsString>) -> Option<PathBuf> {
    let data = data.map(PathBuf::from).filter(|dir| dir.is_absolute());
    Some(data.or_else(|| Some(PathBuf::from(home?).join(".local/share")))?.join(LINUX_SAVED_BUILDS))
}

/// Last change of a file, in milliseconds since 1970.
pub(crate) fn modified_at(path: &Path) -> Option<u64> {
    Some(fs::metadata(path).ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64)
}

pub(crate) fn read_json<T: DeserializeOwned>(path: &Path) -> Result<T> {
    let bytes = fs::read(path).map_err(Error::file(path))?;
    serde_json::from_slice(&bytes).map_err(|source| Error::InvalidFile { path: path.into(), source })
}

/// O que está guardado, ou o padrão quando ainda não há arquivo. Outra falha não passa por "não há": gravar por cima perderia tudo.
pub(crate) fn read_or_default<T: DeserializeOwned + Default>(path: &Path) -> Result<T> {
    match read_json(path) {
        Err(Error::File { source, .. }) if source.kind() == ErrorKind::NotFound => Ok(T::default()),
        read => read,
    }
}

/// Replaces the file in one step, so a reader never sees half of it.
pub(crate) fn write_atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    replace(path, bytes, None)
}

fn replace(path: &Path, bytes: &[u8], date: Option<SystemTime>) -> Result<()> {
    // O app, o servidor MCP e cada thread gravam no seu próprio arquivo antes de trocar.
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let temporary = path.with_extension(format!("{}-{}.tmp", process::id(), NEXT.fetch_add(1, Ordering::Relaxed)));
    let write = || {
        let mut file = File::create(&temporary)?;
        file.write_all(bytes)?;
        date.map_or(Ok(()), |date| file.set_modified(date))?;
        // Sem isto, uma queda de energia pode deixar o nome certo num arquivo vazio.
        file.sync_all()?;
        drop(file);
        fs::rename(&temporary, path)
    };
    write().map_err(|source| {
        let _ = fs::remove_file(&temporary);
        Error::file(path)(source)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn class_and_level_come_from_the_build_tag() {
        let who = who_in;
        let shadow =
            r#"<PathOfBuilding2><Build level="90" ascendClassName="Infiltrator" characterLevelAutoMode="false" className="Shadow">"#;
        assert_eq!(who(shadow), Some(("Infiltrator".into(), 90)));
        assert_eq!(who(r#"<Build className="Ranger" ascendClassName="None" level="1"/>"#), Some(("Ranger".into(), 1)));
        assert_eq!(who("<Tree/>"), None);
    }

    fn folder(name: &str) -> PathBuf {
        let dir = env::temp_dir().join(format!("exileway-root-{name}-{}", process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn half_a_save_never_replaces_the_last_good_copy() {
        let dir = folder("bring");
        let (saved, local) = (dir.join("saved.xml"), dir.join("builds/Ana.xml"));
        let build = |level: u32| format!(r#"<PathOfBuilding2><Build level="{level}"/></PathOfBuilding2>"#);
        let save = |text: &str, second: u64| {
            fs::write(&saved, text).unwrap();
            File::options().write(true).open(&saved).unwrap().set_modified(UNIX_EPOCH + Duration::from_secs(second)).unwrap();
            bring(&saved, &local)
        };
        assert!(save(&build(1)[..20], 1).is_err() && !local.exists());
        save(&build(1), 2).unwrap();
        assert_eq!((fs::read_to_string(&local).unwrap(), modified_at(&local)), (build(1), Some(2000)));
        save(&build(2)[..20], 3).unwrap();
        assert_eq!(fs::read_to_string(&local).unwrap(), build(1));
        save(&build(2), 4).unwrap();
        assert_eq!(fs::read_to_string(&local).unwrap(), build(2));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn two_writers_never_take_the_file_of_each_other() {
        let dir = folder("writers");
        let file = dir.join("ledger.json");
        std::thread::scope(|scope| {
            for text in ["a", "b", "c", "d"].map(|letter| letter.repeat(5000)) {
                let file = &file;
                scope.spawn(move || (0..20).for_each(|_| write_atomic(file, text.as_bytes()).unwrap()));
            }
        });
        let left = fs::read_to_string(&file).unwrap();
        assert!(left.len() == 5000 && left.bytes().all(|b| b == left.as_bytes()[0]));
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn only_a_missing_file_counts_as_nothing_saved() {
        let dir = folder("default");
        let file = dir.join("list.json");
        assert_eq!(read_or_default::<Vec<u32>>(&file).unwrap(), Vec::<u32>::new());
        fs::write(&file, "[1").unwrap();
        assert!(matches!(read_or_default::<Vec<u32>>(&file), Err(Error::InvalidFile { .. })));
        // Um caminho que existe e não abre não é "não há arquivo".
        assert!(matches!(read_or_default::<Vec<u32>>(&dir), Err(Error::File { .. })));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    #[cfg(target_os = "linux")]
    fn linux_builds_follow_the_data_folder() {
        let at = |data: Option<&str>| linux_builds(data.map(Into::into), Some("/home/me".into())).unwrap();
        assert_eq!(at(None), Path::new("/home/me/.local/share").join(LINUX_SAVED_BUILDS));
        assert_eq!(at(Some("/data")), Path::new("/data").join(LINUX_SAVED_BUILDS));
        assert_eq!(at(Some("")), at(None));
    }

    #[test]
    fn the_example_never_touches_what_is_of_the_person() {
        use crate::{ledger, wishlist};
        let folder = env::temp_dir().join(format!("exileway-example-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(folder.join("builds")).unwrap();
        let mine = Root::new(&folder);
        fs::write(folder.join("builds/Mine.xml"), EXAMPLE).unwrap();
        Settings { build: Some("Mine".into()), craft_key: Some("Alt+KeyQ".into()), ..Settings::default() }.save(&mine).unwrap();
        fs::write(folder.join("ledger.json"), "{ half").unwrap();
        let files = || {
            let found = fs::read_dir(&folder).unwrap().flatten().filter(|f| f.path().is_file());
            found.map(|f| (f.file_name(), fs::read(f.path()).unwrap())).collect::<BTreeMap<_, _>>()
        };
        let before = files();

        let example = mine.open_example("../Personagem de exemplo").unwrap();
        assert_eq!(example.builds().into_iter().map(|b| b.name).collect::<Vec<_>>(), ["Personagem de exemplo"]);
        assert_eq!(example.active_build().unwrap(), folder.join("cache/example/builds/Personagem de exemplo.xml"));
        assert_eq!(example.who("Personagem de exemplo"), Some(("Monk".into(), 40)));
        assert!(mine.builds().iter().all(|b| b.name != "Personagem de exemplo"));
        assert_eq!((Settings::load(&example).build, Settings::load(&example).craft_key()), (None, "Alt+KeyQ"));
        assert!(matches!(example.find_build("Mine"), Err(Error::BuildNotFound(_))));
        // O livro-caixa com defeito da pessoa nem é lido.
        assert!(ledger::open(&mine, None).is_err() && ledger::open(&example, None).is_ok());
        assert!(wishlist::open(&example, None).is_ok());
        assert_eq!(files(), before);

        fs::write(example.data().join("ledger.json"), "old").unwrap();
        assert!(!mine.open_example("Example").unwrap().data().join("ledger.json").exists());
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn build_name_stays_in_the_builds_folder() {
        let root = Root::new("/nowhere");
        assert!(matches!(root.sync_build("../settings"), Err(Error::InvalidBuildName(_))));
        assert!(matches!(root.find_build("../settings"), Err(Error::InvalidBuildName(_))));
        assert!(matches!(root.find_build("no-such-build-here"), Err(Error::BuildNotFound(_))));
        assert!(matches!(root.sync_build("no-such-build-here"), Err(Error::BuildNotFound(_))));
    }
}
