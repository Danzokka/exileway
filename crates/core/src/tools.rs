//! Ferramentas do laboratório para o assistente, o MCP e o CLI. Todas só leem: nada muda o build.

use crate::engine::single;
use crate::trade::{self, Filter};
use crate::{item, paths, planner, Character, Engine, Scenario};
use anyhow::{bail, Context, Result};
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};

const COMPARED: [&str; 16] = [
    "CombinedDPS", "AverageDamage", "Speed", "CritChance", "Life", "EnergyShield", "Mana", "TotalEHP", "FireResist", "ColdResist",
    "LightningResist", "ChaosResist", "SpiritUnreserved", "Str", "Dex", "Int",
];
const REQUIRED: [&str; 3] = ["ReqStr", "ReqDex", "ReqInt"];

pub struct Tools {
    root: PathBuf,
    engine: Option<Engine>,
    stats: Vec<(String, String)>,
}

fn text(v: &Value, key: &str) -> Option<String> {
    v[key].as_str().map(str::trim).filter(|t| !t.is_empty()).map(str::to_string)
}

fn pick(v: &Value, keys: &[&str]) -> Value {
    Value::Object(keys.iter().filter(|k| !v[**k].is_null()).map(|k| (k.to_string(), v[*k].clone())).collect())
}

fn filter_of(args: &Value) -> Filter {
    let stats = args["stats"].as_array().into_iter().flatten();
    Filter {
        category: text(args, "category"),
        name: text(args, "name"),
        base: text(args, "base"),
        stats: stats.filter_map(|s| Some((text(s, "text")?, s["min"].as_f64()))).collect(),
        max_price: args["max_price"].as_f64().map(|max| (max, text(args, "currency").unwrap_or_else(|| "exalted".into()))),
        max_level: args["max_level"].as_u64().map(|l| l as u32),
    }
}

/// Nome, descrição e JSON Schema de cada ferramenta.
pub fn schemas() -> Vec<Value> {
    let object = |props: Value, required: &[&str]| json!({ "type": "object", "properties": props, "required": required, "additionalProperties": false });
    let goal = json!({ "type": "string", "enum": ["damage", "defence", "balanced"], "description": "O que pesa mais: DPS, vida efetiva ou os dois por igual (padrão)" });
    let slot = json!({ "type": "string", "enum": ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt"] });
    let price = json!({ "type": "number", "description": "Preço máximo na moeda de `currency`" });
    let currency = json!({ "type": "string", "enum": ["exalted", "chaos", "divine", "annul", "regal"] });
    let tool = |name: &str, description: &str, schema: Value| json!({ "name": name, "description": description, "inputSchema": schema, "annotations": { "readOnlyHint": true } });
    vec![
        tool("character", "O personagem ativo: classe, nível, liga, stats do Path of Building, equipamento com os mods e grupos de gemas. Chame antes de aconselhar.", object(json!({}), &[])),
        tool("simulate", "Recalcula o personagem no Path of Building com mudanças e devolve antes e depois. É a única fonte válida de números de DPS e defesa.", object(json!({
            "mods": { "type": "array", "items": { "type": "string" }, "description": "Linhas de mod em inglês somadas ao personagem, ex.: 10% increased Attack Speed" },
            "items": { "type": "array", "items": object(json!({ "slot": slot, "text": { "type": "string", "description": "Texto do item em inglês, como o Ctrl+C do jogo" } }), &["slot", "text"]) },
            "gem_level": { "type": "integer", "description": "Nível da gema da skill principal" },
            "level": { "type": "integer", "description": "Nível do personagem" },
            "swap_support": object(json!({ "from": { "type": "string" }, "to": { "type": "string" } }), &["from", "to"]),
            "low_life": { "type": "boolean", "description": "Considera o personagem em Low Life" },
        }), &[])),
        tool("find_upgrades", "Mede quanto cada mod possível num espaço vale para este personagem e devolve os melhores mods e um link do trade com busca por peso, que a pessoa abre no navegador. Use para \"o que compro para melhorar X\".", object(json!({
            "slot": slot, "goal": goal, "base": { "type": "string", "description": "Base do item, se não for a equipada" },
            "max_price": price, "currency": currency, "max_level": { "type": "integer" },
        }), &["slot"])),
        tool("trade_link", "Monta um link do trade com filtros exatos: nome de único, base, categoria e mods em texto livre com mínimo. Não consulta preço nem anúncio: quem abre é a pessoa.", object(json!({
            "name": { "type": "string", "description": "Nome do único" }, "base": { "type": "string" },
            "category": { "type": "string", "description": "Categoria do trade, ex.: armour.boots, accessory.ring, weapon.dagger, jewel" },
            "stats": { "type": "array", "items": object(json!({ "text": { "type": "string" }, "min": { "type": "number" } }), &["text"]) },
            "max_price": price, "currency": currency, "max_level": { "type": "integer" },
        }), &[])),
        tool("rate_items", "Avalia itens colados (texto do Ctrl+C do jogo ou do botão de copiar do trade), cada um no melhor espaço, e ordena do melhor para o pior.", object(json!({
            "items": { "type": "array", "items": { "type": "string" }, "minItems": 1, "maxItems": 60 }, "goal": goal, "slot": slot,
        }), &["items"])),
        tool("lookup", "Procura no banco do Path of Building por nome ou palavras do efeito: skills, suportes, únicos e notáveis da árvore. Em inglês.", object(json!({
            "text": { "type": "string" }, "kind": { "type": "string", "enum": ["skill", "support", "unique", "passive"] }, "limit": { "type": "integer", "minimum": 1, "maximum": 30 },
        }), &["text"])),
        tool("next_steps", "Os próximos passos que o app já mediu para o personagem, com o ganho de cada um.", object(json!({}), &[])),
        tool("followed_build", "A build que a pessoa segue (arquivos do planner do jogo): etapas, skills, suportes e itens pedidos.", object(json!({ "stage": { "type": "string", "description": "Nome da etapa; sem ele, vem a lista" } }), &[])),
    ]
}

impl Tools {
    pub fn new(root: &Path) -> Self {
        Tools { root: root.into(), engine: None, stats: Vec::new() }
    }

    fn ask(&mut self, build: &Path, request: Value) -> Result<Vec<Value>> {
        let mut engine = match self.engine.take() {
            Some(engine) => engine,
            None => Engine::start(&self.root)?,
        };
        let answer = engine.ask(build, request)?;
        self.engine = Some(engine);
        Ok(answer)
    }

    fn one(&mut self, build: &Path, request: Value) -> Result<Value> {
        single(self.ask(build, request)?)
    }

    fn known_stats(&mut self, build: &Path) -> Result<&[(String, String)]> {
        if self.stats.is_empty() {
            let answer = self.one(build, json!({ "trade_stats": true }))?;
            let pairs = answer["stats"].as_array().into_iter().flatten();
            self.stats = pairs.filter_map(|p| Some((p[0].as_str()?.to_string(), p[1].as_str()?.to_string()))).collect();
        }
        Ok(&self.stats)
    }

    pub fn call(&mut self, name: &str, args: &Value) -> Result<Value> {
        if name == "followed_build" {
            return self.followed_build(args);
        }
        let build = paths::active_build(&self.root)?;
        match name {
            "character" => self.character(&build),
            "simulate" => self.simulate(&build, args),
            "find_upgrades" => self.find_upgrades(&build, args),
            "trade_link" => self.trade_link(&build, args),
            "rate_items" => self.rate_items(&build, args),
            "lookup" => {
                let ask = json!({ "text": text(args, "text").context("diga o que procurar")?, "kind": args["kind"], "limit": args["limit"].as_u64().unwrap_or(8).min(30) });
                Ok(pick(&self.one(&build, json!({ "search": ask }))?, &["total", "found"]))
            }
            "next_steps" => self.next_steps(),
            _ => bail!("ferramenta desconhecida: {name}"),
        }
    }

    fn character(&mut self, build: &Path) -> Result<Value> {
        let ch = Character::load(build)?;
        let base = self.one(build, json!({ "jobs": [{ "name": "base" }] }))?;
        let gear: Map<String, Value> =
            ch.gear.iter().map(|(slot, t)| (slot.clone(), pick(&item::parse(t), &["rarity", "name", "base", "implicits", "mods"]))).collect();
        let mut stats = base.clone();
        stats.as_object_mut().map(|s| ["name", "supports", "skill"].map(|k| s.shift_remove(k)));
        Ok(json!({
            "class": ch.class, "ascendancy": ch.ascendancy, "level": ch.level, "league": ch.league,
            "main_skill": ch.groups.get(ch.main_group.saturating_sub(1)), "stats": stats, "gear": gear, "skills": ch.groups,
        }))
    }

    fn simulate(&mut self, build: &Path, args: &Value) -> Result<Value> {
        let ch = Character::load(build)?;
        let list = |key: &str| args[key].as_array().into_iter().flatten();
        let swap = &args["swap_support"];
        let scenario = Scenario {
            mods: list("mods").filter_map(|m| m.as_str().map(str::to_string)).collect(),
            items: list("items").filter_map(|i| Some((text(i, "slot")?, text(i, "text")?))).collect(),
            gem_level: args["gem_level"].as_u64().map(|l| l as u32),
            level: args["level"].as_u64().map(|l| l as u32),
            swap: text(swap, "from").zip(text(swap, "to")),
        };
        if let Some((from, _)) = scenario.swap.as_ref().filter(|(from, _)| !ch.main().gems.iter().any(|g| g.name == *from)) {
            bail!("{from} não está na skill principal");
        }
        let mut job = scenario.job("scenario", &ch);
        if args["low_life"] == true {
            job["config"] = json!({ "conditionLowLife": true });
        }
        let results = self.ask(build, json!({ "jobs": [{ "name": "base" }, job] }))?;
        let (before, after) = (results.first().context("sem resultado")?, results.get(1).context("sem resultado")?);
        if let Some(error) = after["error"].as_str() {
            bail!("o PoB recusou o cenário: {error}");
        }
        let changes: Map<String, Value> = COMPARED
            .iter()
            .filter_map(|k| {
                let (a, b) = (before[*k].as_f64()?, after[*k].as_f64()?);
                let pct = (a != 0.0).then(|| ((b / a - 1.0) * 1000.0).round() / 10.0);
                ((a - b).abs() > 1e-6).then(|| (k.to_string(), json!({ "before": a, "after": b, "percent": pct })))
            })
            .collect();
        Ok(json!({ "changes": changes, "attributes": pick(after, &["Str", "Dex", "Int"]), "required": pick(after, &REQUIRED), "supports": after["supports"] }))
    }

    fn find_upgrades(&mut self, build: &Path, args: &Value) -> Result<Value> {
        let league = Character::load(build)?.league;
        let weighed = self.one(build, json!({ "weigh": { "slot": args["slot"], "goal": args["goal"], "base": args["base"] } }))?;
        let mods: Vec<Value> = weighed["mods"]
            .as_array()
            .into_iter()
            .flatten()
            .take(12)
            .map(|m| json!({ "text": m["text"], "typical_value": m["value"], "gain_percent": (m["gain"].as_f64().unwrap_or(0.0) * 10.0).round() / 10.0 }))
            .collect();
        if mods.is_empty() {
            bail!("nenhum mod desse espaço melhora o objetivo pedido");
        }
        let query = trade::weighted(&weighed, &filter_of(args));
        Ok(json!({
            "category": weighed["category"], "base": weighed["base"], "best_mods": mods,
            "link": trade::link(league.as_deref().unwrap_or(trade::LEAGUE), &query),
            "how_to": "Abra o link e clique em Sum para ordenar pelo que mais rende. Copie os candidatos no botão de copiar do trade e cole aqui, ou em Comparar, para medir no PoB.",
        }))
    }

    fn trade_link(&mut self, build: &Path, args: &Value) -> Result<Value> {
        let league = Character::load(build)?.league;
        let (query, used) = filter_of(args).query(self.known_stats(build)?).map_err(anyhow::Error::msg)?;
        if query.as_object().is_some_and(Map::is_empty) {
            bail!("diga ao menos um filtro");
        }
        Ok(json!({ "link": trade::link(league.as_deref().unwrap_or(trade::LEAGUE), &query), "filters": used }))
    }

    fn rate_items(&mut self, build: &Path, args: &Value) -> Result<Value> {
        let rated = self.one(build, json!({ "rate": { "items": args["items"], "goal": args["goal"], "slot": args["slot"] } }))?;
        let mut items: Vec<Value> = rated["items"].as_array().cloned().unwrap_or_default();
        for (i, item) in items.iter_mut().enumerate() {
            item["index"] = json!(i);
        }
        let score = |v: &Value| v["score"].as_f64().unwrap_or(f64::NEG_INFINITY);
        items.sort_by(|a, b| score(b).total_cmp(&score(a)));
        Ok(json!({ "items": items }))
    }

    fn next_steps(&self) -> Result<Value> {
        let data = fs::read(self.root.join("design/data.json")).context("ainda não há coleta: clique em Recalcular no app ou rode poe2lab collect")?;
        Ok(pick(&serde_json::from_slice(&data)?, &["actions", "combined", "swaps", "caveats"]))
    }

    fn followed_build(&self, args: &Value) -> Result<Value> {
        let chosen = crate::settings::Settings::load(&self.root).plan;
        let ascendancy = paths::active_build(&self.root).and_then(|b| Character::load(&b)).map(|c| c.ascendancy).unwrap_or_default();
        let key = planner::ascendancy_key(&self.root, &ascendancy).unwrap_or_default();
        let Some(plan) = planner::followed(planner::plans(), chosen.as_deref(), &key) else {
            bail!("nenhuma build no planner do jogo: baixe o arquivo .build no Mobalytics e importe no jogo");
        };
        let stages: Vec<&str> = plan.stages.iter().map(|s| s.name.as_str()).collect();
        let Some(wanted) = text(args, "stage") else {
            return Ok(json!({ "title": plan.title, "author": plan.author, "link": plan.link, "stages": stages }));
        };
        let stage = plan.stages.iter().find(|s| s.name.eq_ignore_ascii_case(&wanted)).with_context(|| format!("etapas: {}", stages.join(", ")))?;
        Ok(json!({ "stage": stage.name, "skills": stage.plan["skills"], "items": stage.plan["inventory_slots"], "passive_points": stage.passives().len() }))
    }
}
