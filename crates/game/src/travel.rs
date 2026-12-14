//! How a player gets from one place to another, and how long it takes.
//!
//! Everyone starts on foot. A higher score unlocks faster ways, and a trip
//! always goes the fastest way the player has.

use serde::{Deserialize, Serialize};

use crate::model::TICK_HZ;

/// WIRE STABILITY: variants are append-only.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Way {
    Walk,
    Run,
    Rollerblade,
    Scooter,
    Bike,
    Car,
    Teleport,
}

impl Way {
    pub const ALL: [Way; 7] = [
        Way::Walk,
        Way::Run,
        Way::Rollerblade,
        Way::Scooter,
        Way::Bike,
        Way::Car,
        Way::Teleport,
    ];

    /// How many ticks a trip between any two places takes this way.
    pub fn ticks(self) -> u32 {
        match self {
            Way::Walk => 140,
            Way::Run => 120,
            Way::Rollerblade => 100,
            Way::Scooter => 80,
            Way::Bike => 40,
            Way::Car => 20,
            Way::Teleport => 10,
        }
    }

    /// `ticks` in seconds, for showing.
    pub fn seconds(self) -> f32 {
        self.ticks() as f32 / TICK_HZ as f32
    }

    /// The score that unlocks this way. Walking needs none.
    pub fn needs(self) -> i32 {
        match self {
            Way::Walk => i32::MIN,
            Way::Run => 200,
            Way::Rollerblade => 500,
            Way::Scooter => 800,
            Way::Bike => 1200,
            Way::Car => 2000,
            Way::Teleport => 3000,
        }
    }

    /// The fastest way a player with `score` has.
    pub fn best(score: i32) -> Way {
        Way::ALL
            .into_iter()
            .filter(|w| score >= w.needs())
            .min_by_key(|w| w.ticks())
            .unwrap_or(Way::Walk)
    }

    /// The next way that would make trips faster for a player with
    /// `score`, if any is left to unlock.
    pub fn next(score: i32) -> Option<Way> {
        let now = Way::best(score).ticks();
        Way::ALL
            .into_iter()
            .filter(|w| score < w.needs() && w.ticks() < now)
            .min_by_key(|w| w.needs())
    }

    /// How the trip banner says you are going there.
    pub fn going(self) -> &'static str {
        match self {
            Way::Walk => "Walking to {place}…",
            Way::Run => "Running to {place}…",
            Way::Rollerblade => "Rollerblading to {place}…",
            Way::Scooter => "Scootering to {place}…",
            Way::Bike => "Cycling to {place}…",
            Way::Car => "Riding in a car to {place}…",
            Way::Teleport => "Teleporting to {place}…",
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Way::Walk => "Walk",
            Way::Run => "Run",
            Way::Rollerblade => "Rollerblades",
            Way::Scooter => "Scooter",
            Way::Bike => "Bike",
            Way::Car => "Car",
            Way::Teleport => "Teleport",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn walking_is_the_slowest_and_teleporting_the_fastest() {
        for w in Way::ALL {
            assert!(w.ticks() <= Way::Walk.ticks(), "{w:?}");
            assert!(w.ticks() >= Way::Teleport.ticks(), "{w:?}");
        }
        assert_eq!(Way::Walk.seconds(), 7.0);
        assert_eq!(Way::Bike.seconds(), 2.0);
        assert_eq!(Way::Teleport.seconds(), 0.5);
    }

    #[test]
    fn each_way_unlocked_is_faster_than_the_one_before() {
        let mut ways = Way::ALL;
        ways.sort_by_key(|w| w.needs());
        for pair in ways.windows(2) {
            assert!(pair[1].ticks() < pair[0].ticks(), "{pair:?}");
        }
    }

    #[test]
    fn a_higher_score_never_makes_trips_slower_and_next_is_always_faster() {
        assert_eq!(Way::best(-500), Way::Walk);
        assert_eq!(Way::best(0), Way::Walk);
        assert_eq!(Way::best(200), Way::Run);
        assert_eq!(Way::best(800), Way::Scooter);
        assert_eq!(Way::best(1200), Way::Bike);
        assert_eq!(Way::best(3000), Way::Teleport);
        assert_eq!(Way::next(3000), None);
        let mut last = Way::Walk.ticks();
        for score in (-400..3500).step_by(10) {
            let best = Way::best(score);
            assert!(best.ticks() <= last, "{score}");
            last = best.ticks();
            if let Some(n) = Way::next(score) {
                assert!(n.ticks() < best.ticks() && n.needs() > score, "{score}");
                assert_eq!(Way::best(n.needs()).ticks(), n.ticks(), "{score}");
            }
        }
    }
}
