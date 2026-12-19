use crate::character::{group_text, Character, Gem};
use crate::collect::{num, need, Pool, Results, ATTRS};
use crate::trade;
use anyhow::Result;
use serde_json::{json, Map, Value};

const RESISTS: [(&str, &str, &str); 3] = [
    ("FireResist", "Fire", "fire"),
    ("ColdResist", "Cold", "cold"),
    ("LightningResist", "Lightning", "lightning"),
];
const CAP: f64 = 75.0;
/// Espaço, nome na frase, categoria do trade
const REPLACEABLE: [(&str, &str, &str); 8] = [
    ("Helmet", "elmo", "armour.helmet"),
    ("Body Armour", "corpo", "armour.chest"),
    ("Gloves", "luvas", "armour.gloves"),
    ("Boots", "botas", "armour.boots"),
    ("Amulet", "amuleto", "accessory.amulet"),
    ("Ring 1", "anel 1", "accessory.ring"),
    ("Ring 2", "anel 2", "accessory.ring"),
    ("Belt", "cinto", "accessory.belt"),
];
const TRIED: usize = 5;

pub struct Facts<'a> {
    pub ch: &'a Character,
    pub league: &'a str,
    /// Se a pessoa segue uma build do planner
    pub followed: bool,
    pub base: &'a Value,
    pub first: &'a Results,
    pub catalog: &'a Value,
    pub lookup: &'a Value,
    pub notes: &'a Value,
    pub gear: &'a [(&'a str, Value)],
    /// Suportes que funcionam na skill principal, do maior DPS para o menor
    pub supports: &'a [Value],
    pub without: &'a [Value],
    pub gem_levels: &'a [Value],
    pub stages: &'a [Value],
}

/// Número no formato pt-BR, sem casas.
pub fn br(n: f64) -> String {
    let digits = (n.abs().round() as u64).to_string();
    let mut out = String::new();
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i).is_multiple_of(3) {
            out.push('.');
        }
        out.push(c);
    }
    if n.round() < 0.0 { format!("−{out}") } else { out }
}

fn change(from: f64, to: f64) -> String {
    let pct = if from == 0.0 { 0.0 } else { (to / from - 1.0) * 100.0 };
    let sign = if pct < 0.0 { "" } else { "+" };
    format!("{} → {} ({sign}{}%)", br(from), br(to), br(pct))
}

fn resists(r: &Value) -> String {
    RESISTS.map(|(k, _, _)| br(num(r, k))).join(" / ")
}

/// "Close Combat II" e "Close Combat I" não entram juntos na mesma skill.
fn family(name: &str) -> &str {
    name.trim_end_matches([' ', 'I', 'V'])
}

fn swapped(gems: &[Gem], from: &str, to: &str) -> Vec<Gem> {
    gems.iter().map(|g| if g.name == from { Gem { name: to.into(), level: 1, quality: 0 } } else { g.clone() }).collect()
}

impl Facts<'_> {
    fn dps(&self) -> f64 {
        num(self.base, "CombinedDPS")
    }

    fn has_gem(&self, name: &str) -> bool {
        self.ch.groups.iter().any(|g| g.gems.iter().any(|x| x.name == name))
    }

    /// Melhores trocas do suporte `from`, já com as trocas anteriores feitas em `gems`.
    fn try_swaps(&self, pool: &mut Pool, gems: &[Gem], from: &str) -> Result<Vec<(String, Value)>> {
        let names: Vec<&str> = self
            .supports
            .iter()
            .filter_map(|s| {
                let name = s["name"].as_str()?;
                let taken = gems.iter().any(|g| g.name != from && family(&g.name) == family(name));
                (!taken && s["lineage"] != true && self.notes["caveats"].get(name).is_none()).then_some(name)
            })
            .take(TRIED)
            .collect();
        let jobs: Vec<Value> =
            names.iter().map(|to| json!({ "name": to, "skill": group_text(&swapped(gems, from, to)) })).collect();
        let mut results: Vec<(String, Value)> = pool.run(&jobs, &|_, _| {})?.into_iter().filter(|(_, r)| r["error"].is_null()).collect();
        results.sort_by(|a, b| num(&b.1, "CombinedDPS").total_cmp(&num(&a.1, "CombinedDPS")).then_with(|| a.0.cmp(&b.0)));
        Ok(results)
    }

    fn applies(&self, until: &Value) -> bool {
        let gem = until["gem"].as_str().is_some_and(|g| self.has_gem(g));
        let node = until["node"].as_u64().is_some_and(|n| self.ch.nodes.contains(&(n as u32)));
        let gear = until["gear"].as_str().is_some_and(|t| self.ch.gear.values().any(|i| i.contains(t)));
        !(gem || node || gear)
    }

    fn search(&self, slot: &str, category: &str, missing: &[(&str, f64)]) -> String {
        let pseudo = |id: String, min: f64| json!({ "id": format!("pseudo.pseudo_{id}"), "value": { "min": min } });
        let mut filters = vec![pseudo("total_life".into(), 60.0)];
        if slot == "Boots" {
            filters.push(pseudo("increased_movement_speed".into(), 20.0));
        }
        filters.extend(missing.iter().take(2).map(|(kind, _)| pseudo(format!("total_{kind}_resistance"), 25.0)));
        let mut req = Map::new();
        req.insert("lvl".into(), json!({ "max": self.ch.level }));
        for a in ATTRS {
            req.insert(a.to_lowercase(), json!({ "max": num(self.base, a) }));
        }
        trade::link(self.league, &json!({
            "stats": [{ "type": "and", "filters": filters }],
            "filters": { "req_filters": { "filters": req }, "type_filters": { "filters": { "category": { "option": category } } } },
        }))
    }

    /// As duas peças que menos seguram DPS e vida efetiva.
    fn weakest_gear(&self) -> Vec<(&str, &str, &str, &Value)> {
        let weight = |it: &Value| {
            -(num(&it["drop"], "CombinedDPS") / self.dps().max(1.0) + num(&it["drop"], "TotalEHP") / num(self.base, "TotalEHP").max(1.0))
        };
        let mut found: Vec<_> = REPLACEABLE
            .iter()
            .filter_map(|(slot, label, category)| Some((*slot, *label, *category, &self.gear.iter().find(|(s, _)| s == slot)?.1)))
            .collect();
        found.sort_by(|a, b| weight(a.3).total_cmp(&weight(b.3)));
        found.truncate(2);
        found
    }
}

/// Próximos passos, trocas de suporte e o efeito de tudo junto, medidos no PoB.
pub fn build(f: &Facts, pool: &mut Pool) -> Result<Value> {
    let main = &f.ch.main().gems;
    let skill = &main[0].name;
    let (mut actions, mut parts) = (Vec::new(), Vec::new());

    let quests: Map<String, Value> =
        f.catalog["quests"].as_array().into_iter().flatten().filter_map(|k| Some((k.as_str()?.to_string(), json!(true)))).collect();
    let after_quests = match quests.is_empty() {
        true => f.base.clone(),
        false => need(&pool.run(&[json!({ "name": "quests", "config": quests })], &|_, _| {})?, "quests")?.clone(),
    };
    if !quests.is_empty() {
        parts.push("as recompensas de quest marcadas");
        actions.push(json!({
            "title": "Marcar as recompensas de quest no PoB",
            "why": format!("{} recompensas estão desmarcadas no seu build. Confira no jogo se Spirit e resistências batem.", quests.len()),
            "cost": "grátis",
            "effects": [
                ["Spirit livre", format!("{} → {}", br(num(f.base, "SpiritUnreserved")), br(num(&after_quests, "SpiritUnreserved")))],
                ["Resistências", format!("{} → {}", resists(f.base), resists(&after_quests))],
                ["EHP", change(num(f.base, "TotalEHP"), num(&after_quests, "TotalEHP"))],
            ],
            "go": null,
        }));
    }

    let mut manual = Vec::new();
    for note in f.notes["actions"].as_array().into_iter().flatten().filter(|n| n["skill"] == main[0].name.as_str() && f.applies(&n["until"])) {
        let mut action = note.clone();
        action.as_object_mut().map(|a| ["until", "skill"].map(|k| a.shift_remove(k)));
        if let Some(node) = note["until"]["node"].as_u64() {
            let r = pool.run(&[json!({ "name": "node", "nodes": [node] })], &|_, _| {})?;
            let gain = num(need(&r, "node")?, "CombinedDPS");
            if gain <= f.dps() {
                continue;
            }
            action["effects"] = json!([["DPS", change(f.dps(), gain)]]);
        }
        manual.push(action);
    }

    let mut missing: Vec<(&str, f64)> =
        RESISTS.iter().map(|(k, _, kind)| (*kind, CAP - num(&after_quests, k))).filter(|(_, gap)| *gap > 0.0).collect();
    missing.sort_by(|a, b| b.1.total_cmp(&a.1));
    let cap_mods: Vec<String> = RESISTS
        .iter()
        .map(|(k, name, _)| (name, CAP - num(&after_quests, k)))
        .filter(|(_, gap)| *gap > 0.0)
        .map(|(name, gap)| format!("+{gap}% to {name} Resistance"))
        .collect();
    let gear_action = if missing.is_empty() {
        None
    } else {
        parts.push("as resistências em 75%");
        let r = pool.run(&[json!({ "name": "capped", "config": quests, "mods": cap_mods.join("\n") })], &|_, _| {})?;
        let capped = need(&r, "capped")?.clone();
        let weak = f.weakest_gear();
        let labels: Vec<&str> = weak.iter().map(|w| w.1).collect();
        let names: Vec<&str> = weak.iter().filter_map(|w| w.3["name"].as_str()).collect();
        let links: Vec<Value> = weak.iter().map(|(slot, label, category, _)| json!([label, f.search(slot, category, &missing)])).collect();
        Some(json!({
            "title": format!("Fechar as resistências com {}", labels.join(" e ")),
            "why": format!("{} são as peças que menos seguram DPS e vida efetiva hoje.", names.join(" e ")),
            "cost": "trade",
            "effects": [
                ["Resistências", format!("{} → {}", resists(&after_quests), resists(&capped))],
                ["EHP", change(num(&after_quests, "TotalEHP"), num(&capped, "TotalEHP"))],
            ],
            "links": links,
        }))
    };

    let utility = |name: &str| f.notes["utility"].as_array().is_some_and(|u| u.iter().any(|x| x == name));
    let mut weak: Vec<(&str, f64)> = f
        .without
        .iter()
        .filter_map(|w| Some((w["name"].as_str()?, num(w, "dps"))))
        .filter(|(name, _)| !utility(name))
        .collect();
    weak.sort_by(|a, b| b.1.total_cmp(&a.1));
    let (mut swaps, mut swap_actions, mut gems) = (Vec::new(), Vec::new(), main.clone());
    let mut before = f.dps();
    for (round, (from, _)) in weak.iter().take(2).enumerate() {
        let tried = f.try_swaps(pool, &gems, from)?;
        let Some((to, best)) = tried.first() else { break };
        let after = num(best, "CombinedDPS");
        if after < before * 1.01 {
            break;
        }
        let with = swap_actions.last().and_then(|a: &Value| a["to"].as_str()).map(|t| format!("com o {t}"));
        let mut entry = json!({ "from": from, "to": to, "dps": after });
        if let Some(with) = &with {
            entry["note"] = json!(with);
        }
        swaps.push(entry);
        if let (0, Some((second, r))) = (round, tried.get(1)) {
            if num(r, "CombinedDPS") > before {
                swaps.push(json!({ "from": from, "to": second, "dps": r["CombinedDPS"] }));
            }
        }
        let mut why = f.notes["swap"][*from].as_str().map_or_else(
            || format!("Tirar o {from} não muda o DPS no PoB; o {to} é o melhor dos {TRIED} que testei no lugar."),
            str::to_string,
        );
        for (a, label) in ATTRS.iter().zip(["força", "destreza", "inteligência"]) {
            let (has, asks) = (num(best, a), num(best, &format!("Req{a}")));
            if asks > has {
                why += &format!(" Falta {} de {label}.", br(asks - has));
            }
        }
        swap_actions.push(json!({
            "title": format!("Trocar {from} por {to}"), "why": why, "cost": "1 gema", "to": to,
            "effects": [["DPS", change(before, after)]], "go": "#gemas",
        }));
        gems = swapped(&gems, from, to);
        before = after;
    }

    let reachable = f.lookup["gems"][skill.as_str()].as_array().into_iter().flatten().rev().find(|r| {
        num(r, "level") <= 20.0 && num(r, "char") <= f.ch.level.into() && ATTRS.iter().all(|a| num(r, a) <= num(f.base, a))
    });
    let level_action = reachable.filter(|r| num(r, "level") > main[0].level.into()).and_then(|r| {
        let dps = f.gem_levels.iter().find(|g| g["level"] == r["level"]).map(|g| num(g, "dps"))?;
        Some(json!({
            "title": format!("Subir o {skill} do {} ao {}", main[0].level, r["level"]),
            "why": format!("O {} já cabe no seu nível {} e nos seus atributos.", r["level"], f.ch.level),
            "cost": "1 gema", "effects": [["DPS", change(f.dps(), dps)]], "go": "#progressao",
        }))
    });

    let spare = num(&after_quests, "SpiritUnreserved");
    let planned = |name: &str| {
        let recent = f.stages.iter().rev().take(2);
        recent.flat_map(|s| s["skills"].as_array().into_iter().flatten()).any(|s| s["name"] == name)
    };
    let mut extra: Vec<(usize, &str, f64)> = Vec::new();
    for (i, g) in f.ch.groups.iter().enumerate() {
        let (Some(gem), Some(r)) = (g.gems.first(), f.first.get(&format!("off|{}", i + 1))) else { continue };
        let freed = num(r, "SpiritUnreserved") - num(f.base, "SpiritUnreserved");
        if f.followed && r["error"].is_null() && freed > 0.0 && !planned(&gem.name) {
            extra.push((i + 1, &gem.name, freed));
        }
    }
    extra.sort_by(|a, b| b.2.total_cmp(&a.2));
    let (mut off, mut off_actions, mut free) = (Vec::new(), Vec::new(), spare);
    for (i, name, freed) in extra {
        if free >= 0.0 {
            break;
        }
        let keep = &f.notes["keep"][name];
        let waits = keep["until_gem"].as_str().filter(|g| !f.has_gem(g));
        off_actions.push(json!({
            "title": waits.map_or_else(|| format!("Desligar o {name}"), |g| format!("Desligar o {name}, só depois do {g}")),
            "why": waits.and(keep["why"].as_str()).map_or_else(|| format!("Não está na build que você segue e reserva {} de Spirit.", br(freed)), str::to_string),
            "cost": "grátis",
            "effects": [["Spirit livre", format!("{} → {}", br(free), br(free + freed))]],
            "go": "#gemas",
        }));
        free += freed;
        off.push(i);
    }
    if !off.is_empty() {
        parts.push("as skills fora da build desligadas");
    }

    let mut job = json!({ "name": "all", "config": quests, "mods": cap_mods.join("\n"), "disable": off });
    if let Some(first) = swaps.first() {
        parts.insert(0, "a primeira troca de suporte");
        let (from, to) = (first["from"].as_str().unwrap_or_default(), first["to"].as_str().unwrap_or_default());
        job["skill"] = json!(group_text(&swapped(main, from, to)));
    }
    let r = pool.run(&[job], &|_, _| {})?;
    let all = need(&r, "all")?;
    let pair = |k: &str| json!([num(f.base, k).round(), num(all, k).round()]);

    let early = manual.len().min(1);
    actions.extend(manual.drain(..early));
    actions.extend(gear_action);
    let mut swap_actions = swap_actions.into_iter().map(|mut a| {
        a.as_object_mut().map(|o| o.shift_remove("to"));
        a
    });
    actions.extend(swap_actions.next());
    actions.extend(level_action);
    actions.extend(manual);
    actions.extend(swap_actions);
    actions.extend(off_actions);
    Ok(json!({
        "actions": actions,
        "swaps": swaps,
        "combined": {
            "DPS": pair("CombinedDPS"), "Life": pair("Life"), "TotalEHP": pair("TotalEHP"), "SpiritUnreserved": pair("SpiritUnreserved"),
            "Resists": [resists(f.base), resists(all)], "parts": parts,
        },
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_follow_the_screen_format() {
        assert_eq!(br(1510.8), "1.511");
        assert_eq!(br(-107.0), "−107");
        assert_eq!(br(1234567.0), "1.234.567");
        assert_eq!(change(1511.0, 1862.0), "1.511 → 1.862 (+23%)");
    }

    #[test]
    fn tiers_share_a_family() {
        assert_eq!(family("Close Combat II"), family("Close Combat I"));
        assert_ne!(family("Chain III"), family("Retreat III"));
    }
}
