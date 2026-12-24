use crate::collect::GearPiece;
use crate::planner::Stage;
use exileway_pob::{paste_format, Character, Gem};
use serde_json::{json, Map, Value};

pub(crate) const MODS: [&str; 9] = [
    "10% increased Attack Speed",
    "30% increased Physical Damage",
    "20% increased Projectile Damage",
    "Adds 10 to 20 Physical Damage to Attacks",
    "+1 to Level of all Projectile Skills",
    "+1 to Level of all Melee Skills",
    "30% increased Critical Hit Chance",
    "20% increased Critical Damage Bonus",
    "Gain 10% of Damage as Extra Lightning Damage",
];
/// Where the gem level and character level charts start, unless the player is below it.
const LOWEST_GEM_LEVEL: u32 = 12;
const LOWEST_LEVEL: u32 = 60;

pub(crate) fn gem_levels(main: &[Gem]) -> impl Iterator<Item = u32> {
    main[0].level.clamp(1, LOWEST_GEM_LEVEL)..=21
}

pub(crate) fn levels(character: &Character) -> impl Iterator<Item = u32> {
    ((character.level / 10 * 10).clamp(1, LOWEST_LEVEL)..=100).filter(|l| l % 5 == 0)
}

/// Every scenario that does not depend on the result of another one.
pub(crate) fn first_jobs(character: &Character, main: &[Gem], stages: &[Stage], gear: &[GearPiece], candidates: &[&str]) -> Vec<Value> {
    let mut jobs = vec![json!({ "name": "base" })];
    let nothing: Map<String, Value> = gear.iter().map(|piece| (piece.slot.clone(), json!(""))).collect();
    jobs.push(json!({ "name": "naked", "items": nothing }));
    jobs.extend(gear.iter().map(|piece| json!({ "name": format!("slot|{}", piece.slot), "items": { piece.slot.as_str(): "" } })));
    for stage in stages {
        let mut job = json!({ "name": format!("stage|{}", stage.name) });
        if !stage.plan.is_null() {
            job["passives"] = json!(stage.passives());
        }
        jobs.push(job);
    }
    for (i, group) in character.groups.iter().enumerate().filter(|(_, g)| !g.gems.is_empty()) {
        jobs.push(json!({ "name": format!("group|{}", i + 1), "group": i + 1 }));
        if !std::ptr::eq(group.gems.as_slice(), main) {
            jobs.push(json!({ "name": format!("off|{}", i + 1), "disable": [i + 1] }));
        }
    }
    jobs.extend(MODS.iter().map(|m| json!({ "name": format!("mod|{m}"), "mods": m })));
    jobs.extend(levels(character).map(|l| json!({ "name": format!("lvl|{l}"), "level": l })));
    for level in gem_levels(main) {
        let mut gems = main.to_vec();
        gems[0].level = level;
        jobs.push(json!({ "name": format!("gem|{level}"), "skill": paste_format(&gems) }));
    }
    for (i, gem) in main.iter().enumerate().skip(1) {
        let mut gems = main.to_vec();
        gems.remove(i);
        jobs.push(json!({ "name": format!("without|{}", gem.name), "skill": paste_format(&gems) }));
    }
    for name in candidates {
        let mut gems = main.to_vec();
        gems.push(Gem { name: name.to_string(), level: 1, quality: 0 });
        jobs.push(json!({ "name": format!("sup|{name}"), "skill": paste_format(&gems) }));
    }
    jobs
}
