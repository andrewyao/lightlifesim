//! What this browser keeps between visits, in `localStorage`: for each
//! name played here, how they look and how far they have come; which name
//! played last; and your language.

use client::i18n::Locale;
use game::{Look, PlayerId, Progress};
use serde::{Deserialize, Serialize};

const NAME: &str = "lifesim.name";
/// Followed by a lowercased name: that person's [`Profile`].
const WHO: &str = "lifesim.who.";
/// From before profiles: the one look and progress a browser kept.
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

/// The name last played, to fill in next time.
pub fn name() -> String {
    get(NAME).unwrap_or_default()
}

/// Fills in `name` next time, before anyone by it has played.
pub fn remember(name: &str) {
    put(NAME, name.trim());
}

/// One person playing on this browser: who they made, and how far they
/// have come.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct Profile {
    name: String,
    look: Look,
    progress: Progress,
}

/// Names are the same person whatever their case or the spaces round them.
fn profile_key(name: &str) -> String {
    format!("{WHO}{}", name.trim().to_lowercase())
}

fn profile(name: &str) -> Option<Profile> {
    let raw = get(&profile_key(name))?;
    serde_json::from_str(&raw).ok()
}

fn save(p: &Profile) {
    if let Ok(json) = serde_json::to_string(p) {
        put(&profile_key(&p.name), &json);
    }
}

/// Changes the profile of the name last played, if it has one.
fn update(change: impl FnOnce(&mut Profile)) {
    if let Some(mut p) = profile(&name()) {
        change(&mut p);
        save(&p);
    }
}

/// Whether someone by this name has played here before.
pub fn known(name: &str) -> bool {
    profile(name).is_some()
}

/// Plays as `name` from now on, who must be [`known`].
pub fn sign_in(name: &str) {
    if let Some(p) = profile(name) {
        put(NAME, &p.name);
    }
}

/// Starts someone new, looking like `look`, and plays as them.
pub fn create(name: &str, look: Look) {
    let name = name.trim();
    save(&Profile {
        name: name.to_owned(),
        look: look.sanitized(),
        progress: Progress::default(),
    });
    put(NAME, name);
}

/// Everyone who has played on this browser, by name.
pub fn names() -> Vec<String> {
    let Some(s) = local() else { return vec![] };
    let mut names: Vec<String> = (0..s.length().unwrap_or(0))
        .filter_map(|i| s.key(i).ok().flatten())
        .filter(|k| k.starts_with(WHO))
        .filter_map(|k| Some(serde_json::from_str::<Profile>(&get(&k)?).ok()?.name))
        .collect();
    names.sort_by_key(|n| n.to_lowercase());
    names
}

/// How the name last played looks.
pub fn look() -> Look {
    profile(&name()).map(|p| p.look).unwrap_or_default().sanitized()
}

pub fn set_look(look: &Look) {
    update(|p| p.look = *look);
}

/// Before profiles, a browser kept one look and one progress: they belong
/// to the name it kept.
pub fn adopt_old_save() {
    let name = name();
    let (Some(look), progress) = (get(LOOK), get(PROGRESS)) else {
        return;
    };
    if !name.trim().is_empty() && !known(&name) {
        save(&Profile {
            name,
            look: serde_json::from_str(&look).unwrap_or_default(),
            progress: progress
                .and_then(|raw| serde_json::from_str(&raw).ok())
                .unwrap_or_default(),
        });
    }
    if let Some(s) = local() {
        let _ = s.remove_item(LOOK);
        let _ = s.remove_item(PROGRESS);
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

/// The stats, setbacks, journal, and friends of the name last played, or
/// a fresh start.
pub fn progress() -> Progress {
    profile(&name()).map(|p| p.progress).unwrap_or_default().sanitized()
}

pub fn set_progress(p: &Progress) {
    update(|profile| profile.progress = p.clone());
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
