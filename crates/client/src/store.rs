//! What this browser keeps between visits, in `localStorage`: your name,
//! how your avatar looks, your progress, and your language.

use client::i18n::Locale;
use game::{Look, PlayerId, Progress};

const NAME: &str = "lifesim.name";
const LOOK: &str = "lifesim.look";
const PROGRESS: &str = "lifesim.progress";
const PLAYER: &str = "lifesim.player";
const LOCALE: &str = "lifesim.locale";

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

/// Who this browser is to everyone it meets, picked at random once.
pub fn player() -> PlayerId {
    if let Some(id) = get(PLAYER)
        .and_then(|s| s.parse::<u64>().ok())
        .filter(|id| *id != 0)
    {
        return PlayerId(id);
    }
    let half = || (js_sys::Math::random() * f64::from(u32::MAX)) as u64;
    let id = (half() << 32 | half()).max(1);
    put(PLAYER, &id.to_string());
    PlayerId(id)
}

/// Your stats, setbacks, journal, and friends, or a fresh start.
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

/// The language picked on the home page, or else the browser's own.
pub fn locale() -> Locale {
    let saved = get(LOCALE).and_then(|code| Locale::ALL.into_iter().find(|l| l.code() == code));
    saved.unwrap_or_else(|| {
        let tag = web_sys::window().and_then(|w| w.navigator().language());
        Locale::from_tag(&tag.unwrap_or_default())
    })
}

pub fn set_locale(locale: Locale) {
    put(LOCALE, locale.code());
}
