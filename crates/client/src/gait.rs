//! Each person's walk cycle, read off how they actually move, so their legs
//! keep pace with their feet.

use std::collections::{BTreeMap, BTreeSet};

use engine::figure::{Character, Pose, cycles_per_metre};
use game::{ActorId, ActorState, Vec2};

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
}

impl Gaits {
    pub fn update<'a>(&mut self, actors: impl Iterator<Item = &'a ActorState>, now_ms: f64) {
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
    fn walking_speeds_the_gait_up_and_a_warp_does_not() {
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
