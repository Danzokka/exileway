//! Builds that arrive as a Path of Building code or link, and the way back to Path of Building.

use crate::root::{saved_builds, write_atomic};
use crate::{Error, Result, Root};
use base64::alphabet::URL_SAFE;
use base64::engine::{DecodePaddingMode, GeneralPurpose, GeneralPurposeConfig};
use base64::Engine;
use exileway_pob::{is_whole, read_build, Character};
use flate2::read::ZlibDecoder;
use flate2::write::ZlibEncoder;
use flate2::Compression;
use std::fs;
use std::io::{Read, Write};
use std::path::Path;
use std::time::Duration;

const MAX_BYTES: u64 = 8 * 1024 * 1024;
const MAX_CLASS: usize = 40;
const TIMEOUT: Duration = Duration::from_secs(15);
const ROOT_TAG: &str = "<PathOfBuilding2";
const CODE: GeneralPurpose =
    GeneralPurpose::new(&URL_SAFE, GeneralPurposeConfig::new().with_decode_padding_mode(DecodePaddingMode::Indifferent));
/// Address of a shared build and where its code is, the same ones that Path of Building imports from.
const SITES: [(&str, &str, &str); 5] = [
    ("maxroll.gg/poe2/pob/", "https://maxroll.gg/poe2/api/pob/", ""),
    ("pob.codes/b/", "https://api.pob.codes/", "/raw"),
    ("pobb.in/", "https://pobb.in/pob/", ""),
    ("poe.ninja/poe2/pob/", "https://poe.ninja/poe2/pob/raw/", ""),
    ("poe2db.tw/pob/", "https://poe2db.tw/pob/", "/raw"),
];

/// Saves the build behind a code, a link or the XML itself, and returns its name.
///
/// # Errors
///
/// Fails when the text is not a Path of Exile 2 build, the site does not answer or the file cannot be written.
pub fn import(root: &Root, text: &str) -> Result<String> {
    let xml = read(text)?;
    let character = Character::from_xml(&xml)?;
    let who = who(&character);
    let folder = root.local_builds();
    fs::create_dir_all(&folder).map_err(Error::file(&folder))?;
    let folders: Vec<_> = saved_builds().chain([folder.clone()]).collect();
    let name = free_name(&format!("{} {}", file_safe(who), character.level), &xml, &folders);
    write_atomic(&folder.join(format!("{name}.xml")), xml.as_bytes())?;
    Ok(name)
}

/// O XML por trás de um código ou link, ou o próprio XML.
pub(crate) fn read(text: &str) -> Result<String> {
    let text = text.trim();
    let xml = if text.starts_with('<') {
        text.to_string()
    } else if let Some(address) = link(text)? {
        let found = download(&address)?;
        if found.trim_start().starts_with('<') {
            found
        } else {
            decode(found.trim())?
        }
    } else {
        decode(text)?
    };
    if xml.contains(ROOT_TAG) && is_whole(&xml) {
        Ok(xml)
    } else {
        Err(Error::NotABuild)
    }
}

/// A ascendência, ou a classe de quem não tem uma.
pub(crate) fn who(character: &Character) -> &str {
    match character.ascendancy.as_str() {
        "" | "None" => &character.class,
        ascendancy => ascendancy,
    }
}

/// The code of the build in use, as Path of Building imports it.
///
/// # Errors
///
/// Fails when there is no build or it cannot be read.
pub fn export_code(root: &Root) -> Result<String> {
    let build = root.active_build()?;
    encode(read_build(&build)?.as_bytes()).map_err(Error::file(&build))
}

/// Puts the build in use in the folder of Path of Building, without replacing any other, and returns its name there.
///
/// # Errors
///
/// Fails when Path of Building never saved a build on this machine or the file cannot be written.
pub fn send_to_pob(root: &Root) -> Result<String> {
    let build = root.active_build()?;
    let xml = read_build(&build)?;
    let folder = saved_builds().find(|dir| dir.is_dir()).ok_or(Error::NoPobFolder)?;
    let name = free_name(&build.file_stem().unwrap_or_default().to_string_lossy(), &xml, &[&folder]);
    let target = folder.join(format!("{name}.xml"));
    if !target.exists() {
        write_atomic(&target, xml.as_bytes())?;
    }
    Ok(name)
}

/// The class comes from a stranger's file, so nothing in it may work as a path.
pub(crate) fn file_safe(class: &str) -> String {
    let kept: String = class.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, ' ' | '-')).take(MAX_CLASS).collect();
    match kept.trim() {
        "" => "Build".into(),
        name => name.into(),
    }
}

/// The wanted name, or the next free one when another build already has it.
fn free_name<P: AsRef<Path>>(wanted: &str, xml: &str, folders: &[P]) -> String {
    let fits = |name: &String| {
        folders.iter().all(|dir| {
            let file = dir.as_ref().join(format!("{name}.xml"));
            !file.exists() || fs::read_to_string(file).is_ok_and(|saved| saved == xml)
        })
    };
    let numbered = (2..).map(|n| format!("{wanted} ({n})"));
    [wanted.to_string()].into_iter().chain(numbered).find(fits).unwrap_or_else(|| wanted.into())
}

/// Where the code of a link is; nothing when the text is not a link.
fn link(text: &str) -> Result<Option<String>> {
    let Some(address) = text.strip_prefix("https://").or_else(|| text.strip_prefix("http://")) else { return Ok(None) };
    let address = address.strip_prefix("www.").unwrap_or(address);
    let found = SITES.iter().find_map(|(page, code, end)| {
        let id = address.strip_prefix(page)?.split(['?', '#']).next()?.trim_end_matches('/');
        let safe = !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '/' | ':'));
        safe.then(|| format!("{code}{id}{end}"))
    });
    found.map(Some).ok_or(Error::UnknownBuildLink)
}

fn download(address: &str) -> Result<String> {
    let failed = |e: ureq::Error| Error::DownloadFailed(e.to_string());
    let config = ureq::Agent::config_builder().timeout_global(Some(TIMEOUT)).user_agent("ExileWay").https_only(true).build();
    let mut answer = ureq::Agent::new_with_config(config).get(address).call().map_err(failed)?;
    answer.body_mut().with_config().limit(MAX_BYTES).read_to_string().map_err(failed)
}

fn decode(code: &str) -> Result<String> {
    let clean: String = code
        .chars()
        .filter(|c| !c.is_whitespace())
        .map(|c| match c {
            '+' => '-',
            '/' => '_',
            c => c,
        })
        .collect();
    let packed = CODE.decode(clean).map_err(|_| Error::NotABuild)?;
    let mut xml = String::new();
    ZlibDecoder::new(packed.as_slice()).take(MAX_BYTES).read_to_string(&mut xml).map_err(|_| Error::NotABuild)?;
    Ok(xml)
}

fn encode(xml: &[u8]) -> std::io::Result<String> {
    let mut packed = ZlibEncoder::new(Vec::new(), Compression::best());
    packed.write_all(xml)?;
    Ok(CODE.encode(packed.finish()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn code_round_trips() {
        let xml = "<PathOfBuilding2><Build level=\"88\"/></PathOfBuilding2>";
        let code = encode(xml.as_bytes()).unwrap();
        assert_eq!(decode(&code).unwrap(), xml);
        assert_eq!(decode(&format!(" {}\n", code.trim_end_matches('='))).unwrap(), xml);
        assert!(matches!(decode("hello there"), Err(Error::NotABuild)));
        assert!(read(&code).is_ok() && read(xml).is_ok());
        let cut = &xml[..xml.len() - 3];
        for half in [cut.to_string(), encode(cut.as_bytes()).unwrap()] {
            assert!(matches!(read(&half), Err(Error::NotABuild)));
        }
    }

    #[test]
    fn only_known_sites_are_read() {
        let at = |text| link(text).unwrap();
        assert_eq!(at("https://pobb.in/AbC_1-2").as_deref(), Some("https://pobb.in/pob/AbC_1-2"));
        assert_eq!(at("https://poe.ninja/poe2/pob/1f?x=1").as_deref(), Some("https://poe.ninja/poe2/pob/raw/1f"));
        assert_eq!(at("eNrtPWt"), None);
        for bad in
            ["https://poe.ninja/poe2/builds/x/character/me/Me", "https://pobb.in/", "https://pobb.in/a@evil.com", "http://localhost/"]
        {
            assert!(matches!(link(bad), Err(Error::UnknownBuildLink)), "{bad}");
        }
    }

    #[test]
    fn class_never_becomes_a_path() {
        assert_eq!(file_safe("Smith of Kitava"), "Smith of Kitava");
        assert_eq!(file_safe("../../Startup/x"), "Startupx");
        assert_eq!(file_safe(r"C:\Users\me"), "CUsersme");
        assert_eq!(file_safe("../.."), "Build");
        assert_eq!(file_safe(&"a".repeat(500)).len(), MAX_CLASS);
    }

    #[test]
    fn another_build_is_never_replaced() {
        let dir = std::env::temp_dir().join(format!("exileway-share-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("Monk 90.xml"), "old").unwrap();
        assert_eq!(free_name("Monk 90", "old", &[&dir]), "Monk 90");
        assert_eq!(free_name("Monk 90", "new", &[&dir]), "Monk 90 (2)");
        fs::remove_dir_all(dir).unwrap();
    }
}
