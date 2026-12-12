//! The problems people bring you, and what each answer is worth.
//!
//! A scenario belongs to one place and is answered once. Its worth follows
//! from its verdict alone (`Verdict::points`), so the same answer always
//! costs or earns the same, and a player learns the rule instead of the
//! luck. An important scenario's wrong answer costs far more and leaves a
//! setback that halves one stat's gains the next few times you train it.

use serde::{Deserialize, Serialize};

use crate::place::Place;

mod content;

pub use content::ALL;

/// The longest setback, in trainings.
pub const MAX_SETBACK: u8 = 12;

/// What grows as you spend time in places.
#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum Stat {
    Body,
    Iq,
    Eq,
}

impl Stat {
    pub const ALL: [Stat; 3] = [Stat::Body, Stat::Iq, Stat::Eq];

    pub fn name(self) -> &'static str {
        match self {
            Stat::Body => "Body",
            Stat::Iq => "IQ",
            Stat::Eq => "EQ",
        }
    }
}

#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Verdict {
    Good,
    Okay,
    Wrong,
}

impl Verdict {
    /// What this answer adds to your score.
    pub fn points(self, important: bool) -> i32 {
        match (self, important) {
            (Verdict::Good, false) => 40,
            (Verdict::Good, true) => 60,
            (Verdict::Okay, _) => 10,
            (Verdict::Wrong, false) => -60,
            (Verdict::Wrong, true) => -300,
        }
    }
}

/// One stat's gains halved the next this many times you train it.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Setback {
    pub stat: Stat,
    pub times: u8,
}

#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Choice {
    /// What you say or do.
    pub text: &'static str,
    pub verdict: Verdict,
    /// Stat changes, applied as they are: no diminishing, no halving.
    pub stats: &'static [(Stat, i8)],
    pub setback: Option<Setback>,
    /// Why it was right or wrong, in a sentence or three, said to the
    /// player.
    pub explain: &'static str,
}

#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Scenario {
    /// Stable across releases: saves keep it.
    pub id: &'static str,
    pub place: Place,
    pub important: bool,
    /// It shows up only once each of these stats has reached its value.
    pub needs: &'static [(Stat, u8)],
    /// Who brings it, as the card names them: "An older guy at the gym".
    pub who: &'static str,
    /// The situation, said to the player.
    pub prompt: &'static str,
    pub choices: &'static [Choice],
}

/// The scenario with this id.
pub fn by_id(id: &str) -> Option<&'static Scenario> {
    ALL.iter().find(|s| s.id == id)
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::*;

    #[test]
    fn every_scenario_is_well_formed() {
        let mut ids = BTreeSet::new();
        for s in ALL {
            assert!(ids.insert(s.id), "{} is listed twice", s.id);
            assert!(
                s.place != Place::Bedroom,
                "{} is in a bedroom, where nobody comes",
                s.id
            );
            assert!(
                (2..=4).contains(&s.choices.len()),
                "{} has {} choices",
                s.id,
                s.choices.len()
            );
            assert!(
                s.choices.iter().any(|c| c.verdict == Verdict::Good),
                "{} has no good answer",
                s.id
            );
            assert!(
                s.choices.iter().any(|c| c.verdict == Verdict::Wrong),
                "{} has no wrong answer",
                s.id
            );
            assert!(
                !s.who.is_empty() && !s.prompt.is_empty(),
                "{} says nothing",
                s.id
            );
            for c in s.choices {
                assert!(
                    !c.text.is_empty() && !c.explain.is_empty(),
                    "{}: a choice says nothing",
                    s.id
                );
                // Only an important wrong answer leaves a setback, and it
                // always does.
                let lasting = s.important && c.verdict == Verdict::Wrong;
                assert_eq!(c.setback.is_some(), lasting, "{}: {:?}", s.id, c.text);
                if let Some(b) = c.setback {
                    assert!(
                        (4..=MAX_SETBACK).contains(&b.times),
                        "{}: setback of {}",
                        s.id,
                        b.times
                    );
                }
            }
        }
    }

    #[test]
    fn every_place_has_problems_for_a_beginner_and_for_later() {
        for place in &Place::ALL[1..] {
            let here: Vec<_> = ALL.iter().filter(|s| s.place == *place).collect();
            assert!(here.len() >= 5, "{place:?} has {} scenarios", here.len());
            assert!(
                here.iter().filter(|s| s.needs.is_empty()).count() >= 2,
                "{place:?} has little for a beginner"
            );
            assert!(
                here.iter().any(|s| !s.needs.is_empty()),
                "{place:?} has nothing that waits on stats"
            );
            assert!(
                here.iter().any(|s| s.important),
                "{place:?} has nothing important"
            );
        }
    }

    #[test]
    fn an_important_wrong_answer_costs_five_times_a_plain_one() {
        assert_eq!(
            Verdict::Wrong.points(true),
            5 * Verdict::Wrong.points(false)
        );
        assert!(Verdict::Good.points(true) > 0 && Verdict::Okay.points(false) > 0);
    }
}
