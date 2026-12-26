//! A loja da pessoa no site do trade: lê os anúncios dela sem login e deixa a tela Vendas se preencher.
//!
//! É o único lugar do app que fala com a API do trade, por decisão da pessoa que usa e desligado até ela confirmar; o risco está
//! em `openspec/changes/sales-history/design.md`. Nenhum cookie, login ou dado de quem compra passa por aqui.

mod compare;
mod reading;

pub use compare::Sold;

use crate::root::saved_builds;
use crate::sales::Sale;
use crate::{ledger, prices, Result, Root, Settings};
use compare::Reading;
use exileway_pob::Character;
use exileway_trade::shop::pause;
use exileway_trade::{percent_encode, DEFAULT_LEAGUE};
use reading::{gather, Call};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::cmp::Reverse;
use std::fs;
use std::sync::{Mutex, PoisonError};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const API: &str = "https://www.pathofexile.com/api/trade2";
const TIMEOUT: Duration = Duration::from_secs(20);
const MAX_BYTES: u64 = 4 << 20;
const MINUTE: u64 = 60_000;
/// Entre duas leituras de uma loja com itens.
const EVERY: u64 = 15 * MINUTE;
/// Uma loja maior espera mais, para não passar da parte do limite que o app se permite.
const LIGHT: u64 = 150;
/// Entre duas leituras de uma loja vazia.
const EVERY_EMPTY: u64 = 60 * MINUTE;
/// Nem o botão Atualizar pergunta duas vezes seguidas.
const GAP: u64 = MINUTE;
/// Abrir e fechar o app não vira uma leitura por vez.
const OPEN_GAP: u64 = 5 * MINUTE;
/// Quanto esperar para acreditar que tudo saiu de uma vez.
const SECOND_LOOK: u64 = 10 * MINUTE;
/// Quanto esperar depois de um 429 sem prazo, de uma recusa e de uma resposta que o app não entende.
const AFTER_LIMIT: u64 = 60 * MINUTE;
const AFTER_REFUSAL: u64 = 6 * 60 * MINUTE;
const AFTER_STRANGE: u64 = 60 * MINUTE;
/// Uma espera maior que esta acaba a leitura em vez de segurá-la.
const LONGEST_WAIT: u64 = 5 * MINUTE;
/// Entre dois pedidos quando o site não diz o limite.
const UNTOLD_WAIT: u64 = 5000;
/// Preço de moeda mais velho que isto não vale para a venda de agora.
const FRESH_PRICES: u64 = 24 * 3600;

/// Como acabou a última leitura.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum State {
    /// Todos os anúncios foram vistos.
    Complete,
    /// Só uma parte: nada saiu da loja por causa dela.
    Partial,
    /// O site não respondeu.
    Offline,
    /// O site pediu para esperar.
    Limited,
    /// O site recusou o app.
    Refused,
    /// A resposta não tem a forma que o app conhece.
    Strange,
}

/// A última leitura da loja.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Shop {
    /// Conta lida.
    pub account: String,
    /// Liga lida.
    pub league: String,
    /// Última tentativa, em milissegundos desde 1970.
    pub tried: u64,
    /// Última leitura completa desta conta nesta liga.
    pub read: Option<u64>,
    /// Como a tentativa acabou.
    pub state: State,
    /// Quantos anúncios o site disse que existem.
    pub total: u64,
    /// Quantos foram lidos.
    pub seen: u64,
    /// Quantos dos lidos ficam de fora: sem preço, com preço quebrado ou em moeda que o app não conhece.
    pub unpriced: u64,
    /// Antes desta hora o app não pergunta de novo sozinho.
    pub until: Option<u64>,
}

/// Por que uma leitura parou.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Stop {
    Offline,
    /// Até quando, em milissegundos desde 1970.
    Limited(u64),
    Refused,
    Strange,
    /// A pessoa desligou ou trocou a conta no meio.
    Off,
}

/// Quem pede a leitura.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Asked {
    /// O app abriu.
    Opening,
    /// O relógio.
    Clock,
    /// A pessoa.
    Button,
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |t| t.as_millis() as u64)
}

/// Se está na hora de ler a loja `account` em `league`, com `open` itens à venda acompanhados.
fn is_due(asked: Asked, now: u64, last: Option<&Shop>, account: &str, league: &str, open: usize) -> bool {
    let Some(last) = last else { return true };
    // Um relógio que voltou não pode parar as leituras.
    let since = now.checked_sub(last.tried).unwrap_or(u64::MAX);
    let held = last.until.is_some_and(|until| now < until && since != u64::MAX);
    if since < GAP {
        return false;
    }
    if held {
        return asked == Asked::Button && last.state != State::Limited;
    }
    let same = last.account == account && last.league == league;
    let every = if open == 0 && last.total == 0 && last.state == State::Complete {
        EVERY_EMPTY
    } else {
        EVERY * last.total.div_ceil(LIGHT).clamp(1, 4)
    };
    match asked {
        Asked::Button => true,
        Asked::Opening => !same || since >= OPEN_GAP,
        Asked::Clock => !same || since >= every,
    }
}

/// Lê a loja, se estiver ligada e na hora, e devolve o que foi vendido; nada quando não leu.
///
/// Pode levar minutos numa loja grande, porque respeita o ritmo do site.
///
/// # Errors
///
/// Falha sem personagem ou quando o livro-caixa não pode ser lido ou gravado; o site fora do ar fica em [`Shop::state`].
pub fn update(root: &Root, asked: Asked) -> Result<Option<Vec<Sold>>> {
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    // O personagem de exemplo é inventado, e não tem loja.
    let Some(account) = Settings::load(root).shop().map(str::to_string).filter(|_| !root.is_example()) else { return Ok(None) };
    // O site não liga para maiúsculas, e a mesma conta não pode virar duas.
    let key = account.to_lowercase();
    let league = Character::load(&root.active_build()?)?.league.unwrap_or_else(|| DEFAULT_LEAGUE.into());
    // Um livro-caixa ilegível para aqui, antes de perguntar ao site.
    let known = ledger::open(root, None)?;
    let is_followed = |s: &&Sale| s.end.is_none() && s.league == league && s.shop.as_ref().is_some_and(|shop| shop.account == key);
    if !is_due(asked, now(), known.shop.as_ref(), &key, &league, known.sales.iter().filter(is_followed).count()) {
        return Ok(None);
    }
    let still_on = || Settings::load(root).shop() == Some(&account);
    let mut site = Site::new(&league);
    let got = gather(&account, &mut |call| if still_on() { site.ask(call) } else { Err(Stop::Off) });
    if got.stop == Some(Stop::Off) || !still_on() {
        return Ok(None);
    }
    let at = now();
    let mut shop = Shop {
        read: known.shop.filter(|old| old.account == key && old.league == league).and_then(|old| old.read),
        account: key.clone(),
        league: league.clone(),
        tried: at,
        state: if got.complete { State::Complete } else { State::Partial },
        total: got.total as u64,
        seen: got.items.len() as u64,
        unpriced: got.items.iter().filter(|item| item.price.is_none()).count() as u64,
        until: None,
    };
    if got.complete {
        shop.read = Some(at);
    }
    if let Some(stop) = got.stop {
        (shop.state, shop.until) = match stop {
            Stop::Offline | Stop::Off => (State::Offline, None),
            Stop::Limited(until) => (State::Limited, Some(until)),
            Stop::Refused => (State::Refused, Some(at + AFTER_REFUSAL)),
            Stop::Strange => (State::Strange, Some(at + AFTER_STRANGE)),
        };
    }
    // Fora do turno do livro-caixa, porque pode esperar a rede.
    let prices = got.complete.then(|| prices::load(root, &league)).flatten().filter(|p| (at / 1000).saturating_sub(p.at) < FRESH_PRICES);
    let divine = |coin: &str| if coin == "Divine Orb" { Some(1.0) } else { prices.as_ref()?.divine.get(coin).copied() };
    let reading = Reading { account: key, league, at, complete: got.complete, items: got.items };
    let (_, sold) = ledger::edit(root, |ledger| {
        ledger.shop = Some(shop);
        ledger.compare(reading, divine)
    })?;
    Ok(Some(sold))
}

/// A conexão com o site durante uma leitura.
struct Site {
    agent: ureq::Agent,
    league: String,
    /// Quando a próxima pergunta e os próximos detalhes podem sair; cada um tem o seu limite.
    ready: [u64; 2],
}

impl Site {
    fn new(league: &str) -> Self {
        // Sem a função de cookies do ureq, o que o site tenta gravar é ignorado.
        let config = ureq::Agent::config_builder()
            .timeout_global(Some(TIMEOUT))
            .user_agent("ExileWay")
            .https_only(true)
            .max_redirects(0)
            .http_status_as_error(false)
            .build();
        Site { agent: ureq::Agent::new_with_config(config), league: percent_encode(league), ready: [0; 2] }
    }

    fn ask(&mut self, call: Call<'_>) -> std::result::Result<Value, Stop> {
        let ready = &mut self.ready[usize::from(matches!(call, Call::Details { .. }))];
        let wait = ready.saturating_sub(now());
        if wait > LONGEST_WAIT {
            return Err(Stop::Limited(*ready));
        }
        thread::sleep(Duration::from_millis(wait));
        let answer = match call {
            Call::Search(body) => self
                .agent
                .post(format!("{API}/search/poe2/{}", self.league))
                .header("Content-Type", "application/json")
                .send(body.to_string()),
            Call::Details { query, ids } => {
                self.agent.get(format!("{API}/fetch/{}", ids.join(","))).query("query", query).query("realm", "poe2").call()
            }
        };
        let mut answer = answer.map_err(|_| Stop::Offline)?;
        let header = |name: &str| answer.headers().get(name).and_then(|value| value.to_str().ok());
        let rest = header("x-rate-limit-ip").zip(header("x-rate-limit-ip-state")).and_then(|(limits, state)| pause(limits, state));
        *ready = now() + rest.map_or(UNTOLD_WAIT, |seconds| seconds.saturating_mul(1000));
        let retry = header("retry-after").and_then(|seconds| seconds.parse::<u64>().ok());
        refusal(answer.status().as_u16(), retry, now()).map_or(Ok(()), Err)?;
        let text = answer.body_mut().with_config().limit(MAX_BYTES).read_to_string().map_err(|_| Stop::Offline)?;
        serde_json::from_str(&text).map_err(|_| Stop::Strange)
    }
}

/// O que a recusa do site quer dizer; nada quando ele respondeu.
fn refusal(status: u16, retry: Option<u64>, now: u64) -> Option<Stop> {
    match status {
        200 => None,
        429 => Some(Stop::Limited(now + retry.map_or(AFTER_LIMIT, |seconds| seconds.saturating_mul(1000)).clamp(MINUTE, 24 * AFTER_LIMIT))),
        401 | 403 => Some(Stop::Refused),
        500..=599 => Some(Stop::Offline),
        _ => Some(Stop::Strange),
    }
}

/// A conta que o Path of Building usou por último, para a pessoa só confirmar.
pub fn suggested_account() -> Option<String> {
    let files = saved_builds().filter_map(|dir| Some(dir.parent()?.join("Settings.xml")));
    let mut dated: Vec<_> = files.filter_map(|file| Some((fs::metadata(&file).ok()?.modified().ok()?, file))).collect();
    dated.sort_by_key(|(date, _)| Reverse(*date));
    dated.iter().find_map(|(_, file)| account_in(&fs::read_to_string(file).ok()?))
}

/// Só este atributo sai daqui: o mesmo arquivo guarda as sessões e os tokens da pessoa.
fn account_in(settings: &str) -> Option<String> {
    let tag = settings.split_once("<Accounts ")?.1.split_once('>')?.0;
    let name = format!(" {tag}").split_once(" lastAccountName=\"")?.1.split_once('"')?.0.to_string();
    // Um nome com `&` viria escrito de outro jeito no arquivo, e nome de conta não tem isso.
    (!name.trim().is_empty() && name.len() <= 64 && !name.contains(['&', '<']) && !name.chars().any(char::is_control)).then_some(name)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ME: &str = "Example#0000";

    fn shop(state: State, total: u64, until: Option<u64>) -> Shop {
        let tried = 1000 * MINUTE;
        Shop { account: ME.into(), league: "Test".into(), tried, read: None, state, total, seen: total, unpriced: 0, until }
    }

    #[test]
    fn the_shop_is_read_when_it_is_time() {
        let due = |asked, minutes: u64, last: &Shop, open| is_due(asked, (1000 + minutes) * MINUTE, Some(last), ME, "Test", open);
        assert!(is_due(Asked::Clock, 0, None, ME, "Test", 0));
        let full = shop(State::Complete, 3, None);
        assert_eq!([14, 15].map(|m| due(Asked::Clock, m, &full, 3)), [false, true]);
        assert_eq!([4, 5].map(|m| due(Asked::Opening, m, &full, 3)), [false, true]);
        assert_eq!([0, 1].map(|m| due(Asked::Button, m, &full, 3)), [false, true]);
        // Vazia, a cada hora; mas se acabou de esvaziar, a segunda leitura não demora.
        let empty = shop(State::Complete, 0, None);
        assert_eq!([15, 60].map(|m| due(Asked::Clock, m, &empty, 0)), [false, true]);
        assert!(due(Asked::Clock, 15, &empty, 2));
        let huge = shop(State::Complete, 400, None);
        assert_eq!([30, 45].map(|m| due(Asked::Clock, m, &huge, 400)), [false, true]);
        assert!(is_due(Asked::Clock, 1002 * MINUTE, Some(&full), ME, "Other", 0));
        assert!(is_due(Asked::Clock, MINUTE, Some(&full), ME, "Test", 0));
    }

    #[test]
    fn a_refusal_is_respected_even_after_opening_again() {
        let until = Some(1060 * MINUTE);
        let due = |asked, state, minute: u64| is_due(asked, minute * MINUTE, Some(&shop(state, 3, until)), ME, "Test", 3);
        for state in [State::Limited, State::Refused, State::Strange] {
            assert!(!due(Asked::Clock, state, 1059) && !due(Asked::Opening, state, 1059) && due(Asked::Clock, state, 1060));
        }
        assert!(!due(Asked::Button, State::Limited, 1059) && due(Asked::Button, State::Refused, 1059));
    }

    #[test]
    fn each_refusal_has_its_wait() {
        assert_eq!(
            [200, 403, 400, 302, 503].map(|s| refusal(s, None, 0)),
            [None, Some(Stop::Refused), Some(Stop::Strange), Some(Stop::Strange), Some(Stop::Offline)]
        );
        assert_eq!(
            [Some(300), Some(1), None].map(|r| refusal(429, r, 7)),
            [300_000, MINUTE, AFTER_LIMIT].map(|ms| Some(Stop::Limited(7 + ms)))
        );
    }

    #[test]
    fn only_the_account_name_leaves_the_settings_of_path_of_building() {
        let file = |attributes: &str| {
            format!("<PathOfBuilding><Mode mode=\"LIST\"/><Accounts {attributes}><Account accountName=\"Other#1111\" sessionID=\"secret\"/></Accounts></PathOfBuilding>")
        };
        assert_eq!(account_in(&file("lastToken=\"secret\" lastAccountName=\"Example#0000\" lastRealm=\"PC\"")).as_deref(), Some(ME));
        assert_eq!(account_in(&file("lastAccountName=\"Example#0000\"")).as_deref(), Some(ME));
        for none in [file("lastToken=\"secret\""), file("lastAccountName=\"\""), String::new(), "<Accounts lastAccountName=\"half".into()] {
            assert_eq!(account_in(&none), None);
        }
    }

    #[test]
    fn nothing_is_asked_while_it_is_off() {
        let dir = std::env::temp_dir().join(format!("exileway-shop-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let root = Root::new(&dir);
        assert_eq!(update(&root, Asked::Button).unwrap(), None);
        // Só o nome, sem ligar, também não basta.
        Settings { shop_account: Some(ME.into()), ..Settings::default() }.save(&root).unwrap();
        assert_eq!(update(&root, Asked::Button).unwrap(), None);
        assert!(!dir.join("ledger.json").exists());
        fs::remove_dir_all(dir).unwrap();
    }
}
