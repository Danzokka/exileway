use super::knowledge;
use exileway_pob::{Goal, LookupKind};
use exileway_trade::Currency;
use serde_json::{json, Value};

const SLOTS: [&str; 10] = ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt"];

pub(super) fn object(properties: Value, required: &[&str]) -> Value {
    json!({ "type": "object", "properties": properties, "required": required, "additionalProperties": false })
}

pub(super) fn tool(name: &str, description: &str, schema: Value) -> Value {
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
    let any_slot = json!({ "type": "string", "enum": SLOTS.iter().chain(&["Jewel"]).collect::<Vec<_>>(), "description": "Jewel means the free socket, or the one whose jewel gives the least" });
    let min_price = json!({ "type": "number", "description": "Lowest price, in `currency`" });
    let price = json!({ "type": "number", "description": "Highest price, in `currency`" });
    let currency = json!({ "type": "string", "enum": Currency::ALL });
    let stat = object(json!({ "text": { "type": "string" }, "min": { "type": "number" } }), &["text"]);
    let mut all = vec![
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
        super::fight::schema(),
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
                    "slot": any_slot, "goal": goal, "base": { "type": "string", "description": "Item base, when it is not the equipped one" },
                    "stats": { "type": "array", "items": stat, "description": "Mods that the piece must have, such as movement speed on boots" },
                    "min_price": min_price, "max_price": price, "currency": currency, "max_level": { "type": "integer" },
                }),
                &["slot"],
            ),
        ),
        tool(
            "best_piece",
            "Theorycraft of one slot: the best rare piece it could have for this character (the ceiling, first step) and cheaper versions of it, each one measured whole in Path of Building, with the DPS against today, the DPS lost to the ceiling and a trade search. The search of the ceiling has no price limit; the others use the price range. Use it for \"find me a piece for this slot\".",
            object(
                json!({
                    "slot": any_slot, "goal": { "type": "string", "enum": Goal::ALL, "description": "Default: damage" },
                    "base": { "type": "string", "description": "Item base, when it is not the equipped one" },
                    "min_price": min_price, "max_price": price, "currency": currency, "max_level": { "type": "integer" },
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
                    "min_price": min_price, "max_price": price, "currency": currency, "max_level": { "type": "integer" },
                }),
                &[],
            ),
        ),
        tool(
            "measure_set",
            "Measures several pieces worn together, which is not the sum of each one alone. With a budget, looks for the best combination that fits in it among the pieces with a price given by the player.",
            object(
                json!({
                    "items": {
                        "type": "array", "minItems": 1, "maxItems": 60,
                        "items": object(json!({ "text": { "type": "string" }, "price": { "type": "number", "description": "Same currency as the budget" } }), &["text"]),
                    },
                    "budget": { "type": "number" }, "goal": goal,
                }),
                &["items"],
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
            "How to craft an item: free prefixes and suffixes, what each mod it can still receive is worth on this character, the suggested route and up to two others (`cost` spends less, `risk` depends less on luck), each one with its steps, the good mods a step can remove (`loses`), where to stop and its price in divine orbs for one attempt. The chance of each mod is unknown: never state one.",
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
        tool(
            knowledge::STASH,
            "What the player has in the stash, as they counted it: total worth and the piles worth the most, at the prices of the exchange. Use it for \"what do I buy with what I have\" and always state `date`, the last count (UTC; null when unknown): older piles may have changed since. A null worth means no price: never estimate it. It does not cover equipment.",
            object(
                json!({
                    "text": { "type": "string", "description": "Part of the English name; the totals still cover everything" },
                    "limit": { "type": "integer", "minimum": 1, "maximum": knowledge::MOST },
                }),
                &[],
            ),
        ),
        tool(
            knowledge::BUILDS,
            "Builds of other people that the player keeps as reference, each with the date (UTC) it was saved. With an id, its stages; with an id and a stage, the skills, supports and wanted items of that stage.",
            object(
                json!({ "id": { "type": "string", "description": "`id` from the list" }, "stage": { "type": "string" } }),
                &[],
            ),
        ),
        tool(
            knowledge::HISTORY,
            "Versions of the active character over time, newest first: date of the save (UTC), level, DPS and defences. Only compare numbers of versions marked `comparable`; the others were measured by another engine. Use it for \"how much did I grow\".",
            object(json!({ "limit": { "type": "integer", "minimum": 1, "maximum": knowledge::MOST } }), &[]),
        ),
    ];
    all.extend(super::patch::schemas());
    all
}
