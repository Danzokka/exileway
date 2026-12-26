use crate::format::{list, number, signed, text, whole};
use anyhow::{bail, Context, Result};
use exileway_assistant::{self as assistant, Agent, Effort, Event, Question, Running, Scope};
use exileway_core::{Root, Settings, Tools};
use exileway_pob::{Goal, LookupKind};
use exileway_trade::Price;
use serde_json::{json, Value};
use std::{env, fs, io};

fn call(root: Root, build: Option<&str>, name: &str, args: &Value, as_json: bool, show: impl Fn(&Value)) -> Result<()> {
    let answer = Tools::new(root).on_build(build).call(name, args)?;
    if as_json {
        println!("{answer:#}");
    } else {
        show(&answer);
    }
    Ok(())
}

pub(crate) fn upgrades(root: Root, build: Option<&str>, slot: &str, goal: Goal, max: Option<Price>, as_json: bool) -> Result<()> {
    let mut args = json!({ "slot": slot, "goal": goal });
    if let Some(price) = max {
        args["max_price"] = json!(price.max);
        args["currency"] = json!(price.currency);
    }
    call(root, build, "find_upgrades", &args, as_json, |answer| {
        for m in list(&answer["best_mods"]) {
            println!("{:>+6.1}%  {}  (value {})", number(m, "gain_percent"), text(&m["text"]), m["typical_value"]);
        }
        println!("\n{}\n{}", text(&answer["link"]), text(&answer["how_to"]));
    })
}

pub(crate) fn rate(root: Root, build: Option<&str>, files: &[String], goal: Goal, as_json: bool) -> Result<()> {
    let args = json!({ "items": read_items(files)?, "goal": goal });
    call(root, build, "rate_items", &args, as_json, |answer| list(&answer["items"]).for_each(print_rated))
}

pub(crate) fn lookup(root: Root, build: Option<&str>, words: &str, kind: Option<LookupKind>, as_json: bool) -> Result<()> {
    call(root, build, "lookup", &json!({ "text": words, "kind": kind }), as_json, |answer| {
        for f in list(&answer["found"]) {
            println!("{} · {}\n{}\n", text(&f["name"]), text(&f["kind"]), text(&f["text"]).trim());
        }
        println!("{} results", answer["total"]);
    })
}

fn read_items(files: &[String]) -> Result<Vec<String>> {
    let mut out = Vec::new();
    for file in files {
        let content = match file.as_str() {
            "-" => io::read_to_string(io::stdin())?,
            path => fs::read_to_string(path).with_context(|| format!("reading {path}"))?,
        };
        out.extend(content.split("\n---\n").map(str::trim).filter(|t| !t.is_empty()).map(str::to_string));
    }
    Ok(out)
}

fn print_rated(item: &Value) {
    if let Some(error) = item["error"]["message"].as_str() {
        return println!("item {}: {error}", number(item, "index") + 1.0);
    }
    let gain = |key: &str| signed(number(&item["delta"], key));
    println!(
        "{:<24} {:<12} DPS {:>8}  Life {:>6}  EHP {:>8}  resists {}/{}/{}",
        text(&item["title"]),
        text(&item["slot"]),
        gain("CombinedDPS"),
        gain("Life"),
        gain("TotalEHP"),
        gain("FireResist"),
        gain("ColdResist"),
        gain("LightningResist"),
    );
    for attribute in ["Str", "Dex", "Int"] {
        let missing = number(&item["missing"], attribute);
        if missing > 0.0 {
            println!("{:<24} missing {} {attribute}", "", whole(missing));
        }
    }
}

pub(crate) fn ask(root: &Root, question: &str, chosen: Option<Agent>) -> Result<()> {
    let installed = assistant::installed();
    if let Some(agent) = chosen.filter(|agent| installed.iter().all(|f| f.agent != *agent)) {
        bail!("{agent} was not found on this machine");
    }
    let wanted = chosen.or_else(|| Settings::load(root).agent?.parse().ok());
    let Some(found) = installed.iter().find(|f| wanted == Some(f.agent)).or(installed.first()) else {
        bail!("install and sign in to Claude Code or Codex to use the assistant");
    };
    let server = env::current_exe()?;
    let question = Question {
        agent: found.agent,
        text: question,
        effort: Effort::default(),
        model: None,
        session: None,
        scope: Scope::Lab,
        server: &server,
        root: root.as_path(),
    };
    let mut failure = None;
    assistant::ask(&question, &Running::default(), |event| match event {
        Event::Tool { name, .. } => eprintln!("· {name}"),
        Event::Text(text) => println!("{text}\n"),
        Event::Failed(why) => failure = Some(why.message),
        Event::Session(_) | Event::Delta(_) | Event::ToolEnd { .. } | Event::Limit { .. } => {}
    })?;
    failure.map_or(Ok(()), |why| bail!("{why}"))
}
