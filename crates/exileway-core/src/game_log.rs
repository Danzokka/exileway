//! What the log written by the game says: levels, deaths, areas and trades. Never the chat.

use crate::root::{program_folders, read_json, windows_path, write_atomic};
use crate::{Error, Result, Root};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::cmp::Reverse;
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

const FILE: &str = "game-log.json";
const LOG: &str = "logs/Client.txt";
const GAME: &str = "Path of Exile 2";
/// The log is never cut by the game, so only its end is read the first time.
const MOST_BYTES: u64 = 64 << 20;
const MOST_EVENTS: usize = 5000;
const MOST_CANDIDATES: usize = 3;

/// Something that happened in the game.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Event {
    /// Someone, not always the player, reached a level.
    Level {
        /// Character name.
        name: String,
        /// Class or ascendancy, in English.
        class: String,
        /// New level.
        level: u32,
    },
    /// Someone, not always the player, died.
    Death {
        /// Character name.
        name: String,
    },
    /// The game created an area.
    Area {
        /// Internal name.
        id: String,
        /// Monster level.
        level: u32,
    },
    /// A direct trade ended.
    Trade {
        /// False when it was cancelled.
        accepted: bool,
    },
    /// Someone whispered to buy an item; the text and the name are not kept.
    Offer,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Dated {
    at: String,
    #[serde(flatten)]
    event: Event,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Reached {
    class: String,
    level: u32,
    at: String,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(default)]
struct Saved {
    /// Nothing while the player has not answered.
    allowed: Option<bool>,
    /// Log chosen by the player.
    path: Option<PathBuf>,
    /// Log that `offset` belongs to.
    source: Option<PathBuf>,
    offset: u64,
    /// Character of each build; an empty name means none of the known ones.
    names: BTreeMap<String, String>,
    levels: BTreeMap<String, Reached>,
    events: Vec<Dated>,
}

/// Follows the log of the game, only after the player allows it.
#[derive(Debug)]
pub struct GameLog {
    file: PathBuf,
    saved: Saved,
}

impl GameLog {
    /// What was kept from the last time; the log itself is not touched.
    pub fn open(root: &Root) -> Self {
        let file = root.as_path().join(FILE);
        GameLog { saved: read_json(&file).unwrap_or_default(), file }
    }

    /// Allows or stops the reading. Stopping keeps what is known until [`GameLog::forget`].
    ///
    /// # Errors
    ///
    /// Fails when the choice cannot be saved.
    pub fn allow(&mut self, allowed: bool) -> Result<()> {
        self.saved.allowed = Some(allowed);
        self.save()
    }

    /// Erases everything that came from the log and stops the reading, which would bring it all back.
    ///
    /// # Errors
    ///
    /// Fails when the file cannot be written.
    pub fn forget(&mut self) -> Result<()> {
        self.saved = Saved { allowed: Some(false), path: self.saved.path.take(), ..Saved::default() };
        self.save()
    }

    /// Reads another log: the file itself or the folder of the game.
    ///
    /// # Errors
    ///
    /// Fails when there is no log of the game there.
    pub fn choose(&mut self, path: &str) -> Result<()> {
        let path = windows_path(path.trim().trim_matches('"'));
        let log = if path.is_dir() { path.join(LOG) } else { path };
        if !log.is_file() || log.file_name() != Path::new(LOG).file_name() {
            return Err(Error::NoGameLog);
        }
        self.saved.path = Some(log);
        self.save()
    }

    /// Says which character of the game a build is; an empty name when it is none of them.
    ///
    /// # Errors
    ///
    /// Fails when the choice cannot be saved.
    pub fn claim(&mut self, build: &str, name: Option<&str>) -> Result<()> {
        match name {
            Some(name) => self.saved.names.insert(build.into(), name.into()),
            None => self.saved.names.remove(build),
        };
        self.save()
    }

    /// Reads what is new and compares the build with its character in the game.
    ///
    /// # Errors
    ///
    /// Fails when the log exists and cannot be read.
    pub fn check(&mut self, build: &str, class: &str, level: u32) -> Result<Value> {
        match self.saved.allowed {
            None => return Ok(json!({ "state": "ask" })),
            Some(false) => return Ok(json!({ "state": "off" })),
            Some(true) => {}
        }
        let Some(log) = self.saved.path.clone().filter(|path| path.is_file()).or_else(find) else {
            return Ok(json!({ "state": "missing" }));
        };
        self.read(&log)?;
        let mut answer = self.compare(build, class, level);
        answer["path"] = json!(log);
        Ok(answer)
    }

    fn compare(&self, build: &str, class: &str, level: u32) -> Value {
        if let Some(name) = self.saved.names.get(build) {
            let Some(reached) = self.saved.levels.get(name) else {
                return json!({ "state": if name.is_empty() { "none" } else { "fresh" }, "name": name });
            };
            let state = if reached.level > level { "behind" } else { "fresh" };
            return json!({ "state": state, "name": name, "level": reached.level, "at": reached.at, "saved": level });
        }
        let mut alike: Vec<_> = self.saved.levels.iter().filter(|(_, r)| r.class == class && r.level >= level).collect();
        alike.sort_by_key(|(_, r)| Reverse(&r.at));
        let candidates: Vec<Value> =
            alike.iter().take(MOST_CANDIDATES).map(|(name, r)| json!({ "name": name, "class": r.class, "level": r.level })).collect();
        json!({ "state": if candidates.is_empty() { "unknown" } else { "pick" }, "candidates": candidates })
    }

    fn read(&mut self, log: &Path) -> Result<()> {
        let mut file = File::open(log).map_err(Error::file(log))?;
        let len = file.metadata().map_err(Error::file(log))?.len();
        let same = self.saved.source.as_deref() == Some(log) && self.saved.offset <= len;
        let start = if same { self.saved.offset } else { 0 }.max(len.saturating_sub(MOST_BYTES));
        if same && start == len {
            return Ok(());
        }
        let mut bytes = Vec::new();
        file.seek(SeekFrom::Start(start)).and_then(|_| file.take(len - start).read_to_end(&mut bytes)).map_err(Error::file(log))?;
        // The last line may still be being written.
        let whole = bytes.iter().rposition(|b| *b == b'\n').map_or(0, |end| end + 1);
        let found: Vec<Dated> = String::from_utf8_lossy(&bytes[..whole]).lines().filter_map(event_in).collect();
        if !same {
            self.saved.events.clear();
            self.saved.source = Some(log.into());
        }
        self.saved.offset = start + whole as u64;
        if same && found.is_empty() {
            return Ok(());
        }
        for dated in &found {
            if let Event::Level { name, class, level } = &dated.event {
                self.saved.levels.insert(name.clone(), Reached { class: class.clone(), level: *level, at: dated.at.clone() });
            }
        }
        self.saved.events.extend(found);
        let extra = self.saved.events.len().saturating_sub(MOST_EVENTS);
        self.saved.events.drain(..extra);
        self.save()
    }

    fn save(&self) -> Result<()> {
        write_atomic(&self.file, json!(self.saved).to_string().as_bytes())
    }
}

/// Lines of the game itself start with a colon; the ones of the chat start with the channel or the name.
fn event_in(line: &str) -> Option<Dated> {
    static LINE: LazyLock<Regex> = LazyLock::new(|| pattern(r"^(\d{4}/\d\d/\d\d \d\d:\d\d:\d\d) \d+ \w+ \[\w+ Client \d+\] (.*)$"));
    static LEVEL: LazyLock<Regex> = LazyLock::new(|| pattern(r"^: (\S+) \(([^)]+)\) is now level (\d+)$"));
    static DEATH: LazyLock<Regex> = LazyLock::new(|| pattern(r"^: (\S+) has been slain\.$"));
    static AREA: LazyLock<Regex> = LazyLock::new(|| pattern(r#"^Generating level (\d+) area "([^"]+)""#));
    let line = LINE.captures(line.trim_end())?;
    let text = line.get(2)?.as_str();
    let event = if let Some(found) = LEVEL.captures(text) {
        Event::Level { name: found[1].into(), class: found[2].into(), level: found[3].parse().ok()? }
    } else if let Some(found) = DEATH.captures(text) {
        Event::Death { name: found[1].into() }
    } else if let Some(found) = AREA.captures(text) {
        Event::Area { id: found[2].into(), level: found[1].parse().ok()? }
    } else if text.starts_with("@From ") && text.contains("like to buy your") {
        Event::Offer
    } else {
        Event::Trade { accepted: [(": Trade accepted.", true), (": Trade cancelled.", false)].iter().find(|(t, _)| *t == text)?.1 }
    };
    Some(Dated { at: line[1].into(), event })
}

fn pattern(text: &str) -> Regex {
    Regex::new(text).expect("the pattern is fixed and valid")
}

/// The log in the libraries of Steam or in the folder of the standalone client, the last one written first.
fn find() -> Option<PathBuf> {
    let folders = program_folders();
    let alone = folders.iter().map(|dir| dir.join("Grinding Gear Games").join(GAME));
    let steam = folders.iter().map(|dir| dir.join("Steam")).flat_map(|steam| {
        let list = fs::read_to_string(steam.join("steamapps/libraryfolders.vdf")).unwrap_or_default();
        libraries(&list).into_iter().map(|path| windows_path(&path)).chain([steam]).collect::<Vec<_>>()
    });
    let logs = alone.chain(steam.map(|library| library.join("steamapps/common").join(GAME))).map(|game| game.join(LOG));
    logs.filter_map(|log| Some((fs::metadata(&log).ok()?.modified().ok()?, log))).max().map(|(_, log)| log)
}

fn libraries(list: &str) -> Vec<String> {
    list.lines().filter_map(|line| Some(line.trim().strip_prefix("\"path\"")?.trim().trim_matches('"').replace(r"\\", r"\"))).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;
    use std::io::Write;

    const LEVEL: &str = "2026/12/24 03:18:03 29435578 3ef23181 [INFO Client 4116] : Tester (Infiltrator) is now level 90";

    fn event(line: &str) -> Option<Event> {
        event_in(line).map(|dated| dated.event)
    }

    fn line(text: &str) -> String {
        format!("2026/12/24 03:20:00 1 3ef23181 [INFO Client 4116] {text}\r\n")
    }

    fn folder(name: &str) -> (Root, PathBuf) {
        let dir = env::temp_dir().join(format!("exileway-log-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("logs")).unwrap();
        (Root::new(&dir), dir.join(LOG))
    }

    #[test]
    fn reads_the_events_and_ignores_the_chat() {
        assert_eq!(event(LEVEL), Some(Event::Level { name: "Tester".into(), class: "Infiltrator".into(), level: 90 }));
        assert_eq!(event(&line(": Tester has been slain.")), Some(Event::Death { name: "Tester".into() }));
        assert_eq!(event(&line(": Trade accepted.")), Some(Event::Trade { accepted: true }));
        assert_eq!(event(&line("@From Buyer: Hi, I would like to buy your ring")), Some(Event::Offer));
        let area = r#"Generating level 80 area "MapCabaret" with seed 29"#;
        assert_eq!(event(&line(area)), Some(Event::Area { id: "MapCabaret".into(), level: 80 }));
        for chat in ["#Someone: : Tester (Infiltrator) is now level 99", "Someone: Trade accepted.", "@From Friend: hello"] {
            assert_eq!(event(&line(chat)), None, "{chat}");
        }
    }

    #[test]
    fn nothing_is_read_before_the_permission() {
        let (root, log) = folder("ask");
        fs::write(&log, format!("{LEVEL}\r\n")).unwrap();
        let mut game = GameLog::open(&root);
        assert_eq!(game.check("Mine", "Infiltrator", 85).unwrap()["state"], "ask");
        assert!(game.saved.levels.is_empty() && !root.as_path().join(FILE).exists());
        game.allow(false).unwrap();
        assert_eq!(game.check("Mine", "Infiltrator", 85).unwrap()["state"], "off");
    }

    #[test]
    fn warns_only_for_the_character_that_the_player_confirmed() {
        let (root, log) = folder("behind");
        fs::write(&log, format!("{LEVEL}\r\n{}", line(": Friend (Invoker) is now level 95"))).unwrap();
        let mut game = GameLog::open(&root);
        game.allow(true).unwrap();
        game.choose(root.as_path().to_str().unwrap()).unwrap();
        let first = game.check("Mine", "Infiltrator", 85).unwrap();
        assert_eq!((&first["state"], &first["candidates"][0]["name"]), (&json!("pick"), &json!("Tester")));
        assert_eq!(first["candidates"].as_array().unwrap().len(), 1);
        game.claim("Mine", Some("Tester")).unwrap();
        let mut reopened = GameLog::open(&root);
        let behind = reopened.check("Mine", "Infiltrator", 85).unwrap();
        assert_eq!((&behind["state"], &behind["level"], &behind["saved"]), (&json!("behind"), &json!(90), &json!(85)));
        assert_eq!(reopened.check("Mine", "Infiltrator", 90).unwrap()["state"], "fresh");
        reopened.claim("Mine", Some("")).unwrap();
        assert_eq!(reopened.check("Mine", "Infiltrator", 85).unwrap()["state"], "none");
    }

    #[test]
    fn reads_only_what_is_new_and_starts_again_when_the_log_shrinks() {
        let (root, log) = folder("grow");
        let mut game = GameLog::open(&root);
        fs::write(&log, format!("{LEVEL}\r\n{}", LEVEL.trim_end_matches('0'))).unwrap();
        game.read(&log).unwrap();
        assert_eq!((game.saved.events.len(), game.saved.levels["Tester"].level), (1, 90));
        fs::OpenOptions::new().append(true).open(&log).unwrap().write_all(b"1\r\n").unwrap();
        game.read(&log).unwrap();
        assert_eq!((game.saved.events.len(), game.saved.levels["Tester"].level), (2, 91));
        fs::write(&log, line(": Tester has been slain.")).unwrap();
        game.read(&log).unwrap();
        assert_eq!(game.saved.events.len(), 1);
    }

    #[test]
    fn forgetting_erases_and_stops_the_reading() {
        let (root, log) = folder("forget");
        fs::write(&log, format!("{LEVEL}\r\n")).unwrap();
        let mut game = GameLog::open(&root);
        game.allow(true).unwrap();
        game.choose(log.to_str().unwrap()).unwrap();
        assert_eq!(game.check("Mine", "Infiltrator", 85).unwrap()["state"], "pick");
        game.forget().unwrap();
        for mut game in [GameLog::open(&root), game] {
            assert_eq!(game.check("Mine", "Infiltrator", 85).unwrap()["state"], "off");
            assert!(game.saved.levels.is_empty() && game.saved.events.is_empty());
        }
        let mut game = GameLog::open(&root);
        assert!(matches!(game.choose("/nowhere"), Err(Error::NoGameLog)));
    }

    #[test]
    fn finds_the_libraries_of_steam() {
        let list = "\t\"0\"\n\t{\n\t\t\"path\"\t\t\"D:\\\\SteamLibrary\"\n\t\t\"label\"\t\t\"\"\n";
        assert_eq!(libraries(list), [r"D:\SteamLibrary"]);
    }
}
