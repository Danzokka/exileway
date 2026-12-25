use exileway_pob::{Goal, LookupKind};
use exileway_trade::Currency;
use serde_json::{json, Value};

const SLOTS: [&str; 10] = ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt"];

fn object(properties: Value, required: &[&str]) -> Value {
    json!({ "type": "object", "properties": properties, "required": required, "additionalProperties": false })
}

fn tool(name: &str, description: &str, schema: Value) -> Value {
    json!({ "name": name, "description": description, "inputSchema": schema, "annotations": { "readOnlyHint": true } })
}

fn simulate(slot: &Value) -> Value {
    let item = object(
        json!({ "slot": slot, "text": { "type": "string", "description": "Item text in English, as the game copies it" } }),
        &["slot", "text"],
    );
    object(
        json!({
            "mods": { "type": "array", "items": { "type": "string" }, "description": "Mod lines in English added to the character, e.g. 10% increased Attack Speed" },
            "items": { "type": "array", "items": item },
            "gem_level": { "type": "integer", "description": "Level of the main skill gem" },
            "level": { "type": "integer", "description": "Character level" },
            "swap_support": object(json!({ "from": { "type": "string" }, "to": { "type": "string" } }), &["from", "to"]),
            "low_life": { "type": "boolean", "description": "Treat the character as being on Low Life" },
        }),
        &[],
    )
}

fn suggestion(mut change: Value) -> Value {
    change["properties"]["title"] =
        json!({ "type": "string", "description": "What to do, in the language of the player, up to 60 characters" });
    change["required"] = json!(["title"]);
    change
}

/// Name, description and JSON Schema of each tool, as MCP lists them.
pub fn schemas() -> Vec<Value> {
    let goal =
        json!({ "type": "string", "enum": Goal::ALL, "description": "What matters most: DPS, effective life or both equally (default)" });
    let slot = json!({ "type": "string", "enum": SLOTS });
    let price = json!({ "type": "number", "description": "Highest price, in `currency`" });
    let currency = json!({ "type": "string", "enum": Currency::ALL });
    let stat = object(json!({ "text": { "type": "string" }, "min": { "type": "number" } }), &["text"]);
    vec![
        tool(
            "character",
            "The active character: class, level, league, Path of Building stats, equipment with its mods and gem groups. Call it before giving advice.",
            object(json!({}), &[]),
        ),
        tool(
            "simulate",
            "Recalculates the character in Path of Building with changes and returns before and after. It is the only valid source of DPS and defence numbers.",
            simulate(&slot),
        ),
        tool(
            "fight_damage",
            "Damage of the main skill in a real fight. Path of Building shows one snapshot, against a pinnacle boss at 2 metres and with the conditions of the fight turned off. This one measures the start (opening) and the end with the enemy on Low Life (finish), the average over the whole life bar and how long the mana lasts, with the conditions the player keeps up. Call it with measure to list the conditions (options) and the gain of each one in percent; `used` marks the ones that the build depends on. Ask the player which ones they keep up instead of assuming.",
            object(
                json!({
                    "enemy": { "type": "string", "enum": super::Enemy::ALL, "description": "Default: pinnacle" },
                    "distance": { "type": "integer", "minimum": 0, "maximum": 150, "description": "Distance to the enemy, 10 units per metre" },
                    "active": { "type": "object", "description": "Conditions that stay up, by id: true or an amount", "additionalProperties": { "type": ["boolean", "number"] } },
                    "measure": { "type": "boolean" },
                }),
                &[],
            ),
        ),
        tool(
            "suggest_change",
            "Shows the player a card with a change you recommend, already measured, that they accept or dismiss. Takes the arguments of simulate plus a title. Nothing changes until the player accepts it.",
            suggestion(simulate(&slot)),
        ),
        tool(
            "find_upgrades",
            "Measures how much each possible mod of a slot is worth for this character and returns the best mods and a weighted trade search link, which the player opens in the browser. Use it for \"what do I buy to improve X\".",
            object(
                json!({
                    "slot": slot, "goal": goal, "base": { "type": "string", "description": "Item base, when it is not the equipped one" },
                    "max_price": price, "currency": currency, "max_level": { "type": "integer" },
                }),
                &["slot"],
            ),
        ),
        tool(
            "trade_link",
            "Builds a trade link with exact filters: unique name, base, category and mods in free text with a minimum. It does not look up prices or listings: the player opens it.",
            object(
                json!({
                    "name": { "type": "string", "description": "Name of the unique" }, "base": { "type": "string" },
                    "category": { "type": "string", "description": "Trade category, e.g. armour.boots, accessory.ring, weapon.dagger, jewel" },
                    "stats": { "type": "array", "items": stat },
                    "max_price": price, "currency": currency, "max_level": { "type": "integer" },
                }),
                &[],
            ),
        ),
        tool(
            "rate_items",
            "Rates pasted items (text copied from the game or from the trade site), each in its best slot, from best to worst.",
            object(
                json!({
                    "items": { "type": "array", "items": { "type": "string" }, "minItems": 1, "maxItems": 60 }, "goal": goal, "slot": slot,
                }),
                &["items"],
            ),
        ),
        tool(
            "craft_route",
            "How to craft an item: free prefixes and suffixes, what each mod it can still receive is worth on this character, the next steps and the price of the currency. The chance of each mod is unknown: never state one.",
            json!({
                "type": "object", "required": ["text"],
                "properties": { "text": { "type": "string", "description": "Text of the item copied from the game" } },
            }),
        ),
        tool(
            "market_prices",
            "Prices of the currency exchange of the league, from poe.ninja: currency, uncut gems by level, runes, essences, omens, fragments and the like. Each item has its price in divine orbs, the volume of the day and the change of the last seven days in percent; `exalted` and `chaos` say how many of each one divine orb buys. It does not cover equipment.",
            object(
                json!({
                    "text": { "type": "string", "description": "Part of the English name" },
                    "kind": { "type": "string", "enum": crate::prices::KINDS }, "limit": { "type": "integer", "minimum": 1, "maximum": 100 },
                }),
                &[],
            ),
        ),
        tool(
            "lookup",
            "Searches the Path of Building database by name or words of the effect: skills, supports, uniques and notables of the tree. In English.",
            object(
                json!({
                    "text": { "type": "string" }, "kind": { "type": "string", "enum": LookupKind::ALL },
                    "limit": { "type": "integer", "minimum": 1, "maximum": super::LOOKUP_MAX },
                }),
                &["text"],
            ),
        ),
        tool("next_steps", "The next steps that the app already measured for the character, with the gain of each one.", object(json!({}), &[])),
        tool(
            "followed_build",
            "The build that the player follows (files of the game planner): stages, skills, supports and wanted items.",
            object(json!({ "stage": { "type": "string", "description": "Stage name; without it, the list of stages" } }), &[]),
        ),
    ]
}
