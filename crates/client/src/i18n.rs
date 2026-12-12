//! The words on screen in English, 繁體中文, or 简体中文.
//!
//! English text is the key. `locales/<code>.json` maps each English string
//! to its translation; `{name}` placeholders carry over by name. The game
//! crate speaks English only, so every string it hands over goes through
//! [`t`] where the client shows it.

use std::cell::Cell;
use std::collections::HashMap;
use std::fmt::Display;
use std::sync::LazyLock;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Locale {
    #[default]
    En,
    ZhHant,
    ZhHans,
}

impl Locale {
    pub const ALL: [Locale; 3] = [Locale::En, Locale::ZhHant, Locale::ZhHans];

    /// The BCP 47 tag, for `<html lang>` and the saved choice.
    pub fn code(self) -> &'static str {
        match self {
            Locale::En => "en",
            Locale::ZhHant => "zh-Hant",
            Locale::ZhHans => "zh-Hans",
        }
    }

    /// The language's own name for itself.
    pub fn label(self) -> &'static str {
        match self {
            Locale::En => "English",
            Locale::ZhHant => "繁體中文",
            Locale::ZhHans => "简体中文",
        }
    }

    /// The locale a browser language tag asks for: Taiwan, Hong Kong, and
    /// Macau read traditional characters, the rest of Chinese simplified.
    pub fn from_tag(tag: &str) -> Locale {
        let tag = tag.to_ascii_lowercase();
        if !(tag == "zh" || tag.starts_with("zh-")) {
            return Locale::En;
        }
        let traditional = ["hant", "tw", "hk", "mo"];
        if tag
            .split('-')
            .skip(1)
            .any(|part| traditional.contains(&part))
        {
            Locale::ZhHant
        } else {
            Locale::ZhHans
        }
    }

    fn catalog(self) -> Option<&'static HashMap<String, String>> {
        match self {
            Locale::En => None,
            Locale::ZhHant => Some(&HANT),
            Locale::ZhHans => Some(&HANS),
        }
    }
}

fn parse(json: &str) -> HashMap<String, String> {
    serde_json::from_str(json).expect("a locale catalog is a JSON object of strings")
}

static HANT: LazyLock<HashMap<String, String>> =
    LazyLock::new(|| parse(include_str!("../locales/zh-Hant.json")));
static HANS: LazyLock<HashMap<String, String>> =
    LazyLock::new(|| parse(include_str!("../locales/zh-Hans.json")));

thread_local! {
    static CURRENT: Cell<Locale> = const { Cell::new(Locale::En) };
}

/// Shows everything from now on in `locale`. The page reloads on a change,
/// so nothing already on screen needs to follow.
pub fn set(locale: Locale) {
    CURRENT.with(|c| c.set(locale));
}

pub fn current() -> Locale {
    CURRENT.with(Cell::get)
}

/// `en` in `locale`, or `en` itself where the catalog lacks it.
pub fn translate(locale: Locale, en: &str) -> &str {
    locale
        .catalog()
        .and_then(|c| c.get(en))
        .map_or(en, String::as_str)
}

/// `en` in the current locale.
pub fn t(en: &str) -> &str {
    translate(current(), en)
}

/// `en` in the current locale with each `{key}` replaced by its value.
pub fn tf(en: &str, args: &[(&str, &dyn Display)]) -> String {
    fill(t(en), args)
}

fn fill(template: &str, args: &[(&str, &dyn Display)]) -> String {
    args.iter().fold(template.to_owned(), |s, (key, value)| {
        s.replace(&format!("{{{key}}}"), &value.to_string())
    })
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;
    use std::path::Path;

    use super::*;

    #[test]
    fn a_browser_tag_picks_the_script_its_region_reads() {
        assert_eq!(Locale::from_tag("en-US"), Locale::En);
        assert_eq!(Locale::from_tag("zh-TW"), Locale::ZhHant);
        assert_eq!(Locale::from_tag("zh-HK"), Locale::ZhHant);
        assert_eq!(Locale::from_tag("zh-Hant-CN"), Locale::ZhHant);
        assert_eq!(Locale::from_tag("zh-CN"), Locale::ZhHans);
        assert_eq!(Locale::from_tag("zh"), Locale::ZhHans);
        assert_eq!(Locale::from_tag("zu"), Locale::En);
    }

    #[test]
    fn placeholders_fill_by_name_and_a_missing_entry_falls_back_to_english() {
        let args: [(&str, &dyn Display); 2] = [("name", &"Ben"), ("n", &3)];
        assert_eq!(fill("{name} has {n}, {name}!", &args), "Ben has 3, Ben!");
        assert_eq!(translate(Locale::ZhHant, "not a key"), "not a key");
        assert_eq!(translate(Locale::ZhHant, "Gym"), "健身房");
        assert_eq!(translate(Locale::ZhHans, "Gym"), "健身房");
        assert_eq!(translate(Locale::En, "Gym"), "Gym");
    }

    /// Every literal passed to `t` or `tf` in the client's sources.
    fn source_keys() -> BTreeSet<String> {
        let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let mut keys = BTreeSet::new();
        for entry in std::fs::read_dir(&src).expect("src") {
            let path = entry.expect("entry").path();
            if path.extension().is_none_or(|e| e != "rs") || path.ends_with("i18n.rs") {
                continue;
            }
            let text = std::fs::read_to_string(&path).expect("source");
            for start in ["t(", "tf("] {
                for (at, _) in text.match_indices(start) {
                    let before = text[..at].chars().next_back();
                    if before.is_some_and(|c| c.is_alphanumeric() || c == '_') {
                        continue;
                    }
                    let rest = text[at + start.len()..].trim_start();
                    if let Some(lit) = rest.strip_prefix('"') {
                        keys.insert(unescape(lit, &path));
                    }
                }
            }
        }
        keys
    }

    /// The Rust string literal that `lit` starts, up to its closing quote.
    fn unescape(lit: &str, path: &Path) -> String {
        let mut out = String::new();
        let mut chars = lit.chars();
        while let Some(c) = chars.next() {
            match c {
                '"' => return out,
                '\\' => match chars.next() {
                    Some('"') => out.push('"'),
                    Some('\\') => out.push('\\'),
                    other => panic!("{}: unhandled escape \\{other:?}", path.display()),
                },
                c => out.push(c),
            }
        }
        panic!("{}: unterminated literal", path.display())
    }

    /// Every English string the game crate hands the client to show.
    fn game_keys() -> BTreeSet<String> {
        use game::scenario::{ALL, Stat};
        use game::{Emote, Phrase, Place};
        let mut keys = BTreeSet::new();
        for p in Place::ALL {
            keys.insert(p.name().to_owned());
            keys.insert(p.arrival().to_owned());
        }
        keys.extend(Stat::ALL.map(|s| s.name().to_owned()));
        keys.extend(Phrase::ALL.map(|p| p.text().to_owned()));
        keys.extend(Emote::ALL.map(|e| e.name().to_owned()));
        for w in game::Way::ALL {
            keys.insert(w.name().to_owned());
            keys.insert(w.going().to_owned());
        }
        for &(.., verb) in game::progress::ACTIVITIES {
            keys.insert(verb.to_owned());
        }
        for s in ALL {
            keys.insert(s.who.to_owned());
            keys.insert(s.prompt.to_owned());
            for c in s.choices {
                keys.insert(c.text.to_owned());
                keys.insert(c.explain.to_owned());
            }
        }
        keys
    }

    fn placeholders(s: &str) -> BTreeSet<&str> {
        s.split('{')
            .skip(1)
            .filter_map(|rest| rest.split_once('}').map(|(name, _)| name))
            .collect()
    }

    #[test]
    fn both_chinese_catalogs_cover_every_string_with_the_same_placeholders() {
        let wanted: BTreeSet<String> = source_keys().into_iter().chain(game_keys()).collect();
        assert!(wanted.contains("Your name") && wanted.contains("Gym"));
        for locale in [Locale::ZhHant, Locale::ZhHans] {
            let catalog = locale.catalog().expect("a catalog");
            let missing: Vec<&String> = wanted
                .iter()
                .filter(|k| !catalog.contains_key(*k))
                .collect();
            let stale: Vec<&String> = catalog.keys().filter(|k| !wanted.contains(*k)).collect();
            let mismatched: Vec<&String> = catalog
                .iter()
                .filter(|(en, zh)| placeholders(en) != placeholders(zh))
                .map(|(en, _)| en)
                .collect();
            let empty: Vec<&String> = catalog
                .iter()
                .filter(|(_, zh)| zh.trim().is_empty())
                .map(|(en, _)| en)
                .collect();
            assert!(
                missing.is_empty() && stale.is_empty() && mismatched.is_empty() && empty.is_empty(),
                "{}: missing {missing:#?}\nstale {stale:#?}\nplaceholders differ {mismatched:#?}\nempty {empty:#?}",
                locale.code()
            );
        }
    }
}
