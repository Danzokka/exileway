//! A legenda de um vídeo de craft, do link ou de um arquivo. O vídeo não é baixado, e o texto é de fora: nunca é obedecido.

use crate::craft_guides::Source;
use crate::root::{read_json, write_atomic};
use crate::{Error, Result, Root};
use exileway_pob::{find_program, quiet_command};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::process::{Child, Stdio};
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::Mutex;
use std::thread::sleep;
use std::time::{Duration, Instant};

const FOLDER: &str = "cache/craft-video";
const FILE: &str = "captions.json";
/// Só o executável: um `.cmd` passaria os argumentos pelo interpretador do Windows.
const PROGRAM: &[&str] = if cfg!(windows) { &["yt-dlp.exe"] } else { &["yt-dlp"] };
const TIMEOUT: Duration = Duration::from_secs(90);
const POLL: Duration = Duration::from_millis(100);
const MAX_BYTES: u64 = 8 * 1024 * 1024;
/// Umas cinco horas de fala.
const MAX_TEXT: usize = 300_000;
const MAX_LINK: usize = 500;
const MAX_REASON: usize = 240;
/// Falas mais próximas que isto viram um trecho só, para gastar menos com os minutos.
const PASSAGE_SECONDS: u32 = 15;

/// Por que a legenda não veio.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[expect(missing_docs, reason = "as mensagens já dizem tudo")]
pub enum Problem {
    #[error("yt-dlp is not installed on this computer")]
    NoProgram,
    #[error("not an https link of one video")]
    Link,
    #[error("the video has no captions")]
    NoCaptions,
    #[error("the captions are too long")]
    TooLong,
    #[error("the site took too long to answer")]
    Slow,
    #[error("the captions could not be read: {0}")]
    Failed(String),
    #[error("cancelled")]
    Cancelled,
    #[error("already reading another video")]
    Busy,
}

impl Problem {
    pub(crate) fn code(&self) -> &'static str {
        match self {
            Problem::NoProgram => "video_no_program",
            Problem::Link => "video_link",
            Problem::NoCaptions => "video_no_captions",
            Problem::TooLong => "video_too_long",
            Problem::Slow => "video_slow",
            Problem::Failed(_) => "video_failed",
            Problem::Cancelled => "video_cancelled",
            Problem::Busy => "video_busy",
        }
    }
}

/// De onde ler a legenda.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Origin {
    /// Link de um vídeo.
    Link {
        /// Endereço https.
        url: String,
    },
    /// Arquivo .vtt ou .srt que a pessoa escolheu.
    File {
        /// Nome dele.
        name: String,
        /// Conteúdo.
        text: String,
    },
}

/// Uma legenda lida, à espera do assistente.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct Captions {
    pub(crate) source: Source,
    /// Segundo em que cada trecho começa, e o texto.
    pub(crate) passages: Vec<(u32, String)>,
}

/// O que a pessoa vê antes de mandar a legenda ao assistente.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Preview {
    /// O vídeo.
    pub source: Source,
    /// Letras que vão para o assistente.
    pub characters: usize,
}

/// Aceita só o endereço https de um site, sem nada que um programa possa ler como opção.
pub(crate) fn link(url: &str) -> Result<&str> {
    let host = url.strip_prefix("https://").and_then(|rest| rest.split(['/', '?', '#']).next()).unwrap_or_default();
    let named = host.contains('.')
        && host.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '.'))
        && host.rsplit('.').next().is_some_and(|end| end.starts_with(|c: char| c.is_ascii_alphabetic()));
    let clean =
        url.len() <= MAX_LINK && !url.contains(|c: char| c.is_whitespace() || c.is_control() || matches!(c, '"' | '\'' | '\\' | '<' | '>'));
    if named && clean {
        Ok(url)
    } else {
        Err(Problem::Link.into())
    }
}

/// Pasta que some junto com o valor, a não ser que ele seja mantido.
#[derive(Debug)]
struct Temporary {
    path: PathBuf,
    kept: bool,
}

impl Temporary {
    fn create(path: PathBuf) -> Result<Self> {
        remove(&path);
        fs::create_dir_all(&path).map_err(Error::file(&path))?;
        Ok(Temporary { path, kept: false })
    }
}

impl Drop for Temporary {
    fn drop(&mut self) {
        if !self.kept {
            remove(&self.path);
        }
    }
}

fn remove(path: &Path) {
    // No Windows, os arquivos de um programa encerrado levam um instante para soltar.
    for _ in 0..5 {
        if fs::remove_dir_all(path).is_ok() || !path.exists() {
            return;
        }
        sleep(POLL);
    }
}

/// Apaga a legenda e o que mais sobrou, também de quando o app caiu no meio.
pub fn forget(root: &Root) {
    remove(&root.as_path().join(FOLDER));
}

/// A legenda à espera do assistente; nada quando não há.
pub(crate) fn kept(root: &Root) -> Result<Option<Captions>> {
    let file = root.as_path().join(FOLDER).join(FILE);
    file.exists().then(|| read_json(&file)).transpose()
}

/// A leitura em curso, uma de cada vez.
#[derive(Debug, Default)]
pub struct Reading {
    turn: Mutex<()>,
    cancelled: AtomicBool,
}

impl Reading {
    /// Para a leitura, se houver uma; quem lê apaga o que baixou.
    pub fn cancel(&self) {
        self.cancelled.store(true, SeqCst);
    }

    /// Lê a legenda e a deixa pronta para o assistente. O vídeo não é baixado.
    ///
    /// # Errors
    ///
    /// Falha quando o link não serve, falta o yt-dlp, não há legenda, ela é grande demais, o site não responde ou a pessoa cancela.
    pub fn read(&self, root: &Root, origin: &Origin) -> Result<Preview> {
        self.read_with(root, origin, || find_program(PROGRAM))
    }

    fn read_with(&self, root: &Root, origin: &Origin, program: impl FnOnce() -> Option<PathBuf>) -> Result<Preview> {
        let Ok(_turn) = self.turn.try_lock() else { return Err(Problem::Busy.into()) };
        self.cancelled.store(false, SeqCst);
        let mut folder = Temporary::create(root.as_path().join(FOLDER))?;
        let captions = match origin {
            Origin::Link { url } => {
                let url = link(url.trim())?;
                let program = program().ok_or(Problem::NoProgram)?;
                let work = Temporary::create(folder.path.join("work"))?;
                self.download(&program, url, &work.path)?
            }
            Origin::File { name, text } => {
                let title = name.rsplit_once('.').map_or(name.as_str(), |(title, _)| title);
                let source = Source { title: title.into(), captions: "file".into(), ..blank() };
                with_text(source, text)?
            }
        };
        write_atomic(&folder.path.join(FILE), json!(captions).to_string().as_bytes())?;
        if self.cancelled.load(SeqCst) {
            return Err(Problem::Cancelled.into());
        }
        folder.kept = true;
        Ok(Preview { characters: captions.passages.iter().map(|(_, text)| text.chars().count()).sum(), source: captions.source })
    }

    fn download(&self, program: &Path, url: &str, folder: &Path) -> Result<Captions> {
        let until = Instant::now() + TIMEOUT;
        let common = ["--ignore-config", "--no-cache-dir", "--skip-download", "--socket-timeout", "15", "--retries", "1"];
        // Sem o extrator genérico, só sites de vídeo conhecidos são abertos.
        let one =
            ["--no-playlist", "--playlist-items", "1", "--flat-playlist", "--use-extractors", "default,-generic", "--dump-single-json"];
        let about: Vec<&str> = common.into_iter().chain(one).chain(["--", url]).collect();
        self.run(program, &about, folder, "info.json", until)?;
        let info: Value = read_json(&folder.join("info.json")).map_err(|_| Problem::Failed("unreadable answer".into()))?;
        if info["_type"].as_str().is_some_and(|kind| kind != "video") {
            return Err(Problem::Link.into());
        }
        let (language, kind) = choose(&info).ok_or(Problem::NoCaptions)?;
        let wanted = format!("^{}$", regex::escape(language));
        let get = [
            "--max-filesize",
            "8M",
            "--sub-format",
            "vtt",
            "--no-progress",
            "--output",
            "captions.%(ext)s",
            "--load-info-json",
            "info.json",
        ];
        let which = if kind == "auto" { "--write-auto-subs" } else { "--write-subs" };
        let captions: Vec<&str> = common.into_iter().chain(get).chain([which, "--sub-langs", &wanted]).collect();
        self.run(program, &captions, folder, "output.txt", until)?;
        let files = fs::read_dir(folder).map_err(Error::file(folder))?.flatten().map(|entry| entry.path());
        let file = files.into_iter().find(|path| path.extension().is_some_and(|kind| kind == "vtt"));
        let file = file.ok_or_else(|| Problem::Failed(reason(folder)))?;
        let text = fs::read(&file).map_err(Error::file(&file))?;
        let field = |key: &str| info[key].as_str().unwrap_or_default().trim().to_string();
        let date = field("upload_date");
        let date =
            if date.len() == 8 && date.is_ascii() { format!("{}-{}-{}", &date[..4], &date[4..6], &date[6..]) } else { String::new() };
        let author = Some(field("channel")).filter(|name| !name.is_empty()).unwrap_or_else(|| field("uploader"));
        let page = field("webpage_url");
        let source = Source {
            title: field("title"),
            author,
            url: link(&page).unwrap_or(url).into(),
            date,
            language: language.trim_end_matches("-orig").into(),
            captions: kind.into(),
            duration: info["duration"].as_f64().unwrap_or_default() as u32,
        };
        with_text(source, &String::from_utf8_lossy(&text))
    }

    /// Roda o programa na pasta, com a saída num arquivo dela, até o prazo, o tamanho máximo ou o cancelamento.
    fn run(&self, program: &Path, args: &[&str], folder: &Path, output: &str, until: Instant) -> Result<()> {
        let create = |name: &str| File::create(folder.join(name)).map_err(Error::file(folder));
        // O programa se descompacta na pasta temporária, que assim some junto mesmo quando ele é encerrado.
        let scratch = folder.join("tmp");
        fs::create_dir_all(&scratch).map_err(Error::file(&scratch))?;
        let mut command = quiet_command(program);
        command.args(args).current_dir(folder).envs(["TMPDIR", "TEMP", "TMP"].map(|key| (key, &scratch)));
        command.stdin(Stdio::null()).stdout(create(output)?).stderr(create("errors.txt")?);
        #[cfg(unix)]
        std::os::unix::process::CommandExt::process_group(&mut command, 0);
        let mut child = command.spawn().map_err(|e| Problem::Failed(e.to_string()))?;
        let problem = loop {
            match child.try_wait() {
                Ok(Some(status)) if status.success() && size(folder) <= MAX_BYTES => return Ok(()),
                Ok(Some(status)) => break if status.success() { Problem::TooLong } else { Problem::Failed(reason(folder)) },
                Err(e) => break Problem::Failed(e.to_string()),
                Ok(None) if self.cancelled.load(SeqCst) => break Problem::Cancelled,
                Ok(None) if Instant::now() > until => break Problem::Slow,
                Ok(None) if size(folder) > MAX_BYTES => break Problem::TooLong,
                Ok(None) => sleep(POLL),
            }
        };
        stop(&mut child);
        Err(problem.into())
    }
}

/// Encerra o programa e o que ele abriu: o yt-dlp empacotado roda num segundo processo.
fn stop(child: &mut Child) {
    if matches!(child.try_wait(), Ok(None)) {
        let id = child.id();
        let mut command = if cfg!(windows) { quiet_command("taskkill") } else { quiet_command("kill") };
        if cfg!(windows) {
            command.args(["/T", "/F", "/PID", &id.to_string()]);
        } else {
            command.args(["-KILL", "--", &format!("-{id}")]);
        }
        let _ = command.stdout(Stdio::null()).stderr(Stdio::null()).status();
        let _ = child.kill();
    }
    let _ = child.wait();
}

fn size(folder: &Path) -> u64 {
    fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|f| f.metadata().ok())
        .filter(fs::Metadata::is_file)
        .map(|m| m.len())
        .sum()
}

fn reason(folder: &Path) -> String {
    let log = fs::read(folder.join("errors.txt")).unwrap_or_default();
    let log = String::from_utf8_lossy(&log);
    let line = log.lines().rev().find_map(|line| line.strip_prefix("ERROR:")).unwrap_or("no reason given");
    line.trim().chars().take(MAX_REASON).collect()
}

/// A legenda no idioma do vídeo. Uma tradução troca os nomes das moedas, então só serve quando não há outra.
fn choose(info: &Value) -> Option<(&str, &'static str)> {
    let names = |kind: &str| info[kind].as_object().into_iter().flatten().map(|(name, _)| name.as_str()).filter(|n| *n != "live_chat");
    let spoken = info["language"].as_str().unwrap_or_default();
    let same = |name: &&str| !spoken.is_empty() && name.split('-').next() == spoken.split('-').next();
    let written = names("subtitles").find(same).or_else(|| names("subtitles").next().filter(|_| spoken.is_empty()));
    let auto = || {
        let only = Some(names("automatic_captions").count()).filter(|n| *n == 1).and_then(|_| names("automatic_captions").next());
        names("automatic_captions").find(|n| n.ends_with("-orig")).or_else(|| names("automatic_captions").find(|n| *n == spoken)).or(only)
    };
    let translated =
        || ["pt", "en"].iter().find_map(|l| names("subtitles").find(|n| n.starts_with(l))).or_else(|| names("subtitles").next());
    written.map(|n| (n, "author")).or_else(|| auto().map(|n| (n, "auto"))).or_else(|| translated().map(|n| (n, "translated")))
}

fn blank() -> Source {
    let empty = String::new;
    Source { title: empty(), author: empty(), url: empty(), date: empty(), language: empty(), captions: empty(), duration: 0 }
}

fn with_text(mut source: Source, text: &str) -> Result<Captions> {
    if text.len() as u64 > MAX_BYTES {
        return Err(Problem::TooLong.into());
    }
    let (passages, end) = passages(text);
    if passages.is_empty() {
        return Err(Problem::NoCaptions.into());
    }
    if passages.iter().map(|(_, text)| text.len()).sum::<usize>() > MAX_TEXT {
        return Err(Problem::TooLong.into());
    }
    if source.duration == 0 {
        source.duration = end;
    }
    Ok(Captions { source, passages })
}

/// Lê .vtt e .srt: os trechos e o segundo em que a última fala termina.
fn passages(text: &str) -> (Vec<(u32, String)>, u32) {
    let tag = regex::Regex::new(r"<[^>]*>|\{\\[^}]*\}").expect("fixed pattern");
    let (mut found, mut end): (Vec<(u32, String)>, u32) = (Vec::new(), 0);
    // A legenda automática repete a fala anterior em cada bloco.
    let (mut shown, mut now): (Vec<String>, Option<u32>) = (Vec::new(), None);
    let mut fresh: Vec<String> = Vec::new();
    for line in text.trim_start_matches('\u{feff}').lines() {
        if let Some((from, to)) = line.split_once("-->") {
            now = clock(from);
            end = end.max(clock(to).unwrap_or_default());
            shown = std::mem::take(&mut fresh);
            continue;
        }
        let Some(at) = now else { continue };
        if line.is_empty() {
            now = None;
            continue;
        }
        let line = tag.replace_all(line, "");
        let line = [("&nbsp;", " "), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", "\""), ("&#39;", "'"), ("&amp;", "&")]
            .iter()
            .fold(line.into_owned(), |line, (code, sign)| line.replace(code, sign));
        let line = line.split_whitespace().collect::<Vec<_>>().join(" ");
        if line.is_empty() {
            continue;
        }
        if !shown.contains(&line) {
            match found.last_mut().filter(|(start, _)| at >= *start && at - *start < PASSAGE_SECONDS) {
                Some((_, passage)) => {
                    passage.push(' ');
                    passage.push_str(&line);
                }
                None => found.push((at, line.clone())),
            }
        }
        fresh.push(line);
    }
    (found, end)
}

/// `01:02:03.400`, `02:03.400` ou `01:02:03,400` em segundos.
fn clock(text: &str) -> Option<u32> {
    let whole = text.split_whitespace().next()?.split(['.', ',']).next()?;
    whole.split(':').try_fold(0u32, |total, part| total.checked_mul(60)?.checked_add(part.parse().ok()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Escritas para o teste; nenhuma fala é de um vídeo de verdade.
    const ROLLING: &str = "WEBVTT\nKind: captions\n\n00:00:00.200 --> 00:00:02.000 align:start\n \nfirst<00:00:00.600><c> use</c><00:00:01.000><c> chaos</c>\n\n00:00:02.000 --> 00:00:02.010 align:start\nfirst use chaos\n \n\n00:00:02.010 --> 00:00:04.000\nfirst use chaos\nthen &amp; stop\n\n01:00:20.000 --> 01:00:21.500\nlast words\n";

    fn root(name: &str) -> Root {
        let dir = std::env::temp_dir().join(format!("exileway-craft-video-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Root::new(dir)
    }

    fn file(text: &str) -> Origin {
        Origin::File { name: "My craft.en.vtt".into(), text: text.into() }
    }

    fn code<T: std::fmt::Debug>(result: Result<T>) -> String {
        result.unwrap_err().code().to_string()
    }

    #[test]
    fn rolling_captions_are_read_once() {
        assert_eq!(passages(ROLLING), (vec![(0, "first use chaos then & stop".into()), (3620, "last words".into())], 3621));
        let srt = "1\r\n00:00:01,000 --> 00:00:03,000\r\n<i>one</i>\r\n\r\n2\r\n00:00:20,000 --> 00:00:22,900\r\ntwo\r\n";
        assert_eq!(passages(srt), (vec![(1, "one".into()), (20, "two".into())], 22));
    }

    #[test]
    fn only_https_links_of_a_site_pass() {
        assert!(link("https://www.youtube.com/watch?v=abc").is_ok());
        for bad in [
            "",
            "--exec=x",
            "http://a.com/v",
            "file:///etc/passwd",
            "https://",
            "https://localhost/v",
            "https://127.0.0.1/v",
            "https://a.com:80/v",
            "https://me@a.com/v",
            "https://a.com/v --exec x",
            "https://a.com/\nv",
            "ytsearch:chaos",
            "https://[::1]/v",
        ] {
            assert!(link(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn the_captions_in_the_spoken_language_come_first() {
        let pick = |info: Value| choose(&info).map(|(name, kind)| (name.to_string(), kind));
        let some = |name: &str, kind| Some((name.to_string(), kind));
        let auto = json!({ "ab": [], "en": [], "en-orig": [], "pt": [] });
        assert_eq!(
            pick(json!({ "language": "en", "subtitles": { "pt": [], "en-US": [] }, "automatic_captions": auto })),
            some("en-US", "author")
        );
        assert_eq!(pick(json!({ "language": "en", "subtitles": { "pt": [] }, "automatic_captions": auto })), some("en-orig", "auto"));
        assert_eq!(
            pick(json!({ "language": "ru", "subtitles": { "de": [], "en": [] }, "automatic_captions": {} })),
            some("en", "translated")
        );
        assert_eq!(pick(json!({ "subtitles": { "live_chat": [] }, "automatic_captions": { "ab": [], "pt": [] } })), None);
    }

    #[test]
    fn a_file_waits_for_the_assistant_and_leaves_when_asked() {
        let (root, reading) = (root("file"), Reading::default());
        let seen = reading.read(&root, &file(ROLLING)).unwrap();
        assert_eq!((seen.source.title.as_str(), seen.source.duration, seen.characters), ("My craft.en", 3621, 37));
        assert_eq!(kept(&root).unwrap().unwrap().passages.len(), 2);
        // Um vídeo sem legenda não deixa a anterior no lugar.
        assert_eq!(code(reading.read(&root, &file("WEBVTT\n\nNOTE nothing"))), "video_no_captions");
        assert!(!root.as_path().join(FOLDER).exists());
        reading.read(&root, &file(ROLLING)).unwrap();
        forget(&root);
        assert!(kept(&root).unwrap().is_none() && !root.as_path().join(FOLDER).exists());
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    /// Um programa inventado no lugar do yt-dlp, para não usar a rede.
    #[cfg(unix)]
    fn fake(root: &Root, script: &str) -> PathBuf {
        use std::os::unix::fs::PermissionsExt;
        let path = root.as_path().join("fake");
        fs::write(&path, format!("#!/bin/sh\necho \"$@\" >> \"{}/calls\"\n{script}\n", root.as_path().display())).unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
        path
    }

    #[test]
    #[cfg(unix)]
    fn a_link_brings_only_the_captions_and_leaves_nothing_else() {
        let (root, reading) = (root("link"), Reading::default());
        let origin = Origin::Link { url: "https://video.example/watch?v=1".into() };
        let read = |script: &str| {
            let program = fake(&root, script);
            reading.read_with(&root, &origin, || Some(program))
        };
        let info = r#"{"_type":"video","title":"T","channel":"Someone","duration":90.5,"upload_date":"20261220","language":"en","automatic_captions":{"en-orig":[]},"webpage_url":"https://video.example/watch?v=1"}"#;
        let good = format!("case \"$*\" in *--load-info-json*) printf '00:01.000 --> 00:02.000\\nhello\\n' > captions.en-orig.vtt; touch extra;; *) echo '{info}';; esac");
        let seen = read(&good).unwrap();
        let Source { author, date, language, captions, duration, .. } = seen.source;
        assert_eq!(
            (author.as_str(), date.as_str(), language.as_str(), captions.as_str(), duration),
            ("Someone", "2026-12-20", "en", "auto", 90)
        );
        let left: Vec<_> = fs::read_dir(root.as_path().join(FOLDER)).unwrap().flatten().map(|f| f.file_name()).collect();
        assert_eq!(left, [FILE]);
        let calls = fs::read_to_string(root.as_path().join("calls")).unwrap();
        assert!(calls.lines().all(|call| call.contains("--ignore-config") && call.contains("--skip-download")));
        assert!(calls.lines().next().unwrap().ends_with("-- https://video.example/watch?v=1"));

        assert_eq!(read("echo 'ERROR: [x] blocked' >&2; exit 1").unwrap_err().to_string(), "the captions could not be read: [x] blocked");
        assert_eq!(code(read(r#"echo '{"_type":"playlist"}'"#)), "video_link");
        assert_eq!(code(read(r#"echo '{"_type":"video","subtitles":{}}'"#)), "video_no_captions");
        assert_eq!(code(read("head -c 9000000 /dev/zero")), "video_too_long");
        assert_eq!(code(reading.read_with(&root, &origin, || None)), "video_no_program");
        assert!(!root.as_path().join(FOLDER).exists());
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    #[cfg(unix)]
    fn cancelling_stops_the_program_and_deletes_the_files() {
        let (root, reading) = (root("cancel"), Reading::default());
        // O segundo processo é o que o yt-dlp empacotado abre.
        let program = fake(&root, "touch started; sleep 60 & wait");
        let origin = Origin::Link { url: "https://video.example/watch?v=1".into() };
        let started = Instant::now();
        std::thread::scope(|s| {
            let answer = s.spawn(|| reading.read_with(&root, &origin, || Some(program)));
            while !root.as_path().join(FOLDER).join("work/started").exists() {
                assert!(started.elapsed() < Duration::from_secs(20));
                sleep(POLL);
            }
            assert_eq!(code(reading.read(&root, &file(ROLLING))), "video_busy");
            reading.cancel();
            assert_eq!(code(answer.join().unwrap()), "video_cancelled");
        });
        assert!(started.elapsed() < Duration::from_secs(30) && !root.as_path().join(FOLDER).exists());
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}
