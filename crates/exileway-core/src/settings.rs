use crate::root::{read_json, read_or_default, write_atomic};
use crate::tools::SHARED_KINDS;
use crate::{Error, Result, Root};
use exileway_pob::Group;
use exileway_trade::shop::is_account;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::fs;
use std::ops::RangeInclusive;

const FILE: &str = "settings.json";
/// Cópia do arquivo que não deu para ler.
const DAMAGED: &str = "settings.json.bad";
/// Shortcut that measures an item until the player picks another one.
pub const DEFAULT_CAPTURE_KEY: &str = "Alt+KeyX";

/// Shortcut that suggests a craft until the player picks another one.
pub const DEFAULT_CRAFT_KEY: &str = "Alt+KeyC";

/// O que fazer quando o jogo abre. Fora de `Off`, o app fica na bandeja.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OnGame {
    /// Nada, e o app fecha junto com a janela.
    #[default]
    Off,
    /// Mostrar a janela.
    Window,
    /// Só deixar os atalhos e o overlay prontos.
    Overlay,
}

/// Quando usar o tema de alto contraste.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Contrast {
    /// Quando o sistema pede.
    #[default]
    System,
    /// Sempre.
    On,
    /// Nunca.
    Off,
}

/// Idioma em que o app fala com a pessoa.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    /// O do sistema, ou inglês quando não há tradução.
    #[default]
    System,
    /// Português.
    Pt,
    /// Inglês.
    En,
}

/// Tamanhos de texto aceitos, em porcentagem do normal.
const TEXT_SIZES: RangeInclusive<u16> = 100..=150;

/// Mais que isso, a medição dos outros demora mais do que a pessoa olha para o cartão.
const MAX_OTHERS: usize = 3;

/// Skill principal que a pessoa escolheu para um build.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MainSkill {
    /// Posição do grupo de gemas, a partir de 1 como no Path of Building.
    pub group: usize,
    /// Primeira gema do grupo, para achá-lo de novo quando uma importação muda a ordem.
    pub gem: String,
}

impl MainSkill {
    /// Onde a skill está agora; nada quando o personagem não a tem mais.
    pub(crate) fn find(&self, groups: &[Group]) -> Option<usize> {
        let is_it = |g: &Group| g.gems.first().is_some_and(|gem| gem.name == self.gem);
        let same_place = self.group.checked_sub(1).and_then(|i| groups.get(i)).is_some_and(is_it);
        same_place.then_some(self.group).or_else(|| Some(groups.iter().position(is_it)? + 1))
    }
}

/// Choices of the player; empty means "decide from what is on the machine".
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    /// Build in use.
    pub build: Option<String>,
    /// Identifier of the followed planner build.
    pub plan: Option<String>,
    /// Character name.
    pub character: Option<String>,
    /// Assistant agent.
    pub agent: Option<String>,
    /// Shortcut that measures the item under the cursor; an empty text turns it off.
    pub capture_key: Option<String>,
    /// Shortcut that suggests how to craft the item under the cursor; an empty text turns it off.
    pub craft_key: Option<String>,
    /// Shortcut that reads the stash tab from one picture of the game; off until the player turns it on.
    pub tab_key: Option<String>,
    /// Atalho que mostra o que importa na área atual; desligado até a pessoa ligar.
    pub area_key: Option<String>,
    /// O que fazer quando o jogo abre.
    pub on_game: OnGame,
    /// Abrir o app junto com o Windows.
    pub start_with_system: bool,
    /// Outros personagens em que o cartão do jogo também mede o item; vazio desliga.
    pub other_builds: Vec<String>,
    /// Skill principal por build, quando não é a que está salva no Path of Building.
    pub main_skills: BTreeMap<String, MainSkill>,
    /// Dados que o assistente não pode ler, como em [`crate::tools::available`].
    pub hidden_from_assistant: Vec<String>,
    /// Não buscar sozinho as notas de patch, como em [`crate::patch_feed`].
    pub patch_notes_off: bool,
    /// Idioma do app e do overlay.
    pub language: Language,
    /// Alto contraste no app e no overlay.
    pub contrast: Contrast,
    /// Fonte de leitura mais fácil no lugar da normal.
    pub easy_font: bool,
    /// Tamanho do texto em porcentagem do normal.
    pub text_size: Option<u16>,
    /// Conta dos anúncios que a tela Vendas acompanha.
    pub shop_account: Option<String>,
    /// Ler os anúncios dessa conta no site do trade; desligado até a pessoa confirmar.
    pub shop_watch: bool,
}

impl Settings {
    /// As escolhas salvas, ou o padrão quando não há nenhuma. Um arquivo ilegível esconde tudo do assistente,
    /// e não busca as notas de patch, porque pode haver algo desligado nele.
    pub fn load(root: &Root) -> Self {
        let file = root.data().join(FILE);
        read_json(&file).unwrap_or_else(|_| {
            let damaged = !matches!(file.try_exists(), Ok(false));
            let hidden = if damaged { &SHARED_KINDS[..] } else { &[][..] };
            let hidden_from_assistant = hidden.iter().map(ToString::to_string).collect();
            Settings { hidden_from_assistant, patch_notes_off: damaged, ..Settings::default() }
        })
    }

    /// Se o assistente pode ler este dado.
    pub(crate) fn shares(root: &Root, kind: &str) -> bool {
        !Settings::load(root).hidden_from_assistant.iter().any(|hidden| hidden == kind)
    }

    /// Estas escolhas com só os campos de `change` trocados: quem pede pode ter uma cópia velha dos outros.
    ///
    /// # Errors
    ///
    /// Falha quando um campo tem um valor que não serve.
    pub fn with(&self, change: Map<String, Value>) -> Result<Self> {
        let mut fields = json!(self);
        if let Some(fields) = fields.as_object_mut() {
            fields.extend(change);
        }
        serde_json::from_value(fields).map_err(|e| Error::InvalidArgument { name: "settings", reason: e.to_string() })
    }

    /// Salva as escolhas. Um arquivo ilegível vai antes para uma cópia ao lado.
    ///
    /// # Errors
    ///
    /// Falha quando um dos arquivos não pode ser gravado.
    pub fn save(&self, root: &Root) -> Result<()> {
        let file = root.data().join(FILE);
        if read_or_default::<Settings>(&file).is_err() {
            let copy = root.data().join(DAMAGED);
            fs::copy(&file, &copy).map_err(Error::file(&copy))?;
        }
        write_atomic(&file, format!("{:#}\n", json!(self)).as_bytes())
    }

    /// Shortcut in effect; empty when it is off.
    pub fn capture_key(&self) -> &str {
        self.capture_key.as_deref().unwrap_or(DEFAULT_CAPTURE_KEY)
    }

    /// Craft shortcut in effect; empty when it is off.
    pub fn craft_key(&self) -> &str {
        self.craft_key.as_deref().unwrap_or(DEFAULT_CRAFT_KEY)
    }

    /// Stash tab shortcut in effect; empty when it is off.
    pub fn tab_key(&self) -> &str {
        self.tab_key.as_deref().unwrap_or_default()
    }

    /// Atalho da área em vigor; vazio quando está desligado.
    pub fn area_key(&self) -> &str {
        self.area_key.as_deref().unwrap_or_default()
    }

    /// Tamanho do texto em vigor, em porcentagem do normal.
    pub fn text_size(&self) -> u16 {
        self.text_size.unwrap_or_default().clamp(*TEXT_SIZES.start(), *TEXT_SIZES.end())
    }

    /// A conta a ler no site do trade; nada enquanto a pessoa não liga.
    pub fn shop(&self) -> Option<&str> {
        self.shop_account.as_deref().filter(|name| self.shop_watch && is_account(name))
    }

    /// Os outros personagens a medir, sem o que está em uso.
    pub fn others(&self, active: &str) -> Vec<String> {
        self.other_builds.iter().filter(|name| *name != active).take(MAX_OTHERS).cloned().collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use exileway_pob::Gem;

    #[test]
    fn main_skill_is_found_again_after_an_import() {
        let groups = |names: &[&str]| -> Vec<Group> {
            let gem = |name: &&str| Gem { name: (*name).into(), level: 1, quality: 0 };
            names.iter().map(|name| Group { slot: None, gems: vec![gem(name)] }).collect()
        };
        let chosen = MainSkill { group: 3, gem: "Spark".into() };
        assert_eq!(chosen.find(&groups(&["Spark", "Clarity", "Spark"])), Some(3));
        assert_eq!(chosen.find(&groups(&["Clarity", "Spark"])), Some(2));
        assert_eq!(chosen.find(&groups(&["Clarity"])), None);
    }

    #[test]
    fn reads_settings_saved_before_the_capture_key() {
        let old: Settings = serde_json::from_str(r#"{ "build": "Mine", "plan": null }"#).unwrap();
        assert_eq!((old.build.as_deref(), old.capture_key(), old.craft_key()), (Some("Mine"), DEFAULT_CAPTURE_KEY, DEFAULT_CRAFT_KEY));
        assert_eq!((old.area_key(), old.shop()), ("", None));
        assert_eq!((old.on_game, old.start_with_system), (OnGame::Off, false));
        assert_eq!((old.language, old.contrast, old.easy_font, old.text_size()), (Language::System, Contrast::System, false, 100));
        assert_eq!(Settings { text_size: Some(900), ..old.clone() }.text_size(), 150);
        assert_eq!(Settings { capture_key: Some(String::new()), ..old }.capture_key(), "");
    }

    #[test]
    fn a_damaged_file_is_kept_and_does_not_open_data_to_the_assistant() {
        let folder = std::env::temp_dir().join(format!("exileway-settings-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let root = Root::new(folder.clone());
        assert!(Settings::shares(&root, "stash"));
        fs::write(folder.join(FILE), "{ half").unwrap();
        Settings { build: Some("Other".into()), ..Settings::load(&root) }.save(&root).unwrap();
        assert_eq!(Settings::load(&root).build.as_deref(), Some("Other"));
        assert!(SHARED_KINDS.iter().all(|kind| !Settings::shares(&root, kind)));
        assert_eq!(fs::read_to_string(folder.join(DAMAGED)).unwrap(), "{ half");
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn a_change_keeps_every_other_choice() {
        let change = |value: Value| value.as_object().unwrap().clone();
        let now = Settings { build: Some("B".into()), plan: Some("p".into()), other_builds: vec!["C".into()], ..Settings::default() };
        let next = now.with(change(json!({ "contrast": "on", "plan": null }))).unwrap();
        assert_eq!(next, Settings { contrast: Contrast::On, plan: None, ..now.clone() });
        assert!(now.with(change(json!({ "contrast": 3 }))).is_err());
    }

    #[test]
    fn others_are_off_by_default_and_skip_the_active_one() {
        assert!(Settings::default().others("A").is_empty());
        let chosen = Settings { other_builds: ["A", "B", "C", "D", "E"].map(String::from).into(), ..Settings::default() };
        assert_eq!(chosen.others("A"), ["B", "C", "D"]);
    }
}
