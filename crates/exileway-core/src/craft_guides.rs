//! Guias de craft que a pessoa montou de um vídeo, no formato de `ui/crafts.json`. Só entram depois que ela aprova.

use crate::craft_video::link;
use crate::patch_notes::item_names;
use crate::root::{read_json, write_atomic};
use crate::{Error, Result, Root};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::sync::{Mutex, OnceLock, PoisonError};

const FILE: &str = "craft-guides.json";
const DATA: &str = "vendor/pob/src/Data";
const MOD_FILES: [&str; 9] =
    ["ModItem", "ModItemExclusive", "ModJewel", "ModVeiled", "VerisiumCrafts", "ModRunes", "ModCharm", "ModFlask", "ModCorrupted"];
const MAX_BYTES: usize = 64 * 1024;
const MOST_FOUND: usize = 20;
/// Começo do identificador, que separa os guias da pessoa dos da base pública.
pub(crate) const PREFIX: &str = "mine-";

/// Quanto o autor diz que o craft custa.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub enum Budget {
    Low,
    Medium,
    High,
    #[default]
    Unknown,
}

/// Raridade da base.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub enum Rarity {
    Normal,
    Magic,
    Rare,
}

/// Onde um nome foi encontrado.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub enum Mark {
    Both,
    Pob,
    Prices,
    Unrecognized,
}

/// Espaço do equipamento.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Slot {
    pub slot: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub change: Option<String>,
}

/// Item de onde o craft parte.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Base {
    #[serde(default)]
    pub names: Vec<String>,
    pub rarity: Rarity,
    #[serde(default)]
    pub item_level: Option<u32>,
    pub needs: String,
}

/// O que se gasta por tentativa.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Material {
    pub name: String,
    pub quantity: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

/// O que o assistente escreve sobre o craft.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Plan {
    pub title: String,
    pub goal: String,
    pub slots: Vec<Slot>,
    pub base: Base,
    #[serde(default)]
    pub budget: Budget,
    #[serde(default)]
    pub mods: Vec<String>,
    pub materials: Vec<Material>,
    pub stop: String,
    pub risks: Vec<String>,
}

/// O que fazer num passo.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Action {
    #[serde(rename = "use")]
    pub used: Vec<String>,
    pub text: String,
    pub expect: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fail: Option<String>,
    pub risk: String,
    /// Trecho da legenda de onde o passo saiu.
    pub quote: String,
}

/// Minuto do vídeo, como `12:34`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Cite {
    pub id: String,
    pub at: String,
}

/// Um passo com a fonte.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Step {
    #[serde(flatten)]
    pub action: Action,
    pub sources: Vec<Cite>,
}

/// O vídeo.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Source {
    /// Título.
    pub title: String,
    /// Quem fez.
    pub author: String,
    /// Link; vazio quando veio de um arquivo e a pessoa não informou.
    pub url: String,
    /// Data, como `2026-12-19`; vazia quando não se sabe.
    pub date: String,
    /// Idioma da legenda; vazio quando não se sabe.
    pub language: String,
    /// De onde a legenda veio: `author`, `auto`, `translated` ou `file`.
    pub captions: String,
    /// Duração em segundos.
    pub duration: u32,
}

/// Quantos autores concordam: um guia da pessoa tem sempre um só.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Confidence {
    pub level: String,
    pub agree: Vec<String>,
}

/// Um guia da pessoa.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Guide {
    /// Identificador único, com o prefixo dos guias da pessoa.
    pub id: String,
    /// O craft.
    #[serde(flatten)]
    pub plan: Plan,
    /// Os passos, em ordem.
    pub steps: Vec<Step>,
    /// O vídeo.
    pub source: Source,
    /// Refeita a cada conferência.
    pub confidence: Confidence,
    /// Data do vídeo, onde a base pública a guarda.
    pub date: String,
    /// Cada nome e mod citado, e onde ele existe. Refeito a cada conferência.
    pub names: BTreeMap<String, Mark>,
    /// Nomes que o assistente escreveu de um jeito que a legenda não traz.
    #[serde(default)]
    pub unheard: Vec<String>,
}

/// Uma mudança pedida pela tela.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Change {
    /// Guarda um guia que a pessoa aprovou, ou traz de volta um removido.
    Put {
        /// O guia.
        guide: Box<Guide>,
    },
    /// Tira um guia.
    Drop {
        /// Identificador dele.
        id: String,
    },
}

/// Os nomes que o Path of Building e a tabela de preços conhecem.
#[derive(Debug, Default)]
pub(crate) struct Known {
    pob: HashSet<String>,
    prices: HashSet<String>,
    pub(crate) mods: HashSet<String>,
}

impl Known {
    pub(crate) fn load(root: &Root) -> Result<Self> {
        let read = |file: &str| {
            let path = root.as_path().join(DATA).join(format!("{file}.lua"));
            fs::read_to_string(&path).map_err(Error::file(&path))
        };
        let mut pob: HashSet<String> = item_names(root)?.into_iter().collect();
        for (file, pattern) in [
            ("CurrencyNames", r#"= "([^"]+)""#),
            ("Essence", r#"\bname = "([^"]+)""#),
            ("LiquidEmotions", r#"\bname = "([^"]+)""#),
            ("ModRunes", r#"(?m)^\t\["([^"]+)"\] = \{"#),
        ] {
            let pattern = Regex::new(pattern).expect("fixed pattern");
            pob.extend(pattern.captures_iter(&read(file)?).map(|found| found[1].to_string()));
        }
        let (quoted, mut mods) = (Regex::new(r#""([^"]*)""#).expect("fixed pattern"), HashSet::new());
        for file in MOD_FILES {
            let text = read(file)?;
            mods.extend(quoted.captures_iter(&text).flat_map(|found| found[1].split("\\n").map(template).collect::<Vec<_>>()));
        }
        // Só o que já foi baixado: conferir um nome não consulta a rede, e sem os preços vale o Path of Building.
        let saved = read_json::<Value>(&root.as_path().join("cache/prices.json")).unwrap_or_default();
        let prices = saved["quotes"].as_array().into_iter().flatten().filter_map(|q| Some(q["name"].as_str()?.to_string())).collect();
        Ok(Known { pob, prices, mods })
    }

    fn name(&self, name: &str) -> Mark {
        match (self.pob.contains(name), self.prices.contains(name)) {
            (true, true) => Mark::Both,
            (true, false) => Mark::Pob,
            (false, true) => Mark::Prices,
            (false, false) => Mark::Unrecognized,
        }
    }

    /// Nomes com todas as palavras do texto ou, sem nenhum, com alguma delas.
    pub(crate) fn find(&self, text: &str) -> Vec<&str> {
        let text = text.to_lowercase();
        let words: Vec<&str> = text.split_whitespace().collect();
        let pick = |fits: &dyn Fn(&str) -> bool| {
            let names = self.pob.union(&self.prices).map(String::as_str);
            let mut found: Vec<&str> = names.filter(|name| fits(&name.to_lowercase())).collect();
            found.sort_by_key(|name| (name.len(), *name));
            found.truncate(MOST_FOUND);
            found
        };
        let all = pick(&|name| !words.is_empty() && words.iter().all(|word| name.contains(word)));
        if all.is_empty() {
            return pick(&|name| words.iter().any(|word| word.len() > 3 && name.contains(word)));
        }
        all
    }
}

/// O mod sem os valores: `+(5-8) to Strength` e `+# to Strength` são o mesmo.
pub(crate) fn template(line: &str) -> String {
    static NUMBER: OnceLock<Regex> = OnceLock::new();
    let number = NUMBER.get_or_init(|| Regex::new(r"\(?-?\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?\)?").expect("fixed pattern"));
    number.replace_all(line.trim(), "#").to_lowercase()
}

/// `12:34` em segundos.
pub(crate) fn seconds(at: &str) -> Option<u32> {
    let (minutes, seconds) = at.split_once(':')?;
    let digits = |text: &str| text.bytes().all(|b| b.is_ascii_digit());
    let fits = !minutes.is_empty() && digits(minutes) && seconds.len() == 2 && digits(seconds);
    let (minutes, seconds): (u32, u32) = fits.then(|| Some((minutes.parse().ok()?, seconds.parse().ok()?)))??;
    (seconds < 60).then(|| minutes.checked_mul(60)?.checked_add(seconds))?
}

pub(crate) fn refused(name: &'static str, reason: impl Into<String>) -> Error {
    Error::InvalidArgument { name, reason: reason.into() }
}

impl Guide {
    pub(crate) fn used_names(&self) -> impl Iterator<Item = &String> {
        let materials = self.plan.materials.iter().map(|m| &m.name);
        self.plan.base.names.iter().chain(materials).chain(self.steps.iter().flat_map(|s| &s.action.used))
    }

    /// O mesmo guia com os nomes conferidos. Nada é corrigido: o que não existe só fica marcado.
    pub(crate) fn checked(mut self, known: &Known) -> Result<Self> {
        let plan = &self.plan;
        let required = [
            ("title", &plan.title),
            ("goal", &plan.goal),
            ("needs", &plan.base.needs),
            ("stop", &plan.stop),
            ("author", &self.source.author),
        ];
        if let Some((name, _)) = required.into_iter().find(|(_, text)| text.trim().is_empty()) {
            return Err(refused(name, format!("{name} is empty")));
        }
        if plan.slots.is_empty() || self.steps.is_empty() || plan.risks.is_empty() {
            return Err(refused("steps", "slots, steps and risks cannot be empty"));
        }
        if !self.id.starts_with(PREFIX) || json!(self).to_string().len() > MAX_BYTES {
            return Err(refused("guide", "too long"));
        }
        if !self.source.url.is_empty() || self.source.captions != "file" {
            link(&self.source.url)?;
        }
        for (n, Step { action, sources }) in self.steps.iter().enumerate() {
            let n = n + 1;
            if [&action.text, &action.expect, &action.risk].iter().any(|text| text.trim().is_empty()) {
                return Err(refused("steps", format!("step {n} needs text, expect and risk")));
            }
            let end = self.source.duration;
            let inside = |cite: &Cite| cite.id == self.id && seconds(&cite.at).is_some_and(|at| at <= end);
            if sources.is_empty() || !sources.iter().all(inside) {
                return Err(refused(
                    "at",
                    format!("the minute of step {n} is not in the video, which ends at {}:{:02}", end / 60, end % 60),
                ));
            }
        }
        let names = self.used_names().map(|name| (name.clone(), known.name(name)));
        let mods = self.plan.mods.iter().map(|line| {
            let mark = if known.mods.contains(&template(line)) { Mark::Pob } else { Mark::Unrecognized };
            (line.clone(), mark)
        });
        let names: BTreeMap<_, _> = names.chain(mods).collect();
        self.unheard.retain(|name| names.contains_key(name));
        self.names = names;
        self.confidence = Confidence { level: "low".into(), agree: vec![self.id.clone()] };
        self.date.clone_from(&self.source.date);
        Ok(self)
    }
}

/// Confere de novo um guia que a pessoa corrigiu, sem guardar.
///
/// # Errors
///
/// Falha quando falta um texto, um passo está fora do vídeo, o link não serve ou faltam os dados do Path of Building.
pub fn check(root: &Root, guide: Guide) -> Result<Guide> {
    guide.checked(&Known::load(root)?)
}

/// Os guias da pessoa, depois da mudança quando há uma.
///
/// # Errors
///
/// Falha quando o guia não passa em [`check`] ou o arquivo não pode ser lido ou gravado; um arquivo ilegível fica como está.
pub fn open(root: &Root, change: Option<Change>) -> Result<Vec<Guide>> {
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let file = root.as_path().join(FILE);
    let mut guides: Vec<Guide> = if file.exists() { read_json(&file)? } else { Vec::new() };
    match change {
        None => return Ok(guides),
        Some(Change::Put { guide }) => {
            let guide = check(root, *guide)?;
            guides.retain(|old| old.id != guide.id);
            guides.push(guide);
            guides.sort_by(|a, b| a.id.cmp(&b.id));
        }
        Some(Change::Drop { id }) => guides.retain(|guide| guide.id != id),
    }
    write_atomic(&file, json!(guides).to_string().as_bytes())?;
    Ok(guides)
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub(crate) fn known() -> Known {
        let set = |names: &[&str]| names.iter().map(|n| n.to_string()).collect();
        Known {
            pob: set(&["Chaos Orb", "Sapphire Ring", "Perfect Essence of Abrasion"]),
            prices: set(&["Chaos Orb", "Omen of Testing"]),
            mods: ["+(5-8) to Strength", "(10-20)% increased Attack Speed"].into_iter().map(template).collect(),
        }
    }

    pub(crate) fn guide() -> Value {
        json!({
            "id": "mine-1", "title": "Test", "goal": "Test", "slots": [{ "slot": "Ring" }],
            "base": { "names": ["Sapphire Ring"], "rarity": "rare", "itemLevel": null, "needs": "Any" },
            "mods": ["+# to Strength", "+7 to Strength", "+# to Wishes"],
            "materials": [{ "name": "Omen of Testing", "quantity": "1" }],
            "steps": [{ "use": ["Chaos Orb", "Chaos orb"], "text": "Use", "expect": "One mod", "risk": "None", "quote": "use it",
                "sources": [{ "id": "mine-1", "at": "1:05" }] }],
            "stop": "Stop", "risks": ["Money"], "date": "", "names": {}, "unheard": ["Omen of Testing", "Gone"],
            "confidence": { "level": "high", "agree": ["a", "b", "c"] },
            "source": { "title": "T", "author": "Someone", "url": "https://video.example/watch?v=1", "date": "2026-12-20",
                "language": "en", "captions": "auto", "duration": 65 },
        })
    }

    fn checked(edit: impl FnOnce(&mut Value)) -> Result<Guide> {
        let mut raw = guide();
        edit(&mut raw);
        serde_json::from_value::<Guide>(raw).unwrap().checked(&known())
    }

    #[test]
    fn an_unknown_name_is_marked_and_never_fixed() {
        let guide = checked(|_| ()).unwrap();
        let marks: Vec<_> =
            ["Chaos Orb", "Chaos orb", "Sapphire Ring", "Omen of Testing", "+# to Strength", "+7 to Strength", "+# to Wishes"]
                .map(|n| guide.names[n])
                .into();
        use Mark::{Both, Pob, Prices, Unrecognized};
        assert_eq!(marks, [Both, Unrecognized, Pob, Prices, Pob, Pob, Unrecognized]);
        assert_eq!(guide.steps[0].action.used, ["Chaos Orb", "Chaos orb"]);
        assert_eq!((guide.confidence.level.as_str(), guide.unheard), ("low", vec!["Omen of Testing".to_string()]));
    }

    #[test]
    fn a_minute_outside_the_video_is_refused() {
        for at in ["1:06", "99:00", "1:5", "65", "-1:00", "1:60", "", "99999999999:00"] {
            let error = checked(|g| g["steps"][0]["sources"][0]["at"] = json!(at)).unwrap_err();
            assert!(matches!(error, Error::InvalidArgument { name: "at", .. }), "{at}");
        }
        assert!(checked(|g| g["steps"][0]["sources"] = json!([])).is_err());
    }

    #[test]
    fn a_guide_needs_an_author_and_a_link_unless_it_came_from_a_file() {
        assert!(checked(|g| g["source"]["author"] = json!(" ")).is_err());
        assert!(checked(|g| g["source"]["url"] = json!("")).is_err());
        assert!(checked(|g| g["source"]["url"] = json!("javascript:run()")).is_err());
        assert!(checked(|g| {
            g["source"]["url"] = json!("");
            g["source"]["captions"] = json!("file");
        })
        .is_ok());
        assert!(checked(|g| g["steps"] = json!([])).is_err());
    }

    #[test]
    fn names_are_found_by_word() {
        let known = known();
        assert_eq!(known.find("essence abrasion"), ["Perfect Essence of Abrasion"]);
        assert_eq!(known.find("essence of aberration"), ["Perfect Essence of Abrasion"]);
        assert!(known.find("  ").is_empty());
    }

    #[test]
    #[cfg(unix)]
    #[ignore = "precisa de vendor/"]
    fn an_approved_guide_is_kept_leaves_and_comes_back() {
        let repo = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..").canonicalize().unwrap();
        let dir = std::env::temp_dir().join(format!("exileway-craft-guides-kept-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        std::os::unix::fs::symlink(repo.join("vendor"), dir.join("vendor")).unwrap();
        let root = Root::new(&dir);

        // Os nomes que a base pública marca como do Path of Building são reconhecidos aqui também.
        let (known, base) = (Known::load(&root).unwrap(), read_json::<Value>(&repo.join("ui/crafts.json")).unwrap());
        for (name, mark) in base["names"].as_object().unwrap() {
            assert_eq!(known.name(name) == Mark::Pob, ["both", "pob"].contains(&mark.as_str().unwrap()), "{name}");
        }
        assert!(known.mods.contains(&template("+# to Level of all Spell Skills")) && !known.mods.contains(&template("+# to Wishes")));

        let put = |guide: Value| open(&root, Some(serde_json::from_value(json!({ "kind": "put", "guide": guide })).unwrap()));
        let mut late = guide();
        late["steps"][0]["sources"][0]["at"] = json!("1:06");
        assert!(put(late).is_err() && !dir.join(FILE).exists());
        let kept = put(guide()).unwrap();
        assert_eq!((kept.len(), kept[0].names["Chaos orb"]), (1, Mark::Unrecognized));
        assert!(open(&root, Some(Change::Drop { id: "mine-1".into() })).unwrap().is_empty());
        assert_eq!(put(json!(kept[0])).unwrap(), kept);
        assert_eq!(open(&root, None).unwrap(), kept);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_damaged_file_stays_as_it_is() {
        let dir = std::env::temp_dir().join(format!("exileway-craft-guides-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let root = Root::new(&dir);
        assert!(open(&root, None).unwrap().is_empty());
        fs::write(dir.join(FILE), "[{ half").unwrap();
        assert_eq!(open(&root, Some(Change::Drop { id: "mine-1".into() })).unwrap_err().code(), "file_invalid");
        assert_eq!(fs::read_to_string(dir.join(FILE)).unwrap(), "[{ half");
        fs::remove_dir_all(dir).unwrap();
    }
}
