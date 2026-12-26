use crate::error::{CommandError, Result};
use exileway_assistant::{self as assistant, Effort, Question, Running, Scope};
use exileway_core::craft_video::Reading;
use exileway_core::game_log::GameLog;
use exileway_core::item_tags::{self, Piece};
use exileway_core::prices::Stack;
use exileway_core::{area_guide, art, collect, deaths, market_prices, pin, sequence, Root, Settings, Tools};
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::env::{self, consts::EXE_SUFFIX};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering::SeqCst};
use std::sync::{Mutex, MutexGuard, PoisonError, RwLock};
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Emitter};

const SNAPSHOTS: &str = "cache/characters";
const MAX_JOBS: usize = 40;
const PROGRESS_STEP: usize = 5;

/// What the commands share while the app is open.
#[derive(Debug)]
pub(crate) struct Lab {
    home: Root,
    /// A pasta do personagem de exemplo, só enquanto ele está em uso: ao fechar o app, ele some.
    example: RwLock<Option<Root>>,
    tools: Mutex<Tools>,
    /// Motor à parte: trocar de personagem no principal atrasaria a medição do ativo.
    others: Mutex<Tools>,
    others_turn: AtomicU64,
    collecting: Mutex<()>,
    answering: Running,
    /// A leitura da legenda de um vídeo.
    pub(crate) captions: Reading,
    game_log: Mutex<GameLog>,
}

impl Lab {
    pub(crate) fn new(root: Root) -> Self {
        let (tools, game_log) = (Mutex::new(Tools::new(root.clone())), Mutex::new(GameLog::open(&root)));
        let others = Mutex::new(Tools::new(root.clone()));
        Lab {
            tools,
            others,
            others_turn: AtomicU64::new(0),
            home: root,
            example: RwLock::default(),
            collecting: Mutex::new(()),
            answering: Running::default(),
            captions: Reading::default(),
            game_log,
        }
    }

    /// A pasta em uso: a da pessoa ou a do personagem de exemplo.
    pub(crate) fn root(&self) -> Root {
        self.example.read().unwrap_or_else(PoisonError::into_inner).clone().unwrap_or_else(|| self.home.clone())
    }

    /// A pasta da pessoa, mesmo com o exemplo em uso.
    pub(crate) fn home(&self) -> &Root {
        &self.home
    }

    /// Entra no personagem de exemplo com este nome, ou volta para os dados da pessoa.
    pub(crate) fn use_example(&self, name: Option<&str>) -> Result<()> {
        if name.is_some() == self.root().is_example() {
            return Ok(());
        }
        let Ok(_idle) = self.collecting.try_lock() else {
            return Err(CommandError::new("already_collecting", "already recalculating"));
        };
        let example = name.map(|name| self.home.open_example(name)).transpose()?;
        self.next_turn();
        *self.example.write().unwrap_or_else(PoisonError::into_inner) = example;
        *self.tools() = Tools::new(self.root());
        *self.others.lock().unwrap_or_else(PoisonError::into_inner) = Tools::new(self.root());
        *self.game_log() = GameLog::open(&self.root());
        Ok(())
    }

    /// Recusa o que levaria o personagem de exemplo para fora do app ou para os dados da pessoa.
    pub(crate) fn only_real(&self) -> Result<()> {
        if self.root().is_example() {
            return Err(CommandError::new("example_only", "not with the example character"));
        }
        Ok(())
    }

    pub(crate) fn tools(&self) -> MutexGuard<'_, Tools> {
        self.tools.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn game_log(&self) -> MutexGuard<'_, GameLog> {
        self.game_log.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// How the save of the build in use compares with the character in the game.
    pub(crate) fn check_game(&self) -> Result<Value> {
        if self.root().is_example() {
            return Ok(json!({ "state": "off" }));
        }
        let name = self.active_name()?;
        let (class, level) = self.root().who(&name).unwrap_or_default();
        Ok(self.game_log().check(&name, &class, level)?)
    }

    /// Onde a pessoa está, o que o personagem em uso já pegou e as notas dela, depois da mudança quando há uma.
    pub(crate) fn area_guide(&self, change: Option<area_guide::Change>) -> Result<Value> {
        let saved = area_guide::open(&self.root(), change)?;
        // Um log que não abre não pode esconder as notas.
        let here = self.game_log().here().unwrap_or_else(|_| json!({ "state": "missing" }));
        let build = self.active_name().unwrap_or_default();
        Ok(json!({ "here": here, "done": saved.done.get(&build), "build": build, "notes": saved.notes }))
    }

    pub(crate) fn active_name(&self) -> Result<String> {
        let build = self.root().active_build()?;
        Ok(build.file_stem().unwrap_or_default().to_string_lossy().into_owned())
    }

    pub(crate) fn calc(&self, jobs: &[Value]) -> Result<Vec<Value>> {
        if jobs.is_empty() || jobs.len() > MAX_JOBS {
            return Err(CommandError::new("too_many_jobs", format!("send 1 to {MAX_JOBS} scenarios")).with(json!({ "max": MAX_JOBS })));
        }
        Ok(self.tools().calc(jobs)?)
    }

    pub(crate) fn tool(&self, name: &str, args: &Value) -> Result<Value> {
        if name == "market_prices" {
            return Ok(market_prices(&self.root(), args)?);
        }
        Ok(self.tools().call(name, args)?)
    }

    /// One item in its best slot, with the current DPS so the interface can show the percentage.
    pub(crate) fn rate(&self, text: &str) -> Result<Value> {
        self.only_real()?;
        Ok(only_item(self.tool("rate_items", &json!({ "items": [text] }))?))
    }

    /// Os outros personagens que a pessoa escolheu para o cartão.
    pub(crate) fn others(&self) -> Vec<String> {
        Settings::load(&self.root()).others(&self.active_name().unwrap_or_default())
    }

    /// Começa uma medição dos outros; a que estava em curso para no próximo personagem.
    pub(crate) fn next_turn(&self) -> u64 {
        self.others_turn.fetch_add(1, SeqCst) + 1
    }

    fn others_in(&self, turn: u64) -> Option<MutexGuard<'_, Tools>> {
        let others = self.others.lock().unwrap_or_else(PoisonError::into_inner);
        (self.others_turn.load(SeqCst) == turn).then_some(others)
    }

    /// O item em outro personagem; nada quando já começou outra medição.
    pub(crate) fn rate_other(&self, turn: u64, name: &str, text: &str) -> Option<Result<Value>> {
        let mut others = self.others_in(turn)?;
        Some(others.rate_for(name, text).map(only_item).map_err(CommandError::from))
    }

    /// Fecha o motor dos outros, se ninguém o usou depois desta vez.
    pub(crate) fn close_others(&self, turn: u64) {
        if let Some(mut others) = self.others_in(turn) {
            *others = Tools::new(self.root());
        }
    }

    /// Apaga o que veio do log, depois da medição de uma morte que esteja em curso, que gravaria de novo.
    pub(crate) fn forget_game(&self) -> Result<()> {
        let _idle = self.others.lock().unwrap_or_else(PoisonError::into_inner);
        self.game_log().forget()?;
        Ok(deaths::forget(&self.root())?)
    }

    /// Mede a morte mais nova no motor à parte, para o atalho do jogo não esperar, e o fecha em seguida, por causa da memória.
    pub(crate) fn measure_death(&self) -> Result<Option<deaths::Record>> {
        let mut others = self.others.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(death) = self.game_log().last_death()? else { return Ok(None) };
        let record = deaths::measure(&mut others, &death);
        *others = Tools::new(self.root());
        Ok(Some(record?))
    }

    /// What a copied pile is worth; nothing when the text is equipment.
    pub(crate) fn count(&self, text: &str) -> Option<Result<Value>> {
        let stack = Stack::read(text)?;
        let no_price = |name: &str| CommandError::new("no_price", "the exchange has no price for it").with(json!({ "name": name }));
        Some(self.tool("market_prices", &json!({ "text": stack.name, "limit": usize::MAX })).and_then(|market| {
            let quote = market["items"].as_array().into_iter().flatten().find(|q| q["name"] == stack.name.as_str());
            let quote = quote.ok_or_else(|| no_price(&stack.name))?;
            Ok(json!({ "stack": stack, "quote": quote, "exalted": market["exalted"] }))
        }))
    }

    /// Etiquetas do item no cartão. O aviso de arquivo com defeito fica para a tela, que não cobre o jogo.
    pub(crate) fn item_tags(&self, text: &str, item: &Value) -> Vec<String> {
        let Some(base) = item["base"].as_str() else { return Vec::new() };
        let piece = Piece { text: text.into(), base: base.into() };
        let found = item_tags::open(&self.root(), &[piece], None).ok().and_then(|mut view| view.items.pop()?.mark);
        found.map(|mark| mark.tags).unwrap_or_default()
    }

    pub(crate) fn pile_tags(&self, name: &str) -> Vec<String> {
        let found = item_tags::open(&self.root(), &[], None).ok().and_then(|mut view| view.piles.remove(name));
        found.map(|mark| mark.tags).unwrap_or_default()
    }

    /// Icons of a rated item and of the one it replaces; only `download` waits for the network.
    pub(crate) fn icons(&self, item: &Value, download: bool) -> Value {
        let ui = self.root().ui();
        let icon = |piece: &Value, unique: bool| {
            let (title, base) = (piece["title"].as_str()?, piece["base"].as_str()?);
            let page = if unique { title } else { base };
            art::cached_item(&ui, title).or_else(|| art::cached_item(&ui, page)).or_else(|| {
                let wanted = art::Wanted { items: [(page.to_string(), page.to_string())].into(), ..art::Wanted::default() };
                download.then(|| art::resolve(&ui, &wanted)["items"][page].as_str().map(str::to_string)).flatten()
            })
        };
        json!({ "item": icon(item, item["rarity"] == "UNIQUE"), "worn": icon(&item["worn"], false) })
    }

    /// Onde o item está na rota fixada; o cartão mostra os passos mesmo quando o arquivo dela não abre.
    pub(crate) fn pinned_route(&self, text: &str, item: &Value) -> Value {
        pin::open(&self.root(), text, item, None).map_or_else(|e| json!({ "error": CommandError::from(e) }), |view| json!(view))
    }

    /// O que cada passo de craft mudou no item lido ou, sem leitura, em todos.
    pub(crate) fn craft_history(&self, read: Option<(&str, &Value)>, change: Option<sequence::Change>) -> Result<sequence::View> {
        let measure = |texts: [&str; 2], slot: &str| self.tool("rate_items", &json!({ "items": texts, "slot": slot })).ok();
        Ok(sequence::open(&self.root(), read, change, measure)?)
    }

    /// Icons of an item to craft and of the currency in its routes, the pinned one included, by name.
    pub(crate) fn craft_icons(&self, item: &Value, pin: &Value, download: bool) -> Value {
        let ui = self.root().ui();
        let base = item["base"].as_str().unwrap_or_default();
        let routes = item["routes"].as_array().into_iter().flatten().chain([&pin["progress"]["route"]]);
        let steps = routes.filter_map(|r| r["steps"].as_array()).flatten().filter_map(|s| s["currency"].as_str());
        let names: BTreeSet<&str> = steps.chain([base]).filter(|name| !name.is_empty()).collect();
        if download {
            let items = names.iter().map(|n| (n.to_string(), n.to_string())).collect();
            art::resolve(&ui, &art::Wanted { items, ..art::Wanted::default() });
        }
        Value::Object(names.into_iter().map(|n| (n.to_string(), json!(art::cached_item(&ui, n)))).collect())
    }

    pub(crate) fn collect(&self, app: &AppHandle) -> Result<()> {
        let Ok(_only_one) = self.collecting.try_lock() else {
            return Err(CommandError::new("already_collecting", "already recalculating"));
        };
        let build = self.root().active_build()?;
        let _ = app.emit("collect-progress", json!({ "step": "engine" }));
        collect::collect(&self.root(), &build, &|done, total| {
            if done % PROGRESS_STEP == 0 || done == total {
                let _ = app.emit("collect-progress", json!({ "step": "calc", "done": done, "total": total }));
            }
        })?;
        self.keep_measurements(&build);
        Ok(())
    }

    /// Where the measurements of a build stay while another one is in use.
    fn snapshot(&self, build: &Path) -> Option<PathBuf> {
        Some(self.root().data().join(SNAPSHOTS).join(build.file_stem()?).with_added_extension("json"))
    }

    fn keep_measurements(&self, build: &Path) {
        if let Some(snapshot) = self.snapshot(build) {
            let _ = snapshot.parent().map(fs::create_dir_all);
            let _ = fs::copy(self.root().measurements(), snapshot);
        }
    }

    /// Changes the build in use; true when its measurements are still good and nothing needs to run again.
    pub(crate) fn use_build(&self, name: &str) -> Result<bool> {
        let Ok(_idle) = self.collecting.try_lock() else {
            return Err(CommandError::new("already_collecting", "already recalculating"));
        };
        let read = |path: &Path| fs::read(path).ok().and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok());
        let current = read(&self.root().measurements()).unwrap_or_default();
        if let Ok(old) = self.root().active_build() {
            if old.file_stem().and_then(|name| name.to_str()) == current["build"].as_str() {
                self.keep_measurements(&old);
            }
        }
        let build = self.root().sync_build(name)?;
        Settings { build: Some(name.into()), ..Settings::load(&self.root()) }.save(&self.root())?;
        let Some(snapshot) = self.snapshot(&build) else { return Ok(false) };
        let modified = modified_ms(&build);
        let main = self.root().character(&build)?.main_group;
        let good = read(&snapshot)
            .is_some_and(|old| old["version"] == current["version"] && old["modified"] == json!(modified) && old["main"] == json!(main));
        Ok(good && fs::copy(&snapshot, self.root().measurements()).is_ok())
    }

    /// The saved measurements follow the plan of that moment, so another plan makes all of them old.
    pub(crate) fn forget_snapshots(&self) {
        let _ = fs::remove_dir_all(self.root().data().join(SNAPSHOTS));
    }

    #[expect(clippy::too_many_arguments, reason = "um para cada campo do comando")]
    pub(crate) fn ask(
        &self,
        app: &AppHandle,
        agent: &str,
        text: &str,
        effort: Effort,
        model: Option<&str>,
        session: Option<&str>,
        scope: Scope,
    ) -> Result<()> {
        self.only_real()?;
        let agent = agent.parse().map_err(assistant::Error::from)?;
        let model = model.map(str::parse).transpose().map_err(assistant::Error::from)?;
        let session = session.map(str::parse).transpose().map_err(assistant::Error::from)?;
        let server = env::current_exe().map(|exe| exe.with_file_name(format!("exway{EXE_SUFFIX}"))).ok().filter(|exe| exe.exists());
        let server = server.ok_or_else(|| CommandError::new("exway_missing", "exway is not next to the app"))?;
        let question = Question { agent, text, effort, model, session, scope, server: &server, root: self.home.as_path() };
        assistant::ask(&question, &self.answering, |event| {
            let _ = app.emit("assistant-event", event);
        })?;
        Ok(())
    }

    pub(crate) fn stop_answer(&self) {
        self.answering.cancel();
    }
}

/// O item de uma medição de um só, com o DPS de hoje junto.
fn only_item(mut rated: Value) -> Value {
    let mut item = rated["items"][0].take();
    item["dps"] = rated["dps"].take();
    item
}

/// Last change of a build, in milliseconds since 1970.
pub(crate) fn modified_ms(build: &Path) -> Option<u64> {
    let modified = fs::metadata(build).ok()?.modified().ok()?;
    Some(modified.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_example_leaves_with_its_data_and_never_reaches_the_ones_of_the_person() {
        let folder = std::env::temp_dir().join(format!("exileway-lab-example-{}", std::process::id()));
        fs::create_dir_all(folder.join("ui")).unwrap();
        let lab = Lab::new(Root::new(&folder));
        assert!(lab.use_example(None).is_ok() && lab.only_real().is_ok());

        lab.use_example(Some("Example")).unwrap();
        assert_eq!(lab.active_name().unwrap(), "Example");
        assert_eq!(json!(lab.only_real().unwrap_err())["code"], "example_only");
        assert_eq!(lab.check_game().unwrap()["state"], "off");
        fs::write(lab.root().measurements(), "{}").unwrap();
        // A página recarregada pede de novo, e o que já foi medido continua lá.
        lab.use_example(Some("Example")).unwrap();
        assert!(lab.root().measurements().exists() && !lab.home().measurements().exists());

        let measuring = lab.collecting.lock().unwrap();
        assert_eq!(json!(lab.use_example(None).unwrap_err())["code"], "already_collecting");
        drop(measuring);
        lab.use_example(None).unwrap();
        assert_eq!(&lab.root(), lab.home());
        assert!(lab.root().builds().iter().all(|build| build.name != "Example"));
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn a_new_press_stops_the_other_characters_of_the_old_one() {
        let lab = Lab::new(Root::new("/nowhere"));
        let old = lab.next_turn();
        let new = lab.next_turn();
        assert!(lab.rate_other(old, "nobody", "").is_none());
        assert!(lab.rate_other(new, "nobody", "").unwrap().is_err());
    }
}
