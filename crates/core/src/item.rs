use serde_json::{json, Map, Value};

const META: &[&str] = &["Item Level", "LevelReq", "Quality", "Implicits", "Evasion", "Energy Shield", "Armour", "Sockets", "Rune"];
const SKIP: &[&str] = &["Unique ID", "Radius", "Limited", "Has Alt"];

/// Texto de item do PoB no formato que as telas leem.
pub fn parse(text: &str) -> Value {
    let lines: Vec<&str> = text.lines().map(str::trim).filter(|l| !l.is_empty()).collect();
    let rarity = capitalize(lines.first().and_then(|l| l.split_once(':')).map_or("", |(_, r)| r.trim()));
    let name = lines.get(1).copied().unwrap_or_default();
    let base = if matches!(rarity.as_str(), "Rare" | "Unique") { lines.get(2).copied().unwrap_or(name) } else { name };
    let (mut meta, mut mods, mut implicits) = (Map::new(), Vec::new(), 0);
    for line in lines.iter().skip(2) {
        let field = line.split_once(':').filter(|(key, _)| META.contains(key));
        if let Some((key, value)) = field {
            let value = value.trim();
            if key == "Implicits" {
                implicits = value.parse().unwrap_or(0);
            }
            meta.insert(key.into(), json!(value));
        } else if *line != base && !SKIP.iter().any(|s| line.starts_with(s)) {
            mods.push(without_tags(line));
        }
    }
    let rest = mods.split_off(implicits.min(mods.len()));
    let defence: Map<String, Value> =
        ["Evasion", "Energy Shield", "Armour"].iter().filter_map(|k| Some((k.to_string(), meta.get(*k)?.clone()))).collect();
    json!({
        "rarity": rarity, "name": name, "base": base,
        "ilvl": meta.get("Item Level"), "req": meta.get("LevelReq"), "quality": meta.get("Quality"),
        "implicits": mods, "mods": rest, "defence": defence,
    })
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
        let item = parse("Rarity: RARE\nSoul Edge\nCinquedea\nItem Level: 70\nQuality: 20\nImplicits: 1\n{rune}18% increased Physical Damage\n+21 to Dexterity");
        assert_eq!(item["rarity"], "Rare");
        assert_eq!(item["base"], "Cinquedea");
        assert_eq!(item["implicits"], json!(["18% increased Physical Damage"]));
        assert_eq!(item["mods"], json!(["+21 to Dexterity"]));
    }

    #[test]
    fn magic_item_uses_its_name_as_base() {
        assert_eq!(parse("Rarity: MAGIC\nBright Thawing Charm\nImplicits: 0")["base"], "Bright Thawing Charm");
    }
}
