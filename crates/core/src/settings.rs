use crate::paths;
use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

const FILE: &str = "settings.json";

/// Escolhas da pessoa; vazio quer dizer "decida pelo que existe na máquina".
#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    pub build: Option<String>,
    pub plan: Option<String>,
    pub character: Option<String>,
    pub agent: Option<String>,
}

impl Settings {
    pub fn load(root: &Path) -> Self {
        fs::read(root.join(FILE)).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }

    pub fn save(&self, root: &Path) -> Result<()> {
        paths::write(&root.join(FILE), &serde_json::to_vec_pretty(self)?)
    }
}
