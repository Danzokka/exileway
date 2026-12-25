//! What ExileWay knows about a character: where the builds are, what each change is worth and what to do next.

pub mod art;
pub mod collect;
pub mod game_log;
pub mod planner;
pub mod prices;
pub mod share;
pub mod stash_tab;
pub mod tools;

mod advice;
mod craft;
mod error;
mod root;
mod settings;

pub use error::{Error, Result};
pub use exileway_vision::image;
pub use root::{Build, Root};
pub use settings::{Settings, DEFAULT_CAPTURE_KEY, DEFAULT_CRAFT_KEY};
pub use tools::{market_prices, Tools};
