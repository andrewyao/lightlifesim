//! What a browser keeps between visits, and the checks the room runs on
//! anything a browser sends.

/// The longest name a player may take.
pub const MAX_NAME: usize = 24;

/// A player's name with control characters gone, trimmed, at most
/// `MAX_NAME` characters, and never empty.
pub fn clean_name(raw: &str) -> String {
    let s: String = raw
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_NAME)
        .collect();
    let s = s.trim();
    if s.is_empty() {
        "Player".into()
    } else {
        s.to_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_is_trimmed_capped_and_never_empty() {
        assert_eq!(clean_name("  Sam\n "), "Sam");
        assert_eq!(clean_name("\u{7}"), "Player");
        assert_eq!(clean_name(&"x".repeat(100)).chars().count(), MAX_NAME);
    }
}
