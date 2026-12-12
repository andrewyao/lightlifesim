//! Each person's walk cycle, read off how they actually move, so their legs
//! keep pace with their feet.

use std::collections::{BTreeMap, BTreeSet};

use game::{ActorId, ActorState, Emote, Expression, Vec2};
use lightrender::figure::{Act, Acting, Character, Pose, cycles_per_metre};

const MAX_GAP_MS: f64 = 100.0;
/// Further than this between frames is a warp, not a step.
const TELEPORT: f32 = 3.0;
const SMOOTH_MS: f64 = 100.0;
/// Feet this far over the floor is a full leap pose.
const AIR_FULL: f32 = 0.6;

#[derive(Clone, Debug)]
struct Gait {
    pos: Vec2,
    at_ms: f64,
    rough: f32,
    speed: f32,
    phase: f32,
    clock: f32,
    air: f32,
    /// What the body is doing on the spot, from when, for how long.
    act: Option<(Act, f64, f64)>,
}

impl Gait {
    fn at(pos: Vec2, now_ms: f64) -> Gait {
        Gait {
            pos,
            at_ms: now_ms,
            rough: 0.0,
            speed: 0.0,
            phase: 0.0,
            clock: 0.0,
            air: 0.0,
            act: None,
        }
    }

    fn step(&mut self, character: Character, pos: Vec2, now_ms: f64) {
        let dt_ms = now_ms - self.at_ms;
        if dt_ms > 0.0 {
            self.clock += (dt_ms.min(MAX_GAP_MS) / 1000.0) as f32;
        }
        let moved = pos.distance(self.pos);
        if dt_ms <= 0.0 && moved == 0.0 {
            return;
        }
        if moved > TELEPORT {
            self.rough = 0.0;
            self.speed = 0.0;
        } else if dt_ms > 0.0 && dt_ms <= MAX_GAP_MS {
            let sample = moved / (dt_ms / 1000.0) as f32;
            let k = 1.0 - (-dt_ms / SMOOTH_MS).exp() as f32;
            self.rough += (sample - self.rough) * k;
            self.speed += (self.rough - self.speed) * k;
            let metres = (dt_ms / 1000.0) as f32 * self.speed;
            self.phase =
                (self.phase + metres * cycles_per_metre(character, self.speed)).rem_euclid(1.0);
        }
        self.pos = pos;
        self.at_ms = now_ms;
    }
}

/// Walk cycles of everyone in view, kept across frames.
#[derive(Clone, Debug, Default)]
pub struct Gaits {
    walks: BTreeMap<ActorId, Gait>,
    now_ms: f64,
}

/// Seconds an act eases in and out over.
const ACT_EASE: f64 = 0.25;

/// What a body does for an expression, and for how many milliseconds.
pub fn act_for(what: Expression) -> (Act, f64) {
    match what {
        Expression::Say(_) => (Act::Talk, 1800.0),
        Expression::Emote(Emote::Wave) => (Act::Talk, 1800.0),
        Expression::Emote(Emote::HighFive) => (Act::Reach, 1600.0),
        Expression::Emote(Emote::Dance) => (Act::Dance, 5000.0),
        Expression::Emote(Emote::Cheer) => (Act::Cheer, 1400.0),
    }
}

impl Gaits {
    /// `id` does `what` from `now_ms` on, if they're in view.
    pub fn express(&mut self, id: ActorId, what: Expression, now_ms: f64) {
        if let Some(g) = self.walks.get_mut(&id) {
            let (act, ms) = act_for(what);
            g.act = Some((act, now_ms, ms));
        }
    }

    pub fn update<'a>(&mut self, actors: impl Iterator<Item = &'a ActorState>, now_ms: f64) {
        self.now_ms = now_ms;
        let mut seen = BTreeSet::new();
        for a in actors {
            seen.insert(a.id);
            let character = if a.look.female {
                Character::Woman
            } else {
                Character::Man
            };
            let g = self
                .walks
                .entry(a.id)
                .or_insert_with(|| Gait::at(a.body.pos, now_ms));
            g.step(character, a.body.pos, now_ms);
            g.air = (a.body.z / AIR_FULL).clamp(0.0, 1.0);
        }
        self.walks.retain(|id, _| seen.contains(id));
    }

    pub fn pose(&self, id: ActorId) -> Pose {
        self.walks.get(&id).map_or_else(Pose::default, |g| Pose {
            phase: g.phase,
            speed: g.speed,
            air: g.air,
            clock: g.clock,
            act: g.act.and_then(|(act, from, ms)| {
                let seconds = (self.now_ms - from) / 1000.0;
                let left = ms / 1000.0 - seconds;
                (left > 0.0).then(|| Acting {
                    act,
                    seconds: seconds as f32,
                    weight: (seconds.min(left) / ACT_EASE).min(1.0) as f32,
                })
            }),
            ..Pose::default()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use game::{Body, Kind, Look, Place, Where};

    fn at(x: f32) -> ActorState {
        ActorState {
            id: ActorId(1),
            kind: Kind::Player,
            look: Look::default(),
            at: Where::public(Place::Gym),
            body: Body {
                pos: Vec2::new(x, 0.0),
                ..Body::default()
            },
        }
    }

    #[test]
    fn an_emote_eases_in_plays_and_wears_off() {
        art::installed();
        let mut g = Gaits::default();
        let me = at(0.0);
        g.update(std::iter::once(&me), 0.0);
        g.express(me.id, Expression::Emote(Emote::Dance), 0.0);
        let act = |g: &Gaits| g.pose(me.id).act;
        g.update(std::iter::once(&me), 100.0);
        let early = act(&g).expect("dancing");
        assert!(
            early.weight > 0.0 && early.weight < 1.0,
            "easing in: {early:?}"
        );
        g.update(std::iter::once(&me), 2000.0);
        let mid = act(&g).expect("dancing");
        assert_eq!(
            (mid.act, mid.weight),
            (lightrender::figure::Act::Dance, 1.0)
        );
        assert!((mid.seconds - 2.0).abs() < 1e-3);
        g.update(std::iter::once(&me), 6000.0);
        assert_eq!(act(&g), None, "over");
    }

    #[test]
    fn walking_speeds_the_gait_up_and_a_warp_does_not() {
        art::installed();
        let mut g = Gaits::default();
        for i in 0..20 {
            g.update([at(i as f32 * 0.2)].iter(), f64::from(i) * 50.0);
        }
        let walking = g.pose(ActorId(1));
        assert!((walking.speed - 4.0).abs() < 0.5, "{}", walking.speed);
        g.update([at(500.0)].iter(), 1050.0);
        assert_eq!(g.pose(ActorId(1)).speed, 0.0);
    }
}
