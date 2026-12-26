use crate::capture;
use crate::error::{CommandError, Result};
use crate::state::{modified_ms, Lab};
use crate::{look, native, presence};
use exileway_assistant::{Effort, Scope};
use exileway_core::library::Source;
use exileway_core::{
    area_guide, craft_guides, craft_video, deaths, history, item_tags, ledger, library, patch_feed, patch_notes, pin, prices, respec,
    sequence, share, stash, stash_tab, wishlist, Build, Root, Settings,
};
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::async_runtime::spawn_blocking;
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, State, Url};

#[cfg(not(target_os = "linux"))]
const POB_PROGRAM: &str = "Path of Building Community (PoE2)/Path of Building-PoE2.exe";
#[cfg(target_os = "linux")]
const POB_PROGRAM: &str = "rusty-path-of-building";

type Shared<'a> = State<'a, Arc<Lab>>;

pub(crate) async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    spawn_blocking(work).await.map_err(|e| CommandError::new("internal", e))?
}

fn build_name(build: &Path) -> Option<String> {
    Some(build.file_stem()?.to_string_lossy().into_owned())
}

#[tauri::command]
pub(crate) async fn health(lab: Shared<'_>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let build = lab.root().active_build()?;
        let newest = lab.root().builds().into_iter().next();
        let main = lab.root().character(&build).ok().map(|c| c.main_group);
        Ok(json!({ "build": build_name(&build), "modified": modified_ms(&build), "main": main, "newest": newest }))
    })
    .await
}

#[tauri::command]
pub(crate) async fn calc(lab: Shared<'_>, jobs: Vec<Value>) -> Result<Vec<Value>> {
    let lab = lab.inner().clone();
    blocking(move || lab.calc(&jobs)).await
}

#[tauri::command]
pub(crate) async fn tool(lab: Shared<'_>, name: String, args: Value) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || lab.tool(&name, &args)).await
}

/// Guarda o preço do dia dos itens que a pessoa acompanha e devolve o histórico de todas as ligas.
#[tauri::command]
pub(crate) async fn price_history(lab: Shared<'_>, day: String, names: Vec<String>) -> Result<prices::History> {
    let lab = lab.inner().clone();
    blocking(move || Ok(prices::remember(&lab.root(), &day, &names)?)).await
}

/// Icon of an item that is not on the character, downloaded on the first time.
#[tauri::command]
pub(crate) async fn item_icon(lab: Shared<'_>, title: String, base: String, rarity: String) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || Ok(lab.icons(&json!({ "title": title, "base": base, "rarity": rarity }), true)["item"].take())).await
}

/// Saves the build behind a Path of Building code or link and starts to use it.
#[tauri::command]
pub(crate) async fn import_build(lab: Shared<'_>, text: String) -> Result<String> {
    let lab = lab.inner().clone();
    blocking(move || {
        // O personagem que a pessoa traz é dela, mesmo quando ela está vendo o de exemplo.
        let name = share::import(lab.home(), &text)?;
        Settings { build: Some(name.clone()), ..Settings::load(lab.home()) }.save(lab.home())?;
        Ok(name)
    })
    .await
}

/// Lê o build de outra pessoa sem guardar, para quem usa confirmar.
#[tauri::command]
pub(crate) async fn read_reference(lab: Shared<'_>, source: Source) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let source = source.fetched()?;
        let builds = library::preview(&lab.root(), &source)?;
        Ok(json!({ "builds": builds, "text": source.text, "link": source.link }))
    })
    .await
}

/// Guarda o build de outra pessoa; o personagem em uso continua o mesmo.
#[tauri::command]
pub(crate) async fn save_reference(lab: Shared<'_>, source: Source, into: Option<String>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let saved = library::save(&lab.root(), &source, into.as_deref())?;
        lab.forget_snapshots();
        Ok(json!(saved))
    })
    .await
}

#[tauri::command]
pub(crate) async fn remove_reference(lab: Shared<'_>, id: String) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || {
        library::remove(&lab.root(), &id)?;
        lab.forget_snapshots();
        Ok(())
    })
    .await
}

#[tauri::command]
pub(crate) async fn restore_reference(lab: Shared<'_>, id: String) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || {
        library::restore(&lab.root(), &id)?;
        lab.forget_snapshots();
        Ok(())
    })
    .await
}

/// O que mudou numa referência desde uma versão antiga ou desde a última.
#[tauri::command]
pub(crate) async fn reference_changes(lab: Shared<'_>, id: String, version: Option<u64>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || Ok(library::changes(&lab.root(), &id, version)?)).await
}

/// O caminho da árvore do personagem até a de um build guardado; a tela mede cada etapa com `calc`.
#[tauri::command]
pub(crate) async fn respec_plan(lab: Shared<'_>, id: String, stage: Option<String>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || Ok(respec::plan(&mut lab.tools(), &id, stage.as_deref())?)).await
}

/// Versões do personagem em uso, da mais antiga para a mais nova.
#[tauri::command]
pub(crate) async fn history_list(lab: Shared<'_>) -> Result<Vec<Value>> {
    let lab = lab.inner().clone();
    blocking(move || Ok(history::list(&lab.root())?)).await
}

/// Mede uma versão antiga e devolve tudo sobre ela.
#[tauri::command]
pub(crate) async fn history_version(lab: Shared<'_>, at: u64) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || Ok(history::open(&mut lab.tools(), at)?)).await
}

#[tauri::command]
pub(crate) async fn history_compare(lab: Shared<'_>, from: u64, to: u64) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || Ok(history::compare(&mut lab.tools(), from, to)?)).await
}

#[tauri::command]
pub(crate) async fn build_code(lab: Shared<'_>) -> Result<String> {
    let lab = lab.inner().clone();
    blocking(move || Ok(share::export_code(&lab.root())?)).await
}

/// Puts the build in use in Path of Building and opens it, when it is installed in the usual folder.
#[tauri::command]
pub(crate) async fn send_to_pob(lab: Shared<'_>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        lab.only_real()?;
        let name = share::send_to_pob(&lab.root())?;
        Ok(json!({ "name": name, "opened": start_pob() }))
    })
    .await
}

#[cfg(target_os = "linux")]
fn start_pob() -> bool {
    // Aberto pelo menu do sistema, o app pode não ter no PATH os programas da pessoa.
    let own = dirs::executable_dir().map(|dir| dir.join(POB_PROGRAM)).filter(|path| path.is_file());
    std::process::Command::new(own.unwrap_or_else(|| POB_PROGRAM.into())).arg("poe2").spawn().is_ok()
}

#[cfg(not(target_os = "linux"))]
fn start_pob() -> bool {
    let program = dirs::config_dir().map(|dir| dir.join(POB_PROGRAM)).filter(|path| path.is_file());
    program.is_some_and(|path| tauri_plugin_opener::open_path(path, None::<&str>).is_ok())
}

/// Opens Path of Building as it is; false when it is not in the usual folder.
#[tauri::command]
pub(crate) async fn open_pob() -> Result<bool> {
    blocking(|| Ok(start_pob())).await
}

/// Changes the character in use; true when its saved measurements are already on the screen files.
#[tauri::command]
pub(crate) async fn use_build(lab: Shared<'_>, name: String) -> Result<bool> {
    let lab = lab.inner().clone();
    blocking(move || lab.use_build(&name)).await
}

/// Mostra o personagem de exemplo com este nome; sem nome, volta para os dados da pessoa.
#[tauri::command]
pub(crate) async fn use_example(lab: Shared<'_>, name: Option<String>) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || lab.use_example(name.as_deref())).await
}

/// What the log of the game says about the character in use; reads nothing before the player allows it.
#[tauri::command]
pub(crate) async fn game_check(lab: Shared<'_>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || lab.check_game()).await
}

#[tauri::command]
pub(crate) async fn game_allow(lab: Shared<'_>, allowed: bool) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || {
        lab.only_real()?;
        Ok(lab.game_log().allow(allowed)?)
    })
    .await
}

#[tauri::command]
pub(crate) async fn game_forget(lab: Shared<'_>) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || lab.forget_game()).await
}

/// O que está guardado de cada morte, depois do golpe que a tela manda guardar.
#[tauri::command]
pub(crate) async fn deaths(lab: Shared<'_>, recap: Option<deaths::Recap>) -> Result<BTreeMap<String, deaths::Record>> {
    let lab = lab.inner().clone();
    blocking(move || Ok(deaths::open(&lab.root(), recap)?)).await
}

/// Mede a morte mais nova, ou devolve o que já foi medido.
#[tauri::command]
pub(crate) async fn measure_death(lab: Shared<'_>) -> Result<Option<deaths::Record>> {
    let lab = lab.inner().clone();
    blocking(move || lab.measure_death()).await
}

#[tauri::command]
pub(crate) async fn game_folder(lab: Shared<'_>, path: String) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || Ok(lab.game_log().choose(&path)?)).await
}

/// Ties the character of the game to the build in use; an empty name says that it is none of the known ones.
#[tauri::command]
pub(crate) async fn game_claim(lab: Shared<'_>, name: Option<String>) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || {
        let build = lab.active_name()?;
        Ok(lab.game_log().claim(&build, name.as_deref())?)
    })
    .await
}

/// Eventos guardados do log, para montar as sessões, e se o jogo está aberto quando dá para saber.
#[tauri::command]
pub(crate) async fn game_events(lab: Shared<'_>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let mut told = lab.game_log().events()?;
        told["playing"] = json!(native::game_running());
        Ok(told)
    })
    .await
}

/// O livro-caixa, depois da mudança quando a tela pede uma.
#[tauri::command]
pub(crate) async fn ledger(lab: Shared<'_>, change: Option<ledger::Change>) -> Result<ledger::Ledger> {
    let lab = lab.inner().clone();
    blocking(move || Ok(ledger::open(&lab.root(), change)?)).await
}

/// As etiquetas dos itens da tela e das pilhas, depois da mudança quando a tela pede uma.
#[tauri::command]
pub(crate) async fn item_tags(lab: Shared<'_>, items: Vec<item_tags::Piece>, change: Option<item_tags::Change>) -> Result<item_tags::View> {
    let lab = lab.inner().clone();
    blocking(move || Ok(item_tags::open(&lab.root(), &items, change)?)).await
}

/// A rota fixada depois do que a pessoa pediu no cartão, e onde o item está nela.
#[tauri::command]
pub(crate) async fn pinned_route(lab: Shared<'_>, text: String, item: Value, change: pin::Change) -> Result<pin::View> {
    let lab = lab.inner().clone();
    blocking(move || Ok(pin::open(&lab.root(), &text, &item, Some(change))?)).await
}

/// A lista de desejos, depois da mudança quando a tela pede uma.
#[tauri::command]
pub(crate) async fn wishlist(lab: Shared<'_>, change: Option<wishlist::Change>) -> Result<wishlist::View> {
    let lab = lab.inner().clone();
    blocking(move || Ok(wishlist::open(&lab.root(), change)?)).await
}

/// Os patches guardados e o que eles tocam, depois da mudança quando a tela pede uma.
#[tauri::command]
pub(crate) async fn patch_notes(lab: Shared<'_>, change: Option<patch_notes::Change>) -> Result<patch_notes::Board> {
    let lab = lab.inner().clone();
    blocking(move || Ok(patch_notes::open(&lab.root(), change)?)).await
}

/// Busca as notas de patch, no máximo uma vez por dia sem a pessoa pedir, e diz quais são novas; nada quando não buscou.
#[tauri::command]
pub(crate) async fn check_patches(lab: Shared<'_>, asked: bool) -> Result<Option<Vec<String>>> {
    let lab = lab.inner().clone();
    blocking(move || Ok(patch_feed::refresh(&lab.root(), asked)?)).await
}

/// Lê a legenda de um vídeo de craft e a deixa pronta para o assistente.
#[tauri::command]
pub(crate) async fn read_craft_video(lab: Shared<'_>, origin: craft_video::Origin) -> Result<craft_video::Preview> {
    let lab = lab.inner().clone();
    blocking(move || Ok(lab.captions.read(&lab.root(), &origin)?)).await
}

/// Cancela a leitura e apaga a legenda.
#[tauri::command]
pub(crate) async fn drop_craft_video(lab: Shared<'_>) -> Result<()> {
    let lab = lab.inner().clone();
    lab.captions.cancel();
    blocking(move || {
        craft_video::forget(&lab.root());
        Ok(())
    })
    .await
}

/// Confere de novo um guia que a pessoa corrigiu, sem guardar.
#[tauri::command]
pub(crate) async fn check_craft_guide(lab: Shared<'_>, guide: craft_guides::Guide) -> Result<craft_guides::Guide> {
    let lab = lab.inner().clone();
    blocking(move || Ok(craft_guides::check(&lab.root(), guide)?)).await
}

/// Os guias de craft da pessoa, depois da mudança quando a tela pede uma.
#[tauri::command]
pub(crate) async fn craft_guides(lab: Shared<'_>, change: Option<craft_guides::Change>) -> Result<Vec<craft_guides::Guide>> {
    let lab = lab.inner().clone();
    blocking(move || Ok(craft_guides::open(&lab.root(), change)?)).await
}

/// Os passos de craft do item do cartão ou, sem ele, de todos, depois da mudança quando há uma.
#[tauri::command]
pub(crate) async fn craft_history(
    lab: Shared<'_>,
    text: Option<String>,
    item: Option<Value>,
    change: Option<sequence::Change>,
) -> Result<sequence::View> {
    let lab = lab.inner().clone();
    blocking(move || lab.craft_history(text.as_deref().zip(item.as_ref()), change)).await
}

/// Onde a pessoa está, o que já pegou e as notas dela, depois da mudança quando a tela pede uma.
#[tauri::command]
pub(crate) async fn area_guide(lab: Shared<'_>, change: Option<area_guide::Change>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || lab.area_guide(change)).await
}

/// Nome de cada área pelo identificador do log, para procurar sem ler o log.
#[tauri::command]
pub(crate) async fn area_names(lab: Shared<'_>) -> Result<BTreeMap<String, String>> {
    let lab = lab.inner().clone();
    blocking(move || Ok(area_guide::names(&lab.root()))).await
}

/// O stash guardado, trocado antes quando a tela manda um.
#[tauri::command]
pub(crate) async fn stash(lab: Shared<'_>, new: Option<stash::Stash>) -> Result<stash::Stash> {
    let lab = lab.inner().clone();
    blocking(move || Ok(stash::open(&lab.root(), new)?)).await
}

/// Salva a planilha em Downloads e devolve o caminho.
#[tauri::command]
pub(crate) async fn export_ledger(text: String) -> Result<String> {
    blocking(move || {
        let missing = || CommandError::new("file_failed", "no downloads folder").with(json!({ "path": "Downloads" }));
        let dir = dirs::download_dir().filter(|dir| dir.is_dir()).or_else(dirs::home_dir).ok_or_else(missing)?;
        Ok(ledger::export(&dir, &text)?.to_string_lossy().into())
    })
    .await
}

/// Reads the stash tab in a picture that the player pasted, sent as the raw bytes of the file.
#[tauri::command]
pub(crate) async fn read_stash(lab: Shared<'_>, request: Request<'_>) -> Result<Value> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(CommandError::new("not_a_picture", "send the bytes of a picture"));
    };
    let (lab, bytes) = (lab.inner().clone(), bytes.clone());
    blocking(move || Ok(stash_tab::read_file(&lab.root(), &bytes)?)).await
}

#[tauri::command]
pub(crate) async fn recollect(app: AppHandle, lab: Shared<'_>) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || lab.collect(&app)).await
}

/// Builds, plans, agents and saved choices, for the settings screen and the first use.
#[tauri::command]
pub(crate) async fn choices(app: AppHandle, lab: Shared<'_>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let settings = Settings::load(&lab.root());
        let describe = |build: Build| {
            let (class, level) = lab.root().who(&build.name).unzip();
            json!({ "name": build.name, "modified": build.modified, "class": class, "level": level })
        };
        let builds: Vec<Value> = lab.root().builds().into_iter().map(describe).collect();
        Ok(json!({
            "captureKey": settings.capture_key(),
            "captureWorking": capture::is_working(&app, settings.capture_key()),
            "craftKey": settings.craft_key(),
            "craftWorking": capture::is_working(&app, settings.craft_key()),
            "tabKey": settings.tab_key(),
            "tabWorking": capture::is_working(&app, settings.tab_key()),
            "areaKey": settings.area_key(),
            "areaWorking": capture::is_working(&app, settings.area_key()),
            "presence": cfg!(windows),
            "settings": settings,
            "active": lab.root().active_build().ok().as_deref().and_then(build_name),
            "builds": builds,
            "plans": library::list(&lab.root()),
            "agents": exileway_assistant::installed(),
        }))
    })
    .await
}

/// Troca só os campos de `change`; o resto fica como está no arquivo.
#[tauri::command]
pub(crate) async fn choose(app: AppHandle, lab: Shared<'_>, change: Map<String, Value>) -> Result<()> {
    let lab = lab.inner().clone();
    let old = Settings::load(&lab.root());
    let settings = old.with(change)?;
    let keys = [settings.capture_key(), settings.craft_key(), settings.tab_key(), settings.area_key()];
    if let Some(repeated) = (1..keys.len()).find(|i| !keys[*i].is_empty() && keys[..*i].contains(&keys[*i])) {
        let key = keys[repeated];
        return Err(CommandError::new("shortcut_repeated", "each action needs its own shortcut").with(json!({ "key": key })));
    }
    capture::replace_shortcut(&app, old.capture_key(), settings.capture_key())?;
    capture::replace_shortcut(&app, old.craft_key(), settings.craft_key())?;
    capture::replace_shortcut(&app, old.tab_key(), settings.tab_key())?;
    capture::replace_shortcut(&app, old.area_key(), settings.area_key())?;
    presence::apply(&app, &old, &settings)?;
    if old.plan != settings.plan {
        lab.forget_snapshots();
    }
    let looks = |s: &Settings| (s.language, s.contrast, s.easy_font, s.text_size());
    let restyled = looks(&old) != looks(&settings);
    blocking(move || {
        settings.save(&lab.root())?;
        if lab.root().is_example() {
            let Settings { build, plan, main_skills, other_builds, .. } = Settings::load(lab.home());
            Settings { build, plan, main_skills, other_builds, ..settings.clone() }.save(lab.home())?;
        }
        if restyled {
            look::apply(&app, &settings);
        }
        if settings.other_builds.is_empty() {
            lab.close_others(lab.next_turn());
        }
        Ok(())
    })
    .await
}

#[tauri::command]
#[expect(clippy::too_many_arguments, reason = "um para cada campo do comando")]
pub(crate) async fn ask(
    app: AppHandle,
    lab: Shared<'_>,
    agent: String,
    text: String,
    effort: Effort,
    model: Option<String>,
    session: Option<String>,
    scope: Option<Scope>,
) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || lab.ask(&app, &agent, &text, effort, model.as_deref(), session.as_deref(), scope.unwrap_or_default())).await
}

#[tauri::command]
pub(crate) fn stop_answer(lab: Shared<'_>) {
    lab.stop_answer();
}

// The files packed in the app are the ones of the day it was built; the collected ones are on disk.
async fn read_ui_file(lab: Shared<'_>, file: fn(&Root) -> PathBuf) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let path = file(&lab.root());
        if !path.exists() {
            return Ok(Value::Null);
        }
        let failed = |code: &str, e: &dyn std::fmt::Display| CommandError::new(code, e).with(json!({ "path": path }));
        let bytes = fs::read(&path).map_err(|e| failed("file_failed", &e))?;
        serde_json::from_slice(&bytes).map_err(|e| failed("file_invalid", &e))
    })
    .await
}

#[tauri::command]
pub(crate) async fn character(lab: Shared<'_>) -> Result<Value> {
    read_ui_file(lab, Root::measurements).await
}

#[tauri::command]
pub(crate) async fn tree(lab: Shared<'_>) -> Result<Value> {
    read_ui_file(lab, |root| root.ui().join("tree.json")).await
}

fn https_only(url: &str) -> Result<Url> {
    let parsed = Url::parse(url).ok().filter(|u| u.scheme() == "https" && u.has_host());
    parsed.ok_or_else(|| CommandError::new("link_refused", "only https links are opened"))
}

#[tauri::command]
pub(crate) async fn open_link(url: String) -> Result<()> {
    let url = https_only(&url)?;
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>).map_err(|e| CommandError::new("link_failed", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_https_links_open() {
        assert_eq!(https_only("https://mobalytics.gg/poe-2").unwrap().as_str(), "https://mobalytics.gg/poe-2");
        for bad in ["javascript:alert(1)", "http://x.com", "file:///c:/windows", "https:", "ms-settings:", "", "https"] {
            assert!(https_only(bad).is_err(), "{bad}");
        }
    }
}
