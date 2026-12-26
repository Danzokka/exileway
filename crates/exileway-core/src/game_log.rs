//! What the log written by the game says: levels, deaths, areas and trades. Never the chat.

use crate::areas::{self, Place};
use crate::root::{program_folders, read_json, read_or_default, windows_path, write_atomic};
use crate::{Error, Result, Root};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::mem;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, OnceLock};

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
        /// Identifica a instância: voltar ao mesmo mapa pelo portal repete o número.
        #[serde(default)]
        seed: u64,
    },
    /// O jogo abriu.
    Opened {
        /// Hora da última linha antes desta, que é quando o jogo tinha fechado; vazia na primeira vez.
        closed: String,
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

/// Uma morte da pessoa, com o que o log diz dela: nunca o golpe nem quem bateu.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Death {
    /// Hora no relógio da pessoa; é também o que identifica a morte.
    pub at: String,
    /// Área; vazia quando o log não diz.
    pub area: Option<String>,
    /// Nível dos monstros dela.
    pub area_level: Option<u32>,
    /// Nível do personagem naquela hora.
    pub level: Option<u32>,
    /// Builds ligados ao personagem que morreu.
    #[serde(skip)]
    pub builds: Vec<String>,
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
    /// Hora da última linha lida; vazia no que foi guardado antes das sessões, e aí o log é relido.
    last: String,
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
    /// O arquivo existe e não deu para ler; nada é gravado por cima dele.
    broken: bool,
    /// Já leu desde que abriu ou foi ligado; antes disso o log só tem o passado, que não vira aviso.
    live: bool,
    news: Vec<Event>,
    places: OnceLock<BTreeMap<String, Place>>,
    data: PathBuf,
}

impl GameLog {
    /// What was kept from the last time; the log itself is not touched.
    pub fn open(root: &Root) -> Self {
        let file = root.data().join(FILE);
        let saved = read_or_default(&file);
        GameLog {
            broken: saved.is_err(),
            saved: saved.unwrap_or_default(),
            file,
            live: false,
            news: Vec::new(),
            places: OnceLock::new(),
            data: root.as_path().join(areas::FILE),
        }
    }

    /// Allows or stops the reading. Stopping keeps what is known until [`GameLog::forget`].
    ///
    /// # Errors
    ///
    /// Fails when the choice cannot be saved.
    pub fn allow(&mut self, allowed: bool) -> Result<()> {
        self.mend()?;
        self.saved.allowed = Some(allowed);
        self.live = false;
        self.news.clear();
        self.save()
    }

    /// Erases everything that came from the log and stops the reading, which would bring it all back.
    ///
    /// # Errors
    ///
    /// Fails when the file cannot be written.
    pub fn forget(&mut self) -> Result<()> {
        self.saved = Saved { allowed: Some(false), path: self.saved.path.take(), ..Saved::default() };
        self.broken = false;
        self.news.clear();
        self.save()
    }

    /// Reads another log: the file itself or the folder of the game.
    ///
    /// # Errors
    ///
    /// Fails when there is no log of the game there.
    pub fn choose(&mut self, path: &str) -> Result<()> {
        self.mend()?;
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
        self.mend()?;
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
        self.mend()?;
        match self.saved.allowed {
            None => return Ok(json!({ "state": "ask" })),
            Some(false) => return Ok(json!({ "state": "off" })),
            Some(true) => {}
        }
        let Some(log) = self.log() else {
            return Ok(json!({ "state": "missing" }));
        };
        self.read(&log)?;
        let mut answer = self.compare(build, class, level);
        answer["path"] = json!(log);
        Ok(answer)
    }

    /// Lê o que há de novo e devolve tudo o que serve para montar as sessões. Com a leitura desligada, só o que já estava guardado.
    ///
    /// # Errors
    ///
    /// Falha quando o log ou o que foi guardado não pode ser lido.
    pub fn events(&mut self) -> Result<Value> {
        self.mend()?;
        let state = self.refresh()?;
        let known = self.places.get_or_init(|| areas::load(&self.data));
        let ids = self.saved.events.iter().filter_map(|dated| match &dated.event {
            Event::Area { id, .. } => Some(id.as_str()),
            _ => None,
        });
        let areas: BTreeMap<&str, Place> = ids.map(|id| (id, known.get(id).cloned().unwrap_or_else(|| Place::guess(id)))).collect();
        let names: BTreeSet<&String> = self.saved.names.values().filter(|name| !name.is_empty()).collect();
        // Os eventos antigos são cortados, e o último nível pode ser um deles.
        let levels: BTreeMap<&String, &Reached> = self.saved.levels.iter().filter(|(name, _)| names.contains(name)).collect();
        Ok(json!({
            "state": state, "names": names, "levels": levels, "last": self.saved.last, "events": self.saved.events, "areas": areas,
        }))
    }

    /// A morte mais nova de um personagem da pessoa; nada com a leitura desligada.
    ///
    /// # Errors
    ///
    /// Falha quando o log ou o que foi guardado não pode ser lido.
    pub fn last_death(&mut self) -> Result<Option<Death>> {
        self.mend()?;
        if self.refresh()? != "on" {
            return Ok(None);
        }
        let events = &self.saved.events;
        let found = events.iter().enumerate().rev().find_map(|(index, dated)| match &dated.event {
            Event::Death { name } if self.is_mine(name) => Some((index, &dated.at, name)),
            _ => None,
        });
        let Some((index, at, name)) = found else { return Ok(None) };
        let area = events[..index].iter().rev().find_map(|dated| match &dated.event {
            Event::Area { id, level, .. } => Some(Some((id, *level))),
            Event::Opened { .. } => Some(None),
            _ => None,
        });
        let area = area.flatten();
        let reached = events[..index].iter().rev().find_map(|dated| match &dated.event {
            Event::Level { name: who, level, .. } if who == name => Some(*level),
            _ => None,
        });
        let known = self.saved.levels.get(name).filter(|reached| reached.at <= *at).map(|reached| reached.level);
        let places = self.places.get_or_init(|| areas::load(&self.data));
        Ok(Some(Death {
            at: at.clone(),
            area: area.map(|(id, _)| places.get(id).cloned().unwrap_or_else(|| Place::guess(id)).name),
            area_level: area.map(|(_, level)| level),
            level: reached.or(known),
            builds: self.saved.names.iter().filter(|(_, who)| *who == name).map(|(build, _)| build.clone()).collect(),
        }))
    }

    fn is_mine(&self, name: &str) -> bool {
        self.saved.names.values().any(|mine| mine == name)
    }

    /// Lê o que há de novo quando a leitura está ligada, e diz como ela está.
    fn refresh(&mut self) -> Result<&'static str> {
        Ok(match self.saved.allowed {
            None => "ask",
            Some(false) => "off",
            Some(true) => match self.log() {
                None => "missing",
                Some(log) => {
                    self.read(&log)?;
                    "on"
                }
            },
        })
    }

    /// Onde a pessoa está. Sem área quando a leitura está desligada, porque a guardada seria antiga, ou quando o jogo só abriu.
    ///
    /// # Errors
    ///
    /// Falha quando o log ou o que foi guardado não pode ser lido.
    pub fn here(&mut self) -> Result<Value> {
        self.mend()?;
        let state = self.refresh()?;
        let last = self.saved.events.iter().rev().find_map(|dated| match &dated.event {
            Event::Area { id, .. } => Some(Some(id)),
            Event::Opened { .. } => Some(None),
            _ => None,
        });
        let Some(id) = last.flatten().filter(|_| state == "on") else { return Ok(json!({ "state": state })) };
        let place = self.places.get_or_init(|| areas::load(&self.data)).get(id).cloned().unwrap_or_else(|| Place::guess(id));
        Ok(json!({ "state": state, "id": id, "name": place.name }))
    }

    /// Pedidos de compra, trocas aceitas e mortes da pessoa que chegaram desde a última vez, com o app já aberto.
    ///
    /// # Errors
    ///
    /// Falha quando o log ou o que foi guardado não pode ser lido.
    pub fn news(&mut self) -> Result<Vec<Event>> {
        self.mend()?;
        if self.saved.allowed == Some(true) {
            if let Some(log) = self.log() {
                self.read(&log)?;
            }
        }
        Ok(mem::take(&mut self.news))
    }

    fn log(&self) -> Option<PathBuf> {
        self.saved.path.clone().filter(|path| path.is_file()).or_else(find)
    }

    /// Um arquivo ilegível para tudo aqui: gravar por cima perderia as sessões. Consertado, ele volta a valer.
    fn mend(&mut self) -> Result<()> {
        if self.broken {
            self.saved = read_json(&self.file)?;
            self.broken = false;
        }
        Ok(())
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
        let same = self.saved.source.as_deref() == Some(log) && self.saved.offset <= len && !self.saved.last.is_empty();
        let live = mem::replace(&mut self.live, true) && same;
        let start = if same { self.saved.offset } else { 0 }.max(len.saturating_sub(MOST_BYTES));
        if same && start == len {
            return Ok(());
        }
        let mut bytes = Vec::new();
        file.seek(SeekFrom::Start(start)).and_then(|_| file.take(len - start).read_to_end(&mut bytes)).map_err(Error::file(log))?;
        // The last line may still be being written.
        let whole = bytes.iter().rposition(|b| *b == b'\n').map_or(0, |end| end + 1);
        if !same {
            self.saved.last.clear();
            self.saved.source = Some(log.into());
        }
        let text = String::from_utf8_lossy(&bytes[..whole]);
        let mut found: Vec<Dated> = Vec::new();
        for line in text.lines() {
            let Some(at) = time_of(line) else { continue };
            if is_opening(line) {
                found.push(Dated { at: at.into(), event: Event::Opened { closed: self.saved.last.clone() } });
            } else {
                found.extend(event_in(line));
            }
            self.saved.last = at.into();
        }
        self.saved.offset = start + whole as u64;
        if same && found.is_empty() {
            return Ok(());
        }
        for dated in &found {
            if let Event::Level { name, class, level } = &dated.event {
                // O log de outra instalação do jogo pode ser mais antigo que o último lido.
                if self.saved.levels.get(name).is_some_and(|known| known.at > dated.at) {
                    continue;
                }
                self.saved.levels.insert(name.clone(), Reached { class: class.clone(), level: *level, at: dated.at.clone() });
            }
        }
        if live {
            // As telas também leem o log, então o que serve de aviso espera aqui por quem avisa.
            let news = |event: &&Event| match event {
                Event::Offer | Event::Trade { accepted: true } => true,
                Event::Death { name } => self.is_mine(name),
                _ => false,
            };
            let news: Vec<Event> = found.iter().map(|dated| &dated.event).filter(news).cloned().collect();
            self.news.extend(news);
        }
        if !same {
            // O log novo pode repetir o fim do que já foi lido; o resto só existe aqui.
            let opened = |event: &Event| matches!(event, Event::Opened { .. });
            let again = |old: &Dated| {
                found.iter().any(|new| new.at == old.at && (new.event == old.event || opened(&new.event) && opened(&old.event)))
            };
            self.saved.events.retain(|old| !again(old));
        }
        self.saved.events.extend(found);
        self.saved.events.sort_by(|a, b| a.at.cmp(&b.at));
        // shortcut: guarda só os eventos mais novos, algumas semanas de jogo; arquivar as sessões antigas se alguém pedir.
        let extra = self.saved.events.len().saturating_sub(MOST_EVENTS);
        self.saved.events.drain(..extra);
        self.save()
    }

    fn save(&self) -> Result<()> {
        write_atomic(&self.file, json!(self.saved).to_string().as_bytes())
    }
}

/// Hora em que a linha foi escrita, no relógio da pessoa.
fn time_of(line: &str) -> Option<&str> {
    static TIME: LazyLock<Regex> = LazyLock::new(|| pattern(r"^\d{4}/\d\d/\d\d \d\d:\d\d:\d\d"));
    Some(TIME.find(line)?.as_str())
}

/// Linha que o jogo escreve ao abrir. A conversa nunca tem os asteriscos logo depois da hora.
fn is_opening(line: &str) -> bool {
    static OPENING: LazyLock<Regex> = LazyLock::new(|| pattern(r"^[\d/]+ [\d:]+ \*+ LOG FILE OPENING \*+\s*$"));
    OPENING.is_match(line)
}

/// Lines of the game itself start with a colon; the ones of the chat start with the channel or the name.
fn event_in(line: &str) -> Option<Dated> {
    static LINE: LazyLock<Regex> = LazyLock::new(|| pattern(r"^(\d{4}/\d\d/\d\d \d\d:\d\d:\d\d) \d+ \w+ \[\w+ Client \d+\] (.*)$"));
    static LEVEL: LazyLock<Regex> = LazyLock::new(|| pattern(r"^: (\S+) \(([^)]+)\) is now level (\d+)$"));
    static DEATH: LazyLock<Regex> = LazyLock::new(|| pattern(r"^: (\S+) has been slain\.$"));
    static AREA: LazyLock<Regex> = LazyLock::new(|| pattern(r#"^Generating level (\d+) area "([^"]+)"(?: with seed (\d+))?"#));
    let line = LINE.captures(line.trim_end())?;
    let text = line.get(2)?.as_str();
    let event = if let Some(found) = LEVEL.captures(text) {
        Event::Level { name: found[1].into(), class: found[2].into(), level: found[3].parse().ok()? }
    } else if let Some(found) = DEATH.captures(text) {
        Event::Death { name: found[1].into() }
    } else if let Some(found) = AREA.captures(text) {
        Event::Area {
            id: found[2].into(),
            level: found[1].parse().ok()?,
            seed: found.get(3).and_then(|seed| seed.as_str().parse().ok()).unwrap_or_default(),
        }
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
        assert_eq!(event(&line(area)), Some(Event::Area { id: "MapCabaret".into(), level: 80, seed: 29 }));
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
        // O que era do log antigo continua: a pessoa apagou o arquivo do jogo, não as sessões.
        assert_eq!(game.saved.events.len(), 3);
    }

    #[test]
    fn the_log_of_another_installation_adds_to_what_is_known() {
        let (root, steam) = folder("two-logs");
        let alone = steam.with_file_name("Other.txt");
        let at = |time: &str, text: &str| line(text).replace("03:20:00", time);
        let level = |time: &str, level: u32| at(time, &format!(": Tester (Infiltrator) is now level {level}"));
        let mut game = GameLog::open(&root);
        fs::write(&steam, format!("{}{}", level("05:00:00", 91), at("06:00:00", ": Tester has been slain."))).unwrap();
        game.read(&steam).unwrap();
        fs::write(&alone, format!("{}{}", level("04:00:00", 90), at("05:30:00", ": Trade accepted."))).unwrap();
        game.read(&alone).unwrap();
        let times = |game: &GameLog| game.saved.events.iter().map(|e| e.at[11..13].to_string()).collect::<Vec<_>>();
        assert_eq!((times(&game), game.saved.levels["Tester"].level), (["04", "05", "05", "06"].map(Into::into).to_vec(), 91));
        // De volta ao primeiro log, o que ele repete não entra duas vezes.
        game.read(&steam).unwrap();
        assert_eq!(times(&game).len(), 4);
    }

    #[test]
    fn knows_when_the_game_closed_and_keeps_no_chat() {
        let (root, log) = folder("open");
        let area = r#"Generating level 80 area "MapTestOnly" with seed 7"#;
        let chat = line("#Someone: ***** LOG FILE OPENING *****").replace("03:20:00", "03:25:00");
        fs::write(&log, format!("{}{chat}2026/12/24 09:00:00 ***** LOG FILE OPENING *****\r\n", line(area))).unwrap();
        let mut game = GameLog::open(&root);
        assert_eq!(game.events().unwrap()["state"], "ask");
        game.allow(true).unwrap();
        game.choose(log.to_str().unwrap()).unwrap();
        game.claim("Mine", Some("Tester")).unwrap();
        let told = game.events().unwrap();
        assert_eq!((&told["state"], &told["last"], &told["names"]), (&json!("on"), &json!("2026/12/24 09:00:00"), &json!(["Tester"])));
        assert_eq!(told["events"].as_array().unwrap().len(), 2);
        assert_eq!(told["events"][1], json!({ "at": "2026/12/24 09:00:00", "kind": "opened", "closed": "2026/12/24 03:25:00" }));
        assert_eq!(told["areas"]["MapTestOnly"], json!({ "name": "Test Only", "kind": "map" }));
        game.allow(false).unwrap();
        let off = GameLog::open(&root).events().unwrap();
        assert_eq!((&off["state"], off["events"].as_array().unwrap().len()), (&json!("off"), 2));
    }

    #[test]
    fn says_where_the_player_is_only_while_reading() {
        let (root, log) = folder("here");
        let mut game = GameLog::open(&root);
        assert_eq!(game.here().unwrap(), json!({ "state": "ask" }));
        let area = |id: &str| line(&format!(r#"Generating level 2 area "{id}" with seed 7"#));
        fs::write(&log, format!("{}{}{}", area("G1_1"), area("MapTestOnly"), line(": Tester has been slain."))).unwrap();
        game.allow(true).unwrap();
        game.choose(log.to_str().unwrap()).unwrap();
        assert_eq!(game.here().unwrap(), json!({ "state": "on", "id": "MapTestOnly", "name": "Test Only" }));
        fs::OpenOptions::new().append(true).open(&log).unwrap().write_all(b"2026/12/24 09:00:00 ***** LOG FILE OPENING *****\r\n").unwrap();
        assert_eq!(game.here().unwrap(), json!({ "state": "on" }));
        game.allow(false).unwrap();
        assert_eq!(game.here().unwrap(), json!({ "state": "off" }));
    }

    #[test]
    fn damaged_file_is_not_replaced_until_the_player_erases_it() {
        let (root, _) = folder("damaged");
        let file = root.as_path().join(FILE);
        fs::write(&file, "{ half").unwrap();
        let mut game = GameLog::open(&root);
        assert!(matches!(game.allow(true), Err(Error::InvalidFile { .. })));
        assert!(game.events().is_err() && game.check("Mine", "Infiltrator", 85).is_err());
        assert_eq!(fs::read_to_string(&file).unwrap(), "{ half");
        game.forget().unwrap();
        assert_eq!(GameLog::open(&root).events().unwrap()["state"], "off");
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
    fn only_what_happens_with_the_app_open_is_news() {
        let (root, log) = folder("news");
        let offer = line("@From Buyer: Hi, I would like to buy your ring");
        let write = |text: &str| fs::OpenOptions::new().append(true).create(true).open(&log).unwrap().write_all(text.as_bytes()).unwrap();
        write(&offer);
        let mut game = GameLog::open(&root);
        assert!(game.news().unwrap().is_empty());
        game.allow(true).unwrap();
        game.choose(log.to_str().unwrap()).unwrap();
        assert!(game.news().unwrap().is_empty());
        write(&format!("{offer}{}{}{}", line(": Trade cancelled."), line(": Trade accepted."), line(": Tester has been slain.")));
        // Uma tela leu antes de quem avisa.
        game.events().unwrap();
        assert_eq!(game.news().unwrap(), [Event::Offer, Event::Trade { accepted: true }]);
        assert!(game.news().unwrap().is_empty());
        write(&offer);
        assert!(GameLog::open(&root).news().unwrap().is_empty());
    }

    #[test]
    fn the_newest_death_of_the_player_comes_with_what_the_log_knows() {
        let (root, log) = folder("death");
        let write = |text: &str| fs::OpenOptions::new().append(true).create(true).open(&log).unwrap().write_all(text.as_bytes()).unwrap();
        let area = |id: &str, level: u32| line(&format!(r#"Generating level {level} area "{id}" with seed 7"#));
        write(&format!("{LEVEL}\r\n{}{}", area("MapTestOnly", 80), line(": Tester has been slain.")));
        let mut game = GameLog::open(&root);
        assert_eq!(game.last_death().unwrap(), None);
        game.allow(true).unwrap();
        game.choose(log.to_str().unwrap()).unwrap();
        // Sem ligar o personagem a um build, a morte pode ser de qualquer um do grupo.
        assert_eq!(game.last_death().unwrap(), None);
        game.claim("Mine", Some("Tester")).unwrap();
        let old = game.last_death().unwrap().unwrap();
        assert_eq!((old.area.as_deref(), old.area_level, old.level), (Some("Test Only"), Some(80), Some(90)));
        assert_eq!(old.builds, ["Mine"]);
        assert!(game.news().unwrap().is_empty(), "o que já estava no log não é novidade");

        let later = |text: String| text.replace("03:20:00", "05:00:00");
        write(&later(format!("{}{}", line(": Friend has been slain."), line(": Tester has been slain."))));
        assert_eq!(game.news().unwrap(), [Event::Death { name: "Tester".into() }]);
        assert_eq!(game.last_death().unwrap().unwrap().at, "2026/12/24 05:00:00");
        assert_eq!(game.events().unwrap()["levels"]["Tester"]["level"], 90);
        game.allow(false).unwrap();
        assert_eq!(game.last_death().unwrap(), None);
    }

    #[test]
    fn finds_the_libraries_of_steam() {
        let list = "\t\"0\"\n\t{\n\t\t\"path\"\t\t\"D:\\\\SteamLibrary\"\n\t\t\"label\"\t\t\"\"\n";
        assert_eq!(libraries(list), [r"D:\SteamLibrary"]);
    }
}
