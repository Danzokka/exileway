use anyhow::{bail, Context, Result};
use clap::{Parser, Subcommand};
use poe2lab_core::character::group_text;
use poe2lab_core::agent::{self, Agent, Event, Question, Running};
use poe2lab_core::tools::Tools;
use poe2lab_core::{collect, mcp, paths, planner, trade, Character, Engine, Scenario, Settings};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::{fs, io};

#[derive(Parser)]
#[command(name = "poe2lab", version, about = "Laboratório de builds de Path of Exile 2 sobre o motor do Path of Building")]
struct Cli {
    /// Nome do build salvo no PoB; sem ele, o escolhido em `use` ou o mais recente
    #[arg(long, global = true)]
    build: Option<String>,
    /// Saída em JSON
    #[arg(long, global = true)]
    json: bool,
    #[command(subcommand)]
    cmd: Cmd,
}

#[derive(Subcommand)]
enum Cmd {
    /// Personagem: stats principais calculados pelo PoB
    Char,
    /// Um cenário contra o personagem atual
    Calc {
        /// Mod somado ao personagem (pode repetir)
        #[arg(long = "mod")]
        mods: Vec<String>,
        /// Item no lugar de um espaço: "Amulet=items/amuleto.txt" (pode repetir)
        #[arg(long = "item")]
        items: Vec<String>,
        /// Nível da gema da skill principal
        #[arg(long)]
        gem_level: Option<u32>,
        /// Nível do personagem
        #[arg(long)]
        level: Option<u32>,
        /// Troca de suporte da skill principal: "Dominus' Grasp=Close Combat II"
        #[arg(long)]
        swap: Option<String>,
    },
    /// Quanto cada peça vale: o que se perde ao tirá-la
    Items,
    /// Grupos de gemas e o DPS de cada skill
    Gems,
    /// Vida, mana e EHP por nível do personagem e DPS por nível da gema
    Levels,
    /// Recalcula os painéis do app com o build atual
    Collect,
    /// Builds salvos no PoB e o que está em uso
    Builds,
    /// Escolhe o build que o app e o CLI usam
    Use { name: String },
    /// Builds do planner do jogo; com o número, passa a seguir aquela
    Plans { follow: Option<usize> },
    /// Melhores mods de um espaço para o seu personagem e a busca por peso no trade
    Upgrades {
        /// Boots, Gloves, Helmet, Body Armour, Amulet, Ring 1, Ring 2, Belt, Weapon 1, Weapon 2
        slot: String,
        /// damage, defence ou balanced
        #[arg(long, default_value = "balanced")]
        goal: String,
        /// Preço máximo, ex.: "5 chaos"
        #[arg(long)]
        max: Option<String>,
    },
    /// Avalia itens copiados do jogo ou do trade: arquivos, ou "-" para ler da entrada (separe com uma linha ---)
    Rate {
        #[arg(required = true)]
        files: Vec<String>,
        #[arg(long, default_value = "balanced")]
        goal: String,
    },
    /// Procura skills, suportes, únicos e notáveis no banco do PoB
    Lookup {
        #[arg(required = true)]
        text: Vec<String>,
        /// skill, support, unique ou passive
        #[arg(long)]
        kind: Option<String>,
    },
    /// Pergunta ao assistente, com o Claude Code ou o Codex já instalado e logado
    Ask {
        #[arg(required = true)]
        question: Vec<String>,
        /// claude ou codex
        #[arg(long)]
        agent: Option<String>,
    },
    /// Servidor MCP por stdio, para usar as ferramentas em qualquer agente
    Mcp,
    /// Link do trade para uma base ou um unique
    Trade {
        #[arg(long = "type")]
        base: Option<String>,
        #[arg(long)]
        name: Option<String>,
    },
}

const ROWS: &[(&str, &str)] = &[
    ("DPS", "CombinedDPS"),
    ("Vida", "Life"),
    ("Escudo de energia", "EnergyShield"),
    ("Vida efetiva", "TotalEHP"),
    ("Mana", "Mana"),
    ("Spirit livre", "SpiritUnreserved"),
    ("Fogo", "FireResist"),
    ("Frio", "ColdResist"),
    ("Raio", "LightningResist"),
    ("Caos", "ChaosResist"),
    ("Força", "Str"),
    ("Destreza", "Dex"),
    ("Inteligência", "Int"),
    ("Destreza exigida", "ReqDex"),
    ("Inteligência exigida", "ReqInt"),
];

struct Lab {
    build: PathBuf,
    ch: Character,
    engine: Engine,
}

impl Lab {
    fn open(name: Option<&str>) -> Result<Self> {
        let root = paths::root()?;
        let build = build_path(&root, name)?;
        let ch = Character::load(&build)?;
        eprintln!("carregando o PoB…");
        let engine = Engine::start(&root)?;
        Ok(Lab { build, ch, engine })
    }

    fn calc(&mut self, jobs: &[Value]) -> Result<Vec<Value>> {
        let out = self.engine.calc(&self.build, jobs)?;
        if let Some(err) = out.iter().find_map(|r| r.get("error")) {
            bail!("o PoB recusou o cenário: {err}");
        }
        Ok(out)
    }
}

fn num(v: &Value, k: &str) -> f64 {
    v.get(k).and_then(Value::as_f64).unwrap_or(0.0)
}

fn fmt(n: f64) -> String {
    let s = format!("{:.0}", n.abs());
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i).is_multiple_of(3) {
            out.push('.');
        }
        out.push(c);
    }
    if n < -0.5 { format!("−{out}") } else { out }
}

fn sgn(n: f64) -> String {
    if n.abs() < 0.5 { "—".into() } else if n > 0.0 { format!("+{}", fmt(n)) } else { fmt(n) }
}

fn pct(a: f64, b: f64) -> String {
    if b == 0.0 || (a - b).abs() < 0.5 { String::new() } else { format!(" ({:+.1}%)", (a / b - 1.0) * 100.0).replace('.', ",") }
}

fn build_path(root: &Path, name: Option<&str>) -> Result<PathBuf> {
    name.map_or_else(|| paths::active_build(root), |n| paths::sync_build(root, n))
}

fn list(v: &Value) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default()
}

fn plain(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

fn comma(v: &Value) -> String {
    format!("{:+.1}", v.as_f64().unwrap_or(0.0)).replace('.', ",")
}

fn tool(name: &str, args: Value, as_json: bool, show: impl Fn(&Value)) -> Result<()> {
    let answer = Tools::new(&paths::root()?).call(name, &args)?;
    if as_json {
        println!("{answer:#}");
    } else {
        show(&answer);
    }
    Ok(())
}

fn read_items(files: &[String]) -> Result<Vec<String>> {
    let mut out = Vec::new();
    for file in files {
        let text = match file.as_str() {
            "-" => io::read_to_string(io::stdin())?,
            path => fs::read_to_string(path).with_context(|| format!("lendo {path}"))?,
        };
        out.extend(text.split("\n---\n").map(str::trim).filter(|t| !t.is_empty()).map(str::to_string));
    }
    Ok(out)
}

fn rated(item: &Value) {
    if let Some(error) = item["error"].as_str() {
        return println!("item {}: {error}", num(item, "index") + 1.0);
    }
    let d = &item["delta"];
    println!(
        "{:<24} {:<12} DPS {:>8}  Vida {:>6}  EHP {:>8}  resist. {}/{}/{}",
        plain(&item["title"]), plain(&item["slot"]), sgn(num(d, "CombinedDPS")), sgn(num(d, "Life")), sgn(num(d, "TotalEHP")),
        sgn(num(d, "FireResist")), sgn(num(d, "ColdResist")), sgn(num(d, "LightningResist")),
    );
    for (key, label) in [("Str", "força"), ("Dex", "destreza"), ("Int", "inteligência")] {
        if num(&item["missing"], key) > 0.0 {
            println!("{:<24} falta {} de {label}", "", fmt(num(&item["missing"], key)));
        }
    }
}

fn builds() -> Result<()> {
    let root = paths::root()?;
    let active = paths::active_build(&root).ok();
    for b in paths::builds(&root) {
        let mark = if active.as_ref().and_then(|a| a.file_stem()).is_some_and(|n| n == b.name.as_str()) { "▶" } else { " " };
        println!("{mark} {}", b.name);
    }
    Ok(())
}

fn choose(name: &str) -> Result<()> {
    let root = paths::root()?;
    paths::sync_build(&root, name)?;
    Settings { build: Some(name.into()), ..Settings::load(&root) }.save(&root)?;
    println!("usando {name}; rode poe2lab collect para atualizar os painéis");
    Ok(())
}

fn plans(follow: Option<usize>) -> Result<()> {
    let root = paths::root()?;
    let all = planner::plans();
    if let Some(n) = follow {
        let plan = n.checked_sub(1).and_then(|i| all.get(i)).context("não há plano com esse número")?;
        Settings { plan: Some(plan.id.clone()), ..Settings::load(&root) }.save(&root)?;
        println!("seguindo {} ({})", plan.title, plan.author);
        return Ok(());
    }
    for (i, p) in all.iter().enumerate() {
        println!("{:>2}  {} · {} · {} etapas", i + 1, p.title, p.author, p.stages.len());
    }
    Ok(())
}

fn ask(question: &str, chosen: Option<&str>) -> Result<()> {
    let root = paths::root()?;
    let installed = agent::installed();
    let wanted = chosen.map(str::to_string).or(Settings::load(&root).agent);
    let found = installed.iter().find(|f| wanted.as_deref().and_then(Agent::parse) == Some(f.agent)).or(installed.first());
    let Some(found) = found else { bail!("instale e entre no Claude Code ou no Codex para usar o assistente") };
    let server = std::env::current_exe()?;
    let q = Question { agent: found.agent, text: question, session: None, server: &server, root: &root };
    let mut failure = None;
    agent::ask(&q, &Running::default(), |event| match event {
        Event::Tool(what) => eprintln!("· {what}"),
        Event::Text(text) => println!("{text}\n"),
        Event::Failed(why) => failure = Some(why),
        _ => {}
    })?;
    failure.map_or(Ok(()), |why| bail!("{why}"))
}

fn recollect(name: Option<&str>) -> Result<()> {
    let root = paths::root()?;
    let build = build_path(&root, name)?;
    eprintln!("carregando o PoB…");
    let dps = collect::collect(&root, &build, &|done, total| {
        if done % 25 == 0 || done == total {
            eprint!("\r{done} de {total} cenários");
        }
    })?;
    eprintln!();
    println!("painéis recalculados: {} de DPS", fmt(dps));
    Ok(())
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    match cli.cmd {
        Cmd::Collect => return recollect(cli.build.as_deref()),
        Cmd::Mcp => return mcp::serve(&paths::root()?, io::stdin().lock(), io::stdout().lock()),
        Cmd::Builds => return builds(),
        Cmd::Use { name } => return choose(&name),
        Cmd::Plans { follow } => return plans(follow),
        Cmd::Ask { question, agent } => return ask(&question.join(" "), agent.as_deref()),
        Cmd::Upgrades { slot, goal, max } => {
            let mut args = json!({ "slot": slot, "goal": goal });
            if let Some(max) = max {
                let (price, currency) = max.split_once(' ').context("use o preço como \"5 chaos\"")?;
                args["max_price"] = json!(price.parse::<f64>().context("use o preço como \"5 chaos\"")?);
                args["currency"] = json!(currency);
            }
            return tool("find_upgrades", args, cli.json, |v| {
                for m in list(&v["best_mods"]) {
                    println!("{:>6}%  {}  (valor {})", comma(&m["gain_percent"]), plain(&m["text"]), m["typical_value"]);
                }
                println!("\n{}\n{}", plain(&v["link"]), plain(&v["how_to"]));
            });
        }
        Cmd::Rate { files, goal } => {
            let items = read_items(&files)?;
            return tool("rate_items", json!({ "items": items, "goal": goal }), cli.json, |v| list(&v["items"]).iter().for_each(rated));
        }
        Cmd::Lookup { text, kind } => {
            return tool("lookup", json!({ "text": text.join(" "), "kind": kind }), cli.json, |v| {
                for f in list(&v["found"]) {
                    println!("{} · {}\n{}\n", plain(&f["name"]), plain(&f["kind"]), plain(&f["text"]).trim());
                }
                println!("{} resultados", v["total"]);
            });
        }
        Cmd::Trade { base, name } => {
            let mut q = serde_json::Map::new();
            if let Some(b) = base {
                q.insert("type".into(), json!(b));
            }
            if let Some(n) = name {
                q.insert("name".into(), json!(n));
            }
            if q.is_empty() {
                bail!("informe --type ou --name");
            }
            println!("{}", trade::link(trade::LEAGUE, &Value::Object(q)));
        }
        Cmd::Char => {
            let mut lab = Lab::open(cli.build.as_deref())?;
            let base = lab.calc(&[json!({"name": "base"})])?.remove(0);
            if cli.json {
                println!("{base}");
                return Ok(());
            }
            let ch = &lab.ch;
            println!("{} · {} nível {} · {}", ch.class, ch.ascendancy, ch.level, ch.main().gems[0].name);
            for (label, key) in ROWS {
                println!("{label:<22}{:>10}", fmt(num(&base, key)));
            }
        }
        Cmd::Calc { mods, items, gem_level, level, swap } => {
            let mut lab = Lab::open(cli.build.as_deref())?;
            let items = items
                .iter()
                .map(|spec| {
                    let (slot, file) = spec.split_once('=').context("use --item \"Espaço=arquivo.txt\"")?;
                    let text = fs::read_to_string(file).with_context(|| format!("lendo {file}"))?;
                    let body: Vec<&str> = text.lines().filter(|l| !l.to_lowercase().starts_with("slot:") && !l.to_lowercase().starts_with("preco:")).collect();
                    Ok((slot.to_string(), body.join("\n")))
                })
                .collect::<Result<Vec<_>>>()?;
            let swap = swap.and_then(|s| s.split_once('=').map(|(a, b)| (a.to_string(), b.to_string())));
            let scen = Scenario { mods, items, gem_level, level, swap };
            let jobs = [json!({"name": "base"}), scen.job("cenario", &lab.ch)];
            let out = lab.calc(&jobs)?;
            let (base, alt) = (&out[0], &out[1]);
            if cli.json {
                println!("{}", json!({"base": base, "cenario": alt}));
                return Ok(());
            }
            println!("{:<22}{:>10}{:>10}   diferença", "stat", "hoje", "cenário");
            for (label, key) in ROWS {
                let (a, b) = (num(base, key), num(alt, key));
                println!("{label:<22}{:>10}{:>10}   {}{}", fmt(a), fmt(b), sgn(b - a), pct(b, a));
            }
            if num(alt, "Dex") < num(alt, "ReqDex") || num(alt, "Int") < num(alt, "ReqInt") || num(alt, "Str") < num(alt, "ReqStr") {
                println!("\natenção: o cenário pede mais atributo do que você tem");
            }
        }
        Cmd::Items => {
            let mut lab = Lab::open(cli.build.as_deref())?;
            let slots: Vec<String> = lab.ch.gear.keys().cloned().collect();
            let mut jobs = vec![json!({"name": "base"})];
            jobs.extend(slots.iter().map(|s| json!({"name": s, "items": {s.as_str(): ""}})));
            let out = lab.calc(&jobs)?;
            let base = &out[0];
            let mut rows: Vec<(String, String, f64, f64, f64)> = slots
                .iter()
                .zip(&out[1..])
                .map(|(s, r)| {
                    let name = lab.ch.gear[s].lines().nth(1).unwrap_or("").to_string();
                    (s.clone(), name, num(r, "CombinedDPS") - num(base, "CombinedDPS"), num(r, "Life") - num(base, "Life"), num(r, "TotalEHP") - num(base, "TotalEHP"))
                })
                .collect();
            rows.sort_by(|a, b| (a.2 / 1000.0 + a.4 / 2000.0).total_cmp(&(b.2 / 1000.0 + b.4 / 2000.0)));
            if cli.json {
                println!("{}", json!(rows.iter().map(|r| json!({"slot": r.0, "item": r.1, "dps": r.2, "life": r.3, "ehp": r.4})).collect::<Vec<_>>()));
                return Ok(());
            }
            println!("o que você perde ao tirar a peça\n{:<14}{:<44}{:>9}{:>9}{:>9}", "espaço", "item", "DPS", "vida", "EHP");
            for (slot, name, d, l, e) in rows {
                println!("{slot:<14}{name:<44}{:>9}{:>9}{:>9}", sgn(d), sgn(l), sgn(e));
            }
        }
        Cmd::Gems => {
            let mut lab = Lab::open(cli.build.as_deref())?;
            let jobs: Vec<Value> = (1..=lab.ch.groups.len()).map(|i| json!({"name": i.to_string(), "group": i})).collect();
            let out = lab.calc(&jobs)?;
            for (i, (g, r)) in lab.ch.groups.iter().zip(&out).enumerate() {
                let Some(first) = g.gems.first() else { continue };
                let mark = if i + 1 == lab.ch.main_group { "▶" } else { " " };
                let dps = num(r, "CombinedDPS");
                let sups: Vec<&str> = g.gems[1..].iter().map(|s| s.name.as_str()).collect();
                println!("{mark} {:<24} nv {:<3}{:>9}  {}", first.name, first.level, if dps > 1.0 { fmt(dps) } else { "—".into() }, sups.join(", "));
            }
        }
        Cmd::Levels => {
            let mut lab = Lab::open(cli.build.as_deref())?;
            let main = lab.ch.main().gems.clone();
            let mut jobs: Vec<Value> = (60..=100).step_by(5).map(|l| json!({"name": format!("lv{l}"), "level": l})).collect();
            for lv in 12..=21 {
                let mut gems = main.clone();
                gems[0].level = lv;
                jobs.push(json!({"name": format!("gem{lv}"), "skill": group_text(&gems)}));
            }
            let out = lab.calc(&jobs)?;
            println!("{:<8}{:>9}{:>9}{:>9}", "nível", "vida", "mana", "EHP");
            for r in out.iter().take(9) {
                println!("{:<8}{:>9}{:>9}{:>9}", r["name"].as_str().unwrap_or("").trim_start_matches("lv"), fmt(num(r, "Life")), fmt(num(r, "Mana")), fmt(num(r, "TotalEHP")));
            }
            println!("\n{:<8}{:>9}  {}", "gema", "DPS", main[0].name);
            for r in &out[9..] {
                println!("{:<8}{:>9}", r["name"].as_str().unwrap_or("").trim_start_matches("gem"), fmt(num(r, "CombinedDPS")));
            }
        }
    }
    Ok(())
}
