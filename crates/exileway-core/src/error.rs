use serde_json::{json, Value};
use std::io;
use std::path::{Path, PathBuf};

/// Result of an operation of this crate.
pub type Result<T, E = Error> = std::result::Result<T, E>;

/// Why a measurement, a build or a setting is not available.
#[derive(Debug, thiserror::Error)]
#[non_exhaustive]
pub enum Error {
    /// The engine or a build file failed.
    #[error(transparent)]
    Pob(#[from] exileway_pob::Error),
    /// A mod has no filter on the trade site.
    #[error(transparent)]
    UnknownStat(#[from] exileway_trade::UnknownStat),
    /// The folder with Path of Building was not found.
    #[error("Path of Building not found: reinstall ExileWay or set EXILEWAY_ROOT")]
    RootNotFound,
    /// There is no build yet.
    #[error("no builds yet: save a character in Path of Building")]
    NoBuilds,
    /// The build name could leave the builds folder.
    #[error("invalid build name: {0}")]
    InvalidBuildName(String),
    /// No build has this name.
    #[error("build not found: {0}")]
    BuildNotFound(String),
    /// A file could not be read or written.
    #[error("{path}: {source}")]
    File {
        /// File that failed.
        path: PathBuf,
        /// Cause.
        source: io::Error,
    },
    /// A file does not have the expected content.
    #[error("invalid content in {path}: {source}")]
    InvalidFile {
        /// File that failed.
        path: PathBuf,
        /// Cause.
        source: serde_json::Error,
    },
    /// The text is not a Path of Exile 2 build.
    #[error("not a Path of Exile 2 build: paste a Path of Building code or link")]
    NotABuild,
    /// The link is not from a site that shares Path of Building codes.
    #[error("this link does not carry a Path of Building code")]
    UnknownBuildLink,
    /// Um arquivo enviado não é do planner do jogo.
    #[error("not a guide of the game planner: {0}")]
    NotAGuide(String),
    /// The site with the build did not answer.
    #[error("the build could not be downloaded: {0}")]
    DownloadFailed(String),
    /// Path of Building never saved a build on this machine.
    #[error("the builds folder of Path of Building was not found")]
    NoPobFolder,
    /// The exchange did not answer and there are no saved prices.
    #[error("no prices for {0} now")]
    NoPrices(String),
    /// As peças escolhidas disputam o mesmo espaço.
    #[error("these pieces do not fit together")]
    SetDoesNotFit,
    /// An engine worker crashed.
    #[error("a Path of Building engine crashed")]
    EngineCrashed,
    /// The engine did not return a needed result.
    #[error("no result for {0}")]
    MissingResult(String),
    /// No tool has this name.
    #[error("unknown tool: {0}")]
    UnknownTool(String),
    /// A pessoa desligou este dado para o assistente.
    #[error("the player turned {0} off for the assistant: answer without it and say so")]
    NotShared(&'static str),
    /// A tool argument is missing or invalid.
    #[error("invalid argument {name}: {reason}")]
    InvalidArgument {
        /// Argument name.
        name: &'static str,
        /// What is wrong with it.
        reason: String,
    },
    /// The support to replace is not in the main skill.
    #[error("{0} is not in the main skill")]
    SupportNotSocketed(String),
    /// Nothing in this slot improves the goal.
    #[error("no mod in {0} improves the requested goal")]
    NoUsefulMods(String),
    /// The panels were never calculated.
    #[error("nothing collected yet: click Recalculate in the app or run exway collect")]
    NotCollected,
    /// The file is not a picture.
    #[error("this is not a picture")]
    NotAPicture,
    /// The picture has no item of the exchange in a stash tab.
    #[error("no stash tab in the picture")]
    NoStashTab,
    /// The log of the game is not in this place.
    #[error("the log of the game is not there")]
    NoGameLog,
    /// No build file was found in the game planner.
    #[error("no build in the game planner: download a .build file and put it in the BuildPlanner folder")]
    NoPlan,
    /// O assistente citou um nome ou trecho que não está nas notas de patch.
    #[error("{0}: this name with this quote is not in the patch notes: copy both from patch_notes")]
    NotInNotes(String),
    /// A legenda de um vídeo não veio.
    #[error(transparent)]
    Video(#[from] crate::craft_video::Problem),
    /// The followed build has no such stage.
    #[error("unknown stage; available: {0}")]
    UnknownStage(String),
}

impl Error {
    /// Stable identifier, for interfaces that translate the message.
    pub fn code(&self) -> &str {
        match self {
            Error::Pob(error) => error.code(),
            Error::UnknownStat(_) => "unknown_stat",
            Error::RootNotFound => "root_not_found",
            Error::NoBuilds => "no_builds",
            Error::InvalidBuildName(_) => "invalid_build_name",
            Error::BuildNotFound(_) => "build_not_found",
            Error::File { .. } => "file_failed",
            Error::InvalidFile { .. } => "file_invalid",
            Error::NotABuild => "not_a_build",
            Error::NotAGuide(_) => "not_a_guide",
            Error::UnknownBuildLink => "unknown_build_link",
            Error::DownloadFailed(_) => "download_failed",
            Error::NoPobFolder => "no_pob_folder",
            Error::NoPrices(_) => "no_prices",
            Error::SetDoesNotFit => "set_does_not_fit",
            Error::EngineCrashed => "engine_stopped",
            Error::MissingResult(_) => "missing_result",
            Error::UnknownTool(_) => "unknown_tool",
            Error::NotShared(_) => "not_shared",
            Error::InvalidArgument { .. } => "invalid_argument",
            Error::SupportNotSocketed(_) => "support_not_socketed",
            Error::NoUsefulMods(_) => "no_useful_mods",
            Error::NotCollected => "not_collected",
            Error::NoPlan => "no_plan",
            Error::NotAPicture => "not_a_picture",
            Error::NoStashTab => "no_stash_tab",
            Error::NoGameLog => "no_game_log",
            Error::NotInNotes(_) => "not_in_notes",
            Error::UnknownStage(_) => "unknown_stage",
            Error::Video(problem) => problem.code(),
        }
    }

    /// Values that complete the message of [`Error::code`].
    pub fn params(&self) -> Value {
        match self {
            Error::Pob(error) => error.params(),
            Error::UnknownStat(stat) => json!({ "text": stat.0 }),
            Error::InvalidBuildName(name) | Error::BuildNotFound(name) | Error::MissingResult(name) => json!({ "name": name }),
            Error::File { path, .. } | Error::InvalidFile { path, .. } => json!({ "path": path }),
            Error::NotAGuide(name) | Error::NotInNotes(name) | Error::UnknownTool(name) | Error::SupportNotSocketed(name) => {
                json!({ "name": name })
            }
            Error::InvalidArgument { name, .. } => json!({ "name": name }),
            Error::NoUsefulMods(slot) => json!({ "slot": slot }),
            Error::Video(crate::craft_video::Problem::Failed(reason)) => json!({ "reason": reason }),
            _ => json!({}),
        }
    }

    pub(crate) fn file(path: &Path) -> impl FnOnce(io::Error) -> Self + '_ {
        move |source| Error::File { path: path.into(), source }
    }
}
