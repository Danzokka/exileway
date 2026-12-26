use clap::{Args, Parser, Subcommand};
use exileway_assistant::Agent;
use exileway_pob::{Goal, LookupKind};
use exileway_trade::Price;

#[derive(Debug, Parser)]
#[command(name = "exway", version, about = "Build lab for Path of Exile 2 on top of the Path of Building engine")]
pub(crate) struct Cli {
    /// Build saved in Path of Building; by default the one chosen with `use`, or the newest
    #[arg(long, global = true)]
    pub(crate) build: Option<String>,
    /// Print JSON
    #[arg(long, global = true)]
    pub(crate) json: bool,
    #[command(subcommand)]
    pub(crate) command: Command,
}

#[derive(Debug, Subcommand)]
pub(crate) enum Command {
    /// Main stats of the character
    Char,
    /// Compare a scenario with the current character
    Calc(ScenarioArgs),
    /// What each piece of gear is worth: what is lost without it
    Items,
    /// Gem groups and the DPS of each skill
    Gems,
    /// Life, mana and EHP by character level, and DPS by gem level
    Levels,
    /// Recalculate the panels of the app with the current build
    Collect,
    /// Builds saved in Path of Building and the one in use
    Builds,
    #[command(about = "Print the build as a public page would show it, without personal data; nothing is sent")]
    Public,
    /// Choose the build used by the app and by this command
    Use {
        /// Build name, as listed by `builds`
        name: String,
    },
    /// Builds of the game planner; with a number, follows that one
    Plans {
        /// Number of the plan to follow
        follow: Option<usize>,
    },
    /// Best mods of a slot for your character and a weighted trade search
    Upgrades {
        /// Boots, Gloves, Helmet, Body Armour, Amulet, Ring 1, Ring 2, Belt, Weapon 1, Weapon 2
        slot: String,
        /// damage, defence or balanced
        #[arg(long, default_value_t)]
        goal: Goal,
        /// Highest price, e.g. "5 chaos"
        #[arg(long, value_parser = parse_price)]
        max: Option<Price>,
    },
    /// Rate items copied from the game or from the trade site: files, or "-" for the standard input (separated by a --- line)
    Rate {
        /// Files with the item texts
        #[arg(required = true)]
        files: Vec<String>,
        /// damage, defence or balanced
        #[arg(long, default_value_t)]
        goal: Goal,
    },
    /// Search skills, supports, uniques and notables in the Path of Building database
    Lookup {
        /// Name or words of the effect
        #[arg(required = true)]
        text: Vec<String>,
        /// skill, support, unique or passive
        #[arg(long)]
        kind: Option<LookupKind>,
    },
    /// Ask the assistant, with Claude Code or Codex already installed and signed in
    Ask {
        /// The question
        #[arg(required = true)]
        question: Vec<String>,
        /// claude or codex
        #[arg(long)]
        agent: Option<Agent>,
    },
    /// MCP server over stdio, to use the tools in any agent
    Mcp {
        /// Só as ferramentas que montam um guia de craft da legenda escolhida no app
        #[arg(long)]
        craft_video: bool,
    },
    /// Trade link for a base or a unique
    Trade {
        /// Base type
        #[arg(long = "type")]
        base: Option<String>,
        /// Name of the unique
        #[arg(long)]
        name: Option<String>,
    },
}

#[derive(Debug, Args)]
pub(crate) struct ScenarioArgs {
    /// Mod added to the character (can repeat)
    #[arg(long = "mod")]
    pub(crate) mods: Vec<String>,
    /// Item in a slot: "Amulet=items/amulet.txt" (can repeat)
    #[arg(long = "item", value_parser = parse_pair)]
    pub(crate) items: Vec<(String, String)>,
    /// Level of the main skill gem
    #[arg(long)]
    pub(crate) gem_level: Option<u32>,
    /// Character level
    #[arg(long)]
    pub(crate) level: Option<u32>,
    /// Support swap on the main skill: "Dominus' Grasp=Close Combat II"
    #[arg(long, value_parser = parse_pair)]
    pub(crate) swap: Option<(String, String)>,
}

fn parse_pair(text: &str) -> Result<(String, String), String> {
    let (left, right) = text.split_once('=').ok_or("use the form left=right")?;
    Ok((left.into(), right.into()))
}

fn parse_price(text: &str) -> Result<Price, String> {
    let (max, currency) = text.split_once(' ').ok_or("write the price as \"5 chaos\"")?;
    let max = max.parse().map_err(|_| format!("not a number: {max}"))?;
    Ok(Price { min: None, max: Some(max), currency: currency.parse().map_err(|e| format!("{e}"))? })
}

#[cfg(test)]
mod tests {
    use super::*;
    use clap::CommandFactory;
    use exileway_trade::Currency;

    #[test]
    fn arguments_are_consistent() {
        Cli::command().debug_assert();
        assert_eq!(parse_price("5 chaos"), Ok(Price { min: None, max: Some(5.0), currency: Currency::Chaos }));
        assert!(parse_price("5 dollars").is_err() && parse_price("chaos").is_err());
        assert!(parse_pair("Amulet").is_err());
    }
}
