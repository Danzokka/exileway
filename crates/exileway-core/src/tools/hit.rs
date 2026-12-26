//! Um golpe recebido: a pessoa diz tipo e valor, e o motor refaz a conta com as defesas do personagem em uso.

use super::Tools;
use crate::{Error, Result};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::path::Path;

pub(super) const NAME: &str = "explain_hit";
const KINDS: [&str; 5] = ["Physical", "Lightning", "Cold", "Fire", "Chaos"];
const HARDEST: f64 = 10_000_000.0;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct HitArgs {
    /// Dano de cada tipo.
    hit: BTreeMap<String, f64>,
    /// O valor é o que passou pelas defesas, e não o golpe inteiro.
    after: bool,
    /// Efeitos que a pessoa ligou ou desligou, por id; os outros ficam como no build.
    #[serde(default)]
    active: Map<String, Value>,
    /// Lista só os efeitos que mudariam este golpe, o que leva segundos.
    #[serde(default)]
    effects: bool,
}

impl Tools {
    pub(super) fn explain_hit(&mut self, build: &Path, args: &HitArgs) -> Result<Value> {
        let good = |(kind, value): (&String, &f64)| KINDS.contains(&kind.as_str()) && (1.0..=HARDEST).contains(value);
        if args.hit.is_empty() || !args.hit.iter().all(good) {
            return Err(Error::InvalidArgument { name: "hit", reason: "damage by type, from 1 to 10000000".into() });
        }
        let mut answer = self
            .ask_one(build, json!({ "hit": { "hit": args.hit, "after": args.after, "active": args.active, "effects": args.effects } }))?;
        if let Some(answer) = answer.as_object_mut() {
            answer.remove("name");
        }
        Ok(answer)
    }

    /// O maior golpe de cada tipo que o personagem aguenta contra um monstro comum, as defesas dele e o que mais levanta o menor golpe.
    pub(crate) fn weak_point(&mut self, build: &Path) -> Result<Value> {
        let mut answer = self.ask_one(build, json!({ "weak_point": true }))?;
        if let Some(answer) = answer.as_object_mut() {
            answer.remove("name");
        }
        Ok(answer)
    }
}
