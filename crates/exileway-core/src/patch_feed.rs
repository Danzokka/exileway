//! As notas de patch que o app traz sozinho da página pública do jogo, sem login, no máximo uma vez por dia.
//! A fonte, a data e o risco estão em openspec/changes/patch-alert/design.md.

use crate::root::{read_json, write_atomic};
use crate::{Error, Result, Root, Settings};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::ErrorKind;
use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const LIST: &str = "https://pathofexile2.com/internal-api/community/posts";
const PAGE: &str = "https://pathofexile2.com/community/post/";
const TIMEOUT: Duration = Duration::from_secs(30);
/// A lista com a versão 1.0.0 inteira tem menos de 1 MB.
const MAX_BYTES: u64 = 8 * 1024 * 1024;
// shortcut: uma página só; com mais de 40 notas desde a versão grande, as mais antigas não vêm na primeira vez.
const ASKED: &str = "40";
const MAX_KEPT: usize = 100;
const MAX_TITLE: usize = 120;
const HOUR: u64 = 3_600_000;
const DAY: u64 = 24 * HOUR;

/// Vale para o arquivo, que a tela marca como lido enquanto uma busca termina.
static TURN: Mutex<()> = Mutex::new(());

/// Por que a última busca não trouxe as notas.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Problem {
    /// O site não respondeu.
    Offline,
    /// O site recusou.
    Refused,
    /// A resposta não tem mais o formato conhecido.
    Changed,
}

/// Uma nota publicada pela GGG.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct Post {
    pub(crate) id: u64,
    pub(crate) title: String,
    /// Quando saiu, em milissegundos desde 1970.
    pub(crate) at: u64,
    pub(crate) text: String,
    pub(crate) read: bool,
}

impl Post {
    pub(crate) fn link(&self) -> String {
        format!("{PAGE}{}", self.id)
    }
}

/// O que já veio, da mais nova para a mais antiga, e como foi a última busca.
#[derive(Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub(crate) struct Feed {
    /// Última vez em que o site respondeu bem, em milissegundos desde 1970.
    pub(crate) checked: Option<u64>,
    tried: Option<u64>,
    pub(crate) problem: Option<Problem>,
    pub(crate) posts: Vec<Post>,
}

impl Feed {
    pub(crate) fn load(root: &Root) -> Result<Self> {
        match read_json(&file(root)) {
            // Nada aqui é da pessoa: um arquivo estragado só pede outra busca.
            Err(Error::InvalidFile { .. }) => Ok(Feed::default()),
            Err(Error::File { source, .. }) if source.kind() == ErrorKind::NotFound => Ok(Feed::default()),
            read => read,
        }
    }

    fn save(&self, root: &Root) -> Result<()> {
        let folder = root.as_path().join("cache");
        std::fs::create_dir_all(&folder).map_err(Error::file(&folder))?;
        write_atomic(&file(root), json!(self).to_string().as_bytes())
    }

    /// Sem rede ninguém foi incomodado, então dá para tentar antes; uma recusa espera o dia inteiro.
    fn is_due(&self, now: u64) -> bool {
        let wait = if self.problem == Some(Problem::Offline) { HOUR } else { DAY };
        // Um relógio que voltou no tempo não pode parar as buscas.
        !self.tried.and_then(|tried| now.checked_sub(tried)).is_some_and(|passed| passed < wait)
    }

    /// Junta o que chegou e devolve as notas novas; na primeira vez nenhuma é nova.
    fn merge(&mut self, came: Vec<Post>) -> Vec<String> {
        let first = self.checked.is_none();
        let mut fresh = Vec::new();
        for post in came {
            if let Some(known) = self.posts.iter_mut().find(|known| known.id == post.id) {
                *known = Post { read: known.read, ..post };
            } else {
                if !first {
                    fresh.push(post.id.to_string());
                }
                self.posts.push(Post { read: first, ..post });
            }
        }
        self.posts.sort_by_key(|post| std::cmp::Reverse((post.at, post.id)));
        self.posts.truncate(MAX_KEPT);
        fresh
    }
}

fn file(root: &Root) -> PathBuf {
    root.as_path().join("cache").join("patch-notes.json")
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |time| time.as_millis() as u64)
}

/// Busca as notas quando já passou um dia, ou quando a pessoa pede, e diz quais são novas. Nada quando não houve busca:
/// ainda não é hora, ou ela está desligada em Configurações. Uma busca que falha fica anotada para a tela.
///
/// # Errors
///
/// Falha quando o arquivo das notas não pode ser lido ou gravado.
pub fn refresh(root: &Root, asked: bool) -> Result<Option<Vec<String>>> {
    refresh_with(root, asked, now(), download)
}

fn refresh_with(root: &Root, asked: bool, now: u64, download: impl FnOnce() -> Result<Vec<u8>, Problem>) -> Result<Option<Vec<String>>> {
    if Settings::load(root).patch_notes_off {
        return Ok(None);
    }
    {
        let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
        let mut feed = Feed::load(root)?;
        if !asked && !feed.is_due(now) {
            return Ok(None);
        }
        // Antes do pedido: sem poder gravar, o app pediria de novo a cada checagem.
        feed.tried = Some(now);
        feed.save(root)?;
    }
    let came = download().and_then(|bytes| parse(&bytes));
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let mut feed = Feed::load(root)?;
    let fresh = match came {
        Ok((posts, whole)) => {
            let fresh = feed.merge(posts);
            feed.checked = Some(now);
            feed.problem = (!whole).then_some(Problem::Changed);
            fresh
        }
        Err(problem) => {
            feed.problem = Some(problem);
            Vec::new()
        }
    };
    feed.save(root)?;
    Ok(Some(fresh))
}

pub(crate) fn mark_read(root: &Root, id: &str) -> Result<()> {
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let mut feed = Feed::load(root)?;
    match feed.posts.iter_mut().find(|post| !post.read && post.id.to_string() == id) {
        Some(post) => post.read = true,
        None => return Ok(()),
    }
    feed.save(root)
}

fn download() -> Result<Vec<u8>, Problem> {
    let config = ureq::Agent::config_builder().timeout_global(Some(TIMEOUT)).user_agent("ExileWay").https_only(true).build();
    let request = ureq::Agent::new_with_config(config).get(LIST);
    let request = request.query("limit", ASKED).query("offset", "0").query("sort", "new").query("tags[]", "patch-notes");
    let mut answer = request.call().map_err(|error| problem(&error))?;
    answer.body_mut().with_config().limit(MAX_BYTES).read_to_vec().map_err(|error| problem(&error))
}

fn problem(error: &ureq::Error) -> Problem {
    match error {
        ureq::Error::StatusCode(404 | 410) | ureq::Error::BodyExceedsLimit(_) => Problem::Changed,
        ureq::Error::StatusCode(400..=499) => Problem::Refused,
        _ => Problem::Offline,
    }
}

/// As notas em inglês da resposta, e se todas vieram com o texto.
fn parse(bytes: &[u8]) -> Result<(Vec<Post>, bool), Problem> {
    let page: Value = serde_json::from_slice(bytes).map_err(|_| Problem::Changed)?;
    let rows = page["data"].as_array().ok_or(Problem::Changed)?;
    // Os nomes do Path of Building são em inglês.
    let english = |row: &&Value| row["locale"].as_str().is_none_or(|locale| locale.starts_with("en"));
    let rows: Vec<&Value> = rows.iter().filter(|row| row["type"] == "patch_notes").filter(english).collect();
    let posts: Vec<Post> = rows.iter().filter_map(|row| post(row)).collect();
    if posts.is_empty() {
        return Err(Problem::Changed);
    }
    let whole = posts.len() == rows.len();
    Ok((posts, whole))
}

fn post(row: &Value) -> Option<Post> {
    let title: String = row["title"].as_str()?.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(MAX_TITLE).collect();
    let text = plain_text(&row["content"]);
    (!title.is_empty() && !text.is_empty()).then_some(())?;
    Some(Post { id: row["id"].as_u64()?, title, at: milliseconds(row["createTime"].as_str()?)?, text, read: false })
}

/// O documento da página com um título, parágrafo ou item de lista por linha. Um tipo desconhecido vale pelo texto que tem.
fn plain_text(document: &Value) -> String {
    let mut text = String::new();
    write_node(document, false, &mut text);
    text.trim().into()
}

fn write_node(node: &Value, inline: bool, out: &mut String) {
    let kind = node["type"].as_str().unwrap_or_default();
    if !inline || kind == "hardBreak" {
        end_with(out, "\n");
    }
    out.push_str(node["text"].as_str().unwrap_or_default());
    let mut before = "";
    for child in node["content"].as_array().into_iter().flatten() {
        let next = child["type"].as_str().unwrap_or_default();
        // A linha vazia separa os assuntos: o trecho de um título vai até ela.
        if next == "heading" || (before, next) == ("paragraph", "paragraph") {
            end_with(out, "\n\n");
        }
        write_node(child, matches!(kind, "paragraph" | "heading") || next == "text", out);
        before = next;
    }
    if !inline {
        end_with(out, if kind.ends_with("List") { "\n\n" } else { "\n" });
    }
}

fn end_with(out: &mut String, breaks: &str) {
    while !out.is_empty() && !out.ends_with(breaks) {
        out.push('\n');
    }
}

/// Milissegundos desde 1970 de uma data ISO 8601.
// shortcut: o fuso é ignorado, porque a fonte responde em UTC; ler o fim da data se isso mudar.
fn milliseconds(date: &str) -> Option<u64> {
    let part = |from: usize, to: usize| date.get(from..to)?.parse::<u64>().ok();
    let (year, month, day) = (part(0, 4)?, part(5, 7)?, part(8, 10)?);
    let (hour, minute, second) = (part(11, 13)?, part(14, 16)?, part(17, 19)?);
    if year < 1970 || !(1..=12).contains(&month) || !(1..=31).contains(&day) || hour > 23 || minute > 59 || second > 60 {
        return None;
    }
    // O ano começa em março, para o dia bissexto ficar no fim.
    let (year, month) = if month > 2 { (year, month - 3) } else { (year - 1, month + 9) };
    let days = 365 * year + year / 4 - year / 100 + year / 400 + (153 * month + 2) / 5 + day - 1 - 719_468;
    Some((((days * 24 + hour) * 60 + minute) * 60 + second) * 1000)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn words(text: &str) -> Value {
        json!({ "type": "text", "text": text, "marks": [{ "type": "bold" }] })
    }

    fn block(kind: &str, content: &[Value]) -> Value {
        json!({ "type": kind, "attrs": { "textAlign": null }, "content": content })
    }

    fn row(id: u64, day: u32) -> Value {
        json!({ "id": id, "title": format!("9.9.{id} Hotfix"), "type": "patch_notes", "locale": "en_US",
            "createTime": format!("2026-01-{day:02}T00:00:00+00:00"), "content": block("doc", &[block("paragraph", &[words("Spark hums.")])]) })
    }

    fn page(rows: &[Value]) -> Vec<u8> {
        json!({ "data": rows, "meta": {} }).to_string().into_bytes()
    }

    #[test]
    fn the_document_becomes_one_line_for_each_block() {
        let item = |content: &[Value]| block("listItem", content);
        let paragraph = |text: &str| block("paragraph", &[words(text)]);
        let document = block(
            "doc",
            &[
                block("heading", &[words("Invented "), words("Changes")]),
                block(
                    "bulletList",
                    &[
                        item(&[paragraph("Spark:"), block("bulletList", &[item(&[paragraph("Now slower.")])])]),
                        item(&[block("paragraph", &[words("Uses "), block("strange", &[words("Ice Nova")]), words(" now.")])]),
                    ],
                ),
                paragraph("One."),
                block("paragraph", &[words("Two"), json!({ "type": "hardBreak" }), words("lines.")]),
                json!({ "type": "image", "attrs": { "src": "x" } }),
                block("mystery", &[paragraph("Kept.")]),
                json!({ "type": 7, "content": "odd" }),
                block("paragraph", &[]),
            ],
        );
        let expected = "Invented Changes\nSpark:\nNow slower.\n\nUses Ice Nova now.\n\nOne.\n\nTwo\nlines.\nKept.";
        assert_eq!(plain_text(&document), expected);
        assert_eq!(plain_text(&Value::Null), "");
    }

    #[test]
    fn dates_are_read_across_leap_days() {
        assert_eq!(milliseconds("1970-01-01T00:00:00+00:00"), Some(0));
        assert_eq!(milliseconds("2024-02-29T12:30:05+00:00"), Some(1_709_209_805_000));
        assert_eq!(milliseconds("2026-12-25T00:29:12Z"), Some(1_798_158_552_000));
        assert_eq!(milliseconds("yesterday"), None);
        assert_eq!(milliseconds("2026-13-25T00:29:12Z"), None);
    }

    #[test]
    fn an_unknown_answer_is_told_apart() {
        for answer in [&b"<html>"[..], b"{}", br#"{"data":[]}"#, br#"{"data":[{"id":1,"type":"patch_notes"}]}"#] {
            assert_eq!(parse(answer), Err(Problem::Changed));
        }
        let mut cut = row(2, 2);
        cut["content"] = Value::Null;
        let (posts, whole) = parse(&page(&[row(1, 1), cut])).unwrap();
        assert_eq!((posts.len(), whole), (1, false));
        assert_eq!(posts[0].link(), "https://pathofexile2.com/community/post/1");
        assert_eq!([403, 429, 404, 503].map(|code| problem(&ureq::Error::StatusCode(code))), {
            use Problem::{Changed, Offline, Refused};
            [Refused, Refused, Changed, Offline]
        });
    }

    #[test]
    fn asks_once_a_day_and_only_later_posts_are_new() {
        let folder = std::env::temp_dir().join(format!("exileway-feed-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        let root = Root::new(&folder);
        let never = || -> Result<Vec<u8>, Problem> { panic!("no request was due") };
        let start = 100 * DAY;

        assert_eq!(refresh_with(&root, false, start, || Ok(page(&[row(2, 2), row(1, 1)]))).unwrap(), Some(vec![]));
        assert!(Feed::load(&root).unwrap().posts.iter().all(|post| post.read));
        assert_eq!(refresh_with(&root, false, start + DAY - 1, never).unwrap(), None);

        let later = start + DAY;
        assert_eq!(refresh_with(&root, false, later, || Ok(page(&[row(3, 3), row(2, 2)]))).unwrap(), Some(vec!["3".into()]));
        let feed = Feed::load(&root).unwrap();
        assert_eq!(feed.posts.iter().map(|post| (post.id, post.read)).collect::<Vec<_>>(), [(3, false), (2, true), (1, true)]);
        assert_eq!(refresh_with(&root, true, later + 1, || Ok(page(&[row(3, 3)]))).unwrap(), Some(vec![]));
        mark_read(&root, "3").unwrap();
        assert!(Feed::load(&root).unwrap().posts[0].read);

        // Uma falha guarda o que já veio; sem rede tenta de novo em uma hora, e uma recusa espera um dia.
        refresh_with(&root, true, later + 2, || Err(Problem::Offline)).unwrap();
        let feed = Feed::load(&root).unwrap();
        assert_eq!((feed.posts.len(), feed.checked, feed.problem), (3, Some(later + 1), Some(Problem::Offline)));
        assert_eq!(refresh_with(&root, false, later + HOUR, never).unwrap(), None);
        refresh_with(&root, false, later + 2 + HOUR, || Err(Problem::Refused)).unwrap();
        assert_eq!(refresh_with(&root, false, later + DAY, never).unwrap(), None);

        Settings { patch_notes_off: true, ..Settings::default() }.save(&root).unwrap();
        assert_eq!(refresh_with(&root, true, later + 9 * DAY, never).unwrap(), None);
        fs::remove_dir_all(folder).unwrap();
    }
}
