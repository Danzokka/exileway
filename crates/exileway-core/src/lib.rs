//! What ExileWay knows about a character: where the builds are, what each change is worth and what to do next.

pub mod area_guide;
pub mod art;
pub mod collect;
pub mod craft_guides;
pub mod craft_video;
pub mod deaths;
pub mod game_log;
pub mod history;
pub mod item_tags;
pub mod ledger;
pub mod library;
pub mod patch_feed;
pub mod patch_notes;
pub mod planner;
pub mod prices;
pub mod public_build;
pub mod respec;
pub mod sales;
pub mod share;
pub mod shop;
pub mod stash;
pub mod stash_tab;
pub mod tools;
pub mod wishlist;

mod advice;
mod areas;
mod craft;
mod error;
mod item_set;
mod root;
mod settings;
mod timeline;

pub use craft::{pin, sequence};
pub use error::{Error, Result};
pub use exileway_vision::image;
pub use root::{Build, Root};
pub use settings::{Contrast, Language, MainSkill, OnGame, Settings, DEFAULT_CAPTURE_KEY, DEFAULT_CRAFT_KEY};
pub use tools::{market_prices, Tools};
