use serde::Serialize;
use std::collections::BTreeMap;

const DEFENCES: [&str; 3] = ["Evasion", "Energy Shield", "Armour"];
const SKIPPED: [&str; 4] = ["Unique ID", "Radius", "Limited", "Has Alt"];

/// An item in the text format of the game and of Path of Building.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Item {
    /// `Normal`, `Magic`, `Rare`, `Unique`…
    pub rarity: String,
    /// Name of the item, or of its base when it has none.
    pub name: String,
    /// Base type.
    pub base: String,
    /// Item level.
    #[serde(rename = "ilvl")]
    pub item_level: Option<String>,
    /// Character level needed to equip it.
    #[serde(rename = "req")]
    pub required_level: Option<String>,
    /// Quality, in percent.
    pub quality: Option<String>,
    /// Implicit mods.
    pub implicits: Vec<String>,
    /// Explicit mods.
    pub mods: Vec<String>,
    /// Defence values printed on the item.
    pub defence: BTreeMap<String, String>,
}

impl Item {
    /// Whether the text is what the game and the trade site copy for an item.
    pub fn is_copied(text: &str) -> bool {
        let start = text.trim_start();
        start.starts_with("Item Class:") || start.starts_with("Rarity:")
    }

    /// Se é um item copiado com o jogo em outro idioma: a mesma forma, uma linha `nome: valor` e as seções separadas
    /// por traços, sem as palavras em inglês.
    pub fn is_translated(text: &str) -> bool {
        let first = text.trim_start().lines().next().unwrap_or_default();
        !Self::is_copied(text) && first.contains([':', '：']) && text.lines().any(|line| line.trim() == "--------")
    }

    /// Reads the text that Path of Building saves for an item; unknown lines count as mods.
    pub fn parse(text: &str) -> Self {
        let lines: Vec<&str> = text.lines().map(str::trim).filter(|l| !l.is_empty()).collect();
        let rarity = capitalize(lines.first().and_then(|l| l.split_once(':')).map_or("", |(_, r)| r.trim()));
        let name = lines.get(1).copied().unwrap_or_default();
        let named = matches!(rarity.as_str(), "Rare" | "Unique");
        let base = lines.get(2).copied().filter(|_| named).unwrap_or(name);
        let mut item = Item { rarity, name: name.into(), base: base.into(), ..Item::default() };
        let (mut mods, mut implicits) = (Vec::new(), 0);
        for line in lines.iter().skip(2) {
            let (key, value) = line.split_once(':').map_or((*line, ""), |(k, v)| (k, v.trim()));
            match key {
                "Item Level" => item.item_level = Some(value.into()),
                "LevelReq" => item.required_level = Some(value.into()),
                "Quality" => item.quality = Some(value.into()),
                "Implicits" => implicits = value.parse().unwrap_or(0),
                "Sockets" | "Rune" => {}
                _ if DEFENCES.contains(&key) => drop(item.defence.insert(key.into(), value.into())),
                _ if *line == base || SKIPPED.iter().any(|s| line.starts_with(s)) => {}
                _ => mods.push(without_tags(line)),
            }
        }
        item.mods = mods.split_off(implicits.min(mods.len()));
        item.implicits = mods;
        item
    }

    /// Whether the item is a unique.
    pub fn is_unique(&self) -> bool {
        self.rarity == "Unique"
    }
}

fn capitalize(word: &str) -> String {
    let lower = word.to_lowercase();
    let mut chars = lower.chars();
    chars.next().map(|c| c.to_uppercase().chain(chars).collect()).unwrap_or_default()
}

fn without_tags(line: &str) -> String {
    let (mut out, mut depth) = (String::new(), 0);
    for c in line.chars() {
        match c {
            '{' => depth += 1,
            '}' if depth > 0 => depth -= 1,
            _ if depth == 0 => out.push(c),
            _ => {}
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn separates_implicits_from_mods() {
        let item = Item::parse(
            "Rarity: RARE\nSoul Edge\nCinquedea\nItem Level: 70\nEvasion: 12\nQuality: 20\nImplicits: 1\n{rune}18% increased Physical Damage\n+21 to Dexterity",
        );
        assert_eq!((item.rarity.as_str(), item.base.as_str()), ("Rare", "Cinquedea"));
        assert_eq!(item.implicits, ["18% increased Physical Damage"]);
        assert_eq!(item.mods, ["+21 to Dexterity"]);
        assert_eq!(item.defence["Evasion"], "12");
    }

    #[test]
    fn magic_item_uses_its_name_as_base() {
        assert_eq!(Item::parse("Rarity: MAGIC\nBright Thawing Charm\nImplicits: 0").base, "Bright Thawing Charm");
    }

    #[test]
    fn only_item_text_counts_as_copied() {
        assert!(Item::is_copied("Item Class: Boots\nRarity: Rare"));
        assert!(!Item::is_copied("a password"));
    }

    #[test]
    fn an_item_in_another_language_is_told_apart() {
        for text in [
            "Classe do Item: Botas\r\nRaridade: Raro\r\nTeste\r\n--------\r\nNível do Item: 80",
            "物品类别：鞋子\n稀有度：稀有\n--------\n80",
        ] {
            assert!(Item::is_translated(text) && !Item::is_copied(text));
        }
        for text in ["Item Class: Boots\nRarity: Rare\n--------", "https://example.com", "note: a\nb", "a\n--------\nb: c"] {
            assert!(!Item::is_translated(text));
        }
    }
}
