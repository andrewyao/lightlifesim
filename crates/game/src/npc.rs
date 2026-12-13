//! The townspeople: who stands in each place, and what they do each tick.
//!
//! A townsperson rests a while, strolls to a spot near where it started,
//! and rests again. When a player comes close it stops and turns to face
//! them, so a player can always walk up to the one with a problem.

use crate::geom::{Vec2, yaw_toward};
use crate::model::{
    Body, Build, CLOTH_COLORS, HAIR_COLORS, HAIRDOS, Input, Look, SKIN_TONES, Style, TICK_HZ,
};
use crate::physics::BODY_RADIUS;
use crate::place::{Place, Site};
use crate::rng::Rng;

/// A player this close has a townsperson's attention.
pub const ATTENTION: f32 = 3.0;
/// How far from its start a townsperson strolls.
const ROAM: f32 = 4.0;
/// A stroll is slower than a player's walk.
const STROLL: f32 = 0.35;
/// Clear floor a townsperson keeps around where it stands still.
const ELBOW_ROOM: f32 = 0.5;

/// How many townspeople each place holds.
pub fn crowd(place: Place) -> usize {
    match place {
        Place::Bedroom => 0,
        Place::Library | Place::Gym => 7,
        Place::Park => 8,
        Place::School | Place::Mall | Place::Party => 10,
    }
}

#[derive(Copy, Clone, Debug, PartialEq)]
enum Mind {
    Rest { until: u32 },
    Stroll { to: Vec2, until: u32 },
}

#[derive(Clone, Debug, PartialEq)]
pub struct Npc {
    home: Vec2,
    mind: Mind,
}

/// Somebody, at random.
pub fn look(rng: &mut Rng) -> Look {
    let pick = |rng: &mut Rng, n: u8| rng.below(usize::from(n)) as u8;
    Look {
        female: rng.chance(0.5),
        skin: pick(rng, SKIN_TONES),
        hair: pick(rng, HAIR_COLORS),
        hairdo: pick(rng, HAIRDOS),
        build: Build::ALL[rng.below(4)],
        style: Style::ALL[rng.below(4)],
        top: pick(rng, CLOTH_COLORS),
        bottom: pick(rng, CLOTH_COLORS),
    }
}

/// A spot in `site` with room to stand, at most `within` from `near`, and
/// clear of where players arrive. `None` if none turned up.
fn clear_spot(site: &Site, near: Vec2, within: f32, rng: &mut Rng) -> Option<Vec2> {
    let inner = site.half - Vec2::new(1.0, 1.0);
    for _ in 0..40 {
        let p = near + Vec2::new(rng.range(-within, within), rng.range(-within, within));
        let local = (p - site.center).abs();
        if local.x > inner.x || local.y > inner.y || p.distance(site.spawn) < 3.0 {
            continue;
        }
        if site
            .solids
            .iter()
            .all(|s| s.distance(p) > BODY_RADIUS + ELBOW_ROOM)
        {
            return Some(p);
        }
    }
    None
}

/// Where the townspeople of `site` start, with their looks and minds.
pub fn populate(site: &Site, rng: &mut Rng) -> Vec<(Look, Body, Npc)> {
    let reach = site.half.x.max(site.half.y);
    (0..crowd(site.at.place))
        .filter_map(|_| {
            let home = clear_spot(site, site.center, reach, rng)?;
            let body = Body {
                pos: home,
                yaw: rng.range(0.0, std::f32::consts::TAU),
                ..Body::default()
            };
            let mind = Mind::Rest {
                until: rng.below(5 * TICK_HZ as usize) as u32,
            };
            Some((look(rng), body, Npc { home, mind }))
        })
        .collect()
}

impl Npc {
    /// What this townsperson does this tick. `player` is the nearest
    /// player in the same place, if any.
    pub fn think(
        &mut self,
        body: Body,
        player: Option<Vec2>,
        site: &Site,
        now: u32,
        rng: &mut Rng,
    ) -> Input {
        let still = Input {
            yaw: body.yaw,
            ..Input::default()
        };
        if let Some(p) = player.filter(|p| p.distance(body.pos) <= ATTENTION) {
            self.mind = Mind::Rest {
                until: now + 2 * TICK_HZ,
            };
            return Input {
                yaw: yaw_toward(p - body.pos),
                ..still
            };
        }
        match self.mind {
            Mind::Rest { until } if now < until => still,
            Mind::Rest { .. } => {
                if let Some(to) = clear_spot(site, self.home, ROAM, rng) {
                    self.mind = Mind::Stroll {
                        to,
                        until: now + 10 * TICK_HZ,
                    };
                }
                still
            }
            Mind::Stroll { to, until } => {
                if now >= until || to.distance(body.pos) < 0.3 {
                    self.mind = Mind::Rest {
                        until: now + TICK_HZ * (2 + rng.below(6) as u32),
                    };
                    return still;
                }
                Input {
                    mv: Vec2::new(STROLL, 0.0),
                    yaw: yaw_toward(to - body.pos),
                    ..still
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::physics;
    use crate::place::Where;

    #[test]
    fn townspeople_start_clear_of_furniture_and_stay_inside_their_place() {
        let mut rng = Rng::new(7);
        for place in &Place::ALL[1..] {
            let site = Where::public(*place).site();
            let mut people = populate(&site, &mut rng);
            assert_eq!(
                people.len(),
                crowd(*place),
                "{place:?} lacks room for its crowd"
            );
            for (_, body, _) in &people {
                assert!(
                    site.solids
                        .iter()
                        .all(|s| s.distance(body.pos) > BODY_RADIUS),
                    "{place:?}: {body:?}"
                );
            }
            for now in 0..60 * TICK_HZ {
                for (_, body, npc) in &mut people {
                    let input = npc.think(*body, None, &site, now, &mut rng);
                    *body = physics::step(*body, &input, &site.solids);
                    assert!(
                        site.contains(body.pos),
                        "{place:?}: walked out to {:?}",
                        body.pos
                    );
                }
            }
            let moved = people
                .iter()
                .filter(|(_, b, n)| b.pos.distance(n.home) > 0.5)
                .count();
            assert!(moved > 0, "nobody in {place:?} strolled");
        }
    }

    #[test]
    fn a_townsperson_stops_and_faces_a_player_who_comes_close() {
        let site = Where::public(Place::Park).site();
        let mut rng = Rng::new(3);
        let (_, body, mut npc) = populate(&site, &mut rng).remove(0);
        npc.mind = Mind::Stroll {
            to: body.pos + Vec2::new(3.0, 0.0),
            until: 1000,
        };
        let player = body.pos + Vec2::new(0.0, 2.0);
        let input = npc.think(body, Some(player), &site, 0, &mut rng);
        assert_eq!(input.mv, Vec2::ZERO);
        let turned = physics::step(body, &input, &site.solids);
        let facing = crate::geom::facing(turned.yaw);
        assert!(facing.dot(Vec2::new(0.0, 1.0)) > 0.99, "faces {facing:?}");
    }
}
