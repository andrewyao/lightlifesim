//! What this browser keeps between visits, in `localStorage`: your name,
//! how your avatar looks, and your progress.

use game::{Look, Progress};

const NAME: &str = "lifesim.name";
const LOOK: &str = "lifesim.look";
const PROGRESS: &str = "lifesim.progress";

fn local() -> Option<web_sys::Storage> {
    web_sys::window()?.local_storage().ok().flatten()
}

fn get(key: &str) -> Option<String> {
    local()?.get_item(key).ok().flatten()
}

fn put(key: &str, value: &str) {
    if let Some(s) = local() {
        let _ = s.set_item(key, value);
    }
}

pub fn name() -> String {
    get(NAME).unwrap_or_default()
}

pub fn set_name(name: &str) {
    put(NAME, name);
}

/// Your avatar as last made, or the default one.
pub fn look() -> Look {
    get(LOOK)
        .and_then(|raw| serde_json::from_str::<Look>(&raw).ok())
        .unwrap_or_default()
        .sanitized()
}

pub fn set_look(look: &Look) {
    if let Ok(json) = serde_json::to_string(look) {
        put(LOOK, &json);
    }
}

/// Your stats, setbacks, and journal, or a fresh start.
pub fn progress() -> Progress {
    get(PROGRESS)
        .and_then(|raw| serde_json::from_str::<Progress>(&raw).ok())
        .unwrap_or_default()
        .sanitized()
}

pub fn set_progress(p: &Progress) {
    if let Ok(json) = serde_json::to_string(p) {
        put(PROGRESS, &json);
    }
}
