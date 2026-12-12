//! Auto mode: takes you from one townsperson's problem to the next, walking
//! up to them and going on to the next place when no one here has one.
//! You still answer every problem yourself.

use game::scenario::{self, Scenario};
use game::{ActorId, Nearby, Place, Progress, ViewState};

#[derive(Copy, Clone, Debug, PartialEq)]
pub enum Step {
    /// Nothing to do yet.
    Wait,
    /// Walk facing `yaw`, toward the nearest one with a problem, who is
    /// `dist` away.
    Walk { yaw: f32, dist: f32 },
    /// Close enough to them: open their card.
    Ask {
        npc: ActorId,
        scenario: &'static Scenario,
    },
    /// No one here has a problem for you, but someone there will.
    Go(Place),
    /// You have met every problem you can for now.
    Done,
}

/// What auto mode does next. `answered` is a townsperson you just
/// answered: until the room drops them from your offers, wait.
pub fn next(view: &ViewState<'_>, answered: Option<ActorId>) -> Step {
    let Some(me) = view.me else {
        return Step::Wait;
    };
    if answered.is_some_and(|npc| view.offers.iter().any(|o| o.npc == npc)) {
        return Step::Wait;
    }
    if let Some(Nearby::Talk { npc, scenario }) = view.nearby() {
        return Step::Ask { npc, scenario };
    }
    let nearest = view
        .offers
        .iter()
        .filter_map(|o| view.actor(o.npc))
        .map(|a| a.body.pos - me.body.pos)
        .min_by(|a, b| a.length().total_cmp(&b.length()));
    if let Some(d) = nearest {
        return Step::Walk {
            yaw: game::geom::yaw_toward(d),
            dist: d.length(),
        };
    }
    if !view.offers.is_empty() {
        return Step::Wait;
    }
    let Some(progress) = view.progress else {
        return Step::Wait;
    };
    next_place(me.at.place, progress).map_or(Step::Done, Step::Go)
}

/// The next place after `here`, in the order of the places menu, with a
/// problem you may still meet. A visit only brings a few, so when only
/// `here` has more, step out to come back.
pub fn next_place(here: Place, p: &Progress) -> Option<Place> {
    let has = |place: Place| {
        scenario::ALL
            .iter()
            .any(|s| s.place == place && p.eligible(s))
    };
    let n = Place::ALL.len();
    let i = Place::ALL.iter().position(|q| *q == here).unwrap_or(0);
    let after = |k: usize| Place::ALL[(i + k) % n];
    (1..n)
        .map(after)
        .find(|q| has(*q))
        .or_else(|| has(here).then(|| after(1)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use game::progress::Entry;

    fn all_but(place: Place) -> Progress {
        Progress {
            journal: scenario::ALL
                .iter()
                .filter(|s| s.place != place)
                .map(|s| Entry {
                    scenario: s.id.into(),
                    choice: 0,
                })
                .collect(),
            ..Progress::default()
        }
    }

    #[test]
    fn the_next_place_is_the_next_with_something_left_and_none_when_all_is_answered() {
        let fresh = Progress::default();
        assert_eq!(next_place(Place::Bedroom, &fresh), Some(Place::Library));
        assert_eq!(
            next_place(Place::Park, &fresh).map(|p| p != Place::Park),
            Some(true)
        );
        assert_eq!(
            next_place(Place::Library, &all_but(Place::Mall)),
            Some(Place::Mall)
        );
        let only_here = all_but(Place::Gym);
        let out = next_place(Place::Gym, &only_here).expect("step out");
        assert_ne!(out, Place::Gym);
        let done = Progress {
            journal: scenario::ALL
                .iter()
                .map(|s| Entry {
                    scenario: s.id.into(),
                    choice: 0,
                })
                .collect(),
            ..Progress::default()
        };
        assert_eq!(next_place(Place::Gym, &done), None);
    }
}
