use crate::format::whole;
use anyhow::{Context, Result};
use exileway_core::{collect, planner, public_build, Root, Settings, Tools};
use std::path::PathBuf;

/// The build given on the command line, or the active one.
pub(crate) fn build_path(root: &Root, name: Option<&str>) -> Result<PathBuf> {
    Ok(name.map_or_else(|| root.active_build(), |n| root.sync_build(n))?)
}

pub(crate) fn list_builds(root: &Root) -> Result<()> {
    let active = root.active_build().ok();
    for build in root.builds() {
        let is_active = active.as_ref().and_then(|a| a.file_stem()).is_some_and(|n| n == build.name.as_str());
        println!("{} {}", if is_active { "▶" } else { " " }, build.name);
    }
    Ok(())
}

pub(crate) fn choose_build(root: &Root, name: &str) -> Result<()> {
    root.sync_build(name)?;
    Settings { build: Some(name.into()), ..Settings::load(root) }.save(root)?;
    println!("using {name}; run exway collect to update the panels");
    Ok(())
}

pub(crate) fn plans(root: &Root, follow: Option<usize>) -> Result<()> {
    let all = planner::plans(root);
    if let Some(number) = follow {
        let plan = number.checked_sub(1).and_then(|i| all.get(i)).context("no plan with this number")?;
        Settings { plan: Some(plan.id.clone()), ..Settings::load(root) }.save(root)?;
        println!("following {} ({})", plan.title, plan.author);
        return Ok(());
    }
    for (i, plan) in all.iter().enumerate() {
        println!("{:>2}  {} · {} · {} stages", i + 1, plan.title, plan.author, plan.stages.len());
    }
    Ok(())
}

pub(crate) fn recollect(root: &Root, name: Option<&str>) -> Result<()> {
    let build = build_path(root, name)?;
    eprintln!("loading Path of Building…");
    let dps = collect::collect(root, &build, &|done, total| {
        if done % 25 == 0 || done == total {
            eprint!("\r{done} of {total} scenarios");
        }
    })?;
    eprintln!();
    println!("panels recalculated: {} DPS", whole(dps));
    Ok(())
}

pub(crate) fn print_public(root: &Root, name: Option<&str>) -> Result<()> {
    let build = build_path(root, name)?;
    eprintln!("loading Path of Building…");
    let public = public_build::make(&mut Tools::new(root.clone()), &build)?;
    println!("{}", serde_json::to_string_pretty(&public)?);
    Ok(())
}
