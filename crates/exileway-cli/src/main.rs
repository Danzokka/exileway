//! Command line for ExileWay.

mod args;
mod character;
mod format;
mod library;
mod tools;

use anyhow::{bail, Result};
use args::{Cli, Command};
use clap::Parser;
use exileway_assistant::{mcp, Scope};
use exileway_core::Root;
use exileway_trade::{search_link, DEFAULT_LEAGUE};
use serde_json::{json, Map, Value};
use std::io;

fn trade(base: Option<String>, name: Option<String>) -> Result<()> {
    let fields = [("type", base), ("name", name)];
    let query: Map<String, Value> = fields.into_iter().filter_map(|(key, value)| Some((key.into(), json!(value?)))).collect();
    if query.is_empty() {
        bail!("give --type or --name");
    }
    println!("{}", search_link(DEFAULT_LEAGUE, &Value::Object(query)));
    Ok(())
}

fn main() -> Result<()> {
    let Cli { build, json, command } = Cli::parse();
    let whole = matches!(
        command,
        Command::Builds | Command::Use { .. } | Command::Plans { .. } | Command::Ask { .. } | Command::Mcp { .. } | Command::Trade { .. }
    );
    if build.is_some() && whole {
        bail!("--build does not work with this command; choose the build with `exway use`");
    }
    if let Command::Trade { base, name } = command {
        return trade(base, name);
    }
    let root = Root::discover()?;
    let build = build.as_deref();
    match command {
        Command::Trade { .. } => Ok(()),
        Command::Mcp { craft_video } => {
            Ok(mcp::serve(root, if craft_video { Scope::CraftVideo } else { Scope::Lab }, io::stdin().lock(), io::stdout().lock())?)
        }
        Command::Collect => library::recollect(&root, build),
        Command::Builds => library::list_builds(&root),
        Command::Public => library::print_public(&root, build),
        Command::Use { name } => library::choose_build(&root, &name),
        Command::Plans { follow } => library::plans(&root, follow),
        Command::Ask { question, agent } => tools::ask(&root, &question.join(" "), agent),
        Command::Upgrades { slot, goal, max } => tools::upgrades(root, build, &slot, goal, max, json),
        Command::Rate { files, goal } => tools::rate(root, build, &files, goal, json),
        Command::Lookup { text, kind } => tools::lookup(root, build, &text.join(" "), kind, json),
        Command::Char => character::summary(&root, build, json),
        Command::Calc(scenario) => character::compare(&root, build, scenario, json),
        Command::Items => character::items(&root, build, json),
        Command::Gems => character::gems(&root, build),
        Command::Levels => character::levels(&root, build),
    }
}
