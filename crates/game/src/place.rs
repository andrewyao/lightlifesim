//! The places a player can be, and where each lies on the room's plane.
//!
//! Every place is a small site, far enough from every other that nobody in
//! one sees anybody in another (`SPACING` is more than twice `VIEW`). The
//! public places lie in a row; each player's bedroom lies in a column of its
//! own slots, so a bedroom is never shared.
//!
//! A site is a pure function of its `Where`, so the room and every replica
//! build the same walls without sending them.

use serde::{Deserialize, Serialize};

use crate::geom::{Footprint, Vec2};
use crate::prop::{self, Placed};

/// Metres between the centres of neighbouring sites.
pub const SPACING: f32 = 200.0;
/// How thick a wall is, as a capsule's radius.
pub const WALL: f32 = 0.15;

#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum Place {
    Bedroom,
    Library,
    Gym,
    School,
    Mall,
    Party,
    Park,
}

impl Place {
    pub const ALL: [Place; 7] = [
        Place::Bedroom,
        Place::Library,
        Place::Gym,
        Place::School,
        Place::Mall,
        Place::Party,
        Place::Park,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Place::Bedroom => "Your bedroom",
            Place::Library => "Library",
            Place::Gym => "Gym",
            Place::School => "School",
            Place::Mall => "Mall",
            Place::Party => "Party",
            Place::Park => "Park",
        }
    }

    /// The line you see when you warp here.
    pub fn arrival(self) -> &'static str {
        match self {
            Place::Bedroom => "You're back in your bedroom.",
            Place::Library => "You arrive at the library.",
            Place::Gym => "You arrive at the gym.",
            Place::School => "You arrive at school.",
            Place::Mall => "You arrive at the mall.",
            Place::Party => "You arrive at the party.",
            Place::Park => "You arrive at the park.",
        }
    }

    /// Half the site's size: metres from its centre to its walls.
    pub fn half(self) -> Vec2 {
        match self {
            Place::Bedroom => Vec2::new(4.0, 3.5),
            Place::Library => Vec2::new(14.0, 10.0),
            Place::Gym => Vec2::new(14.0, 10.0),
            Place::School => Vec2::new(16.0, 12.0),
            Place::Mall => Vec2::new(18.0, 12.0),
            Place::Party => Vec2::new(12.0, 10.0),
            Place::Park => Vec2::new(22.0, 18.0),
        }
    }

    /// Under the open sky, fenced rather than walled.
    pub fn outdoor(self) -> bool {
        self == Place::Park
    }
}

/// A place, and for a bedroom, whose: the bedroom slot of the player it
/// belongs to. Public places always have slot 0.
#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct Where {
    pub place: Place,
    pub slot: u8,
}

impl Where {
    pub fn public(place: Place) -> Where {
        Where { place, slot: 0 }
    }

    pub fn bedroom(slot: u8) -> Where {
        Where {
            place: Place::Bedroom,
            slot,
        }
    }

    /// The centre of the site.
    pub fn center(self) -> Vec2 {
        match self.place {
            Place::Bedroom => Vec2::new(0.0, -SPACING * (f32::from(self.slot) + 1.0)),
            p => {
                let i = Place::ALL.iter().position(|q| *q == p).expect("listed");
                Vec2::new(SPACING * i as f32, 0.0)
            }
        }
    }

    pub fn site(self) -> Site {
        Site::new(self)
    }
}

/// One place laid out: its floor, its walls, and where you arrive.
#[derive(Clone, Debug, PartialEq)]
pub struct Site {
    pub at: Where,
    pub center: Vec2,
    pub half: Vec2,
    /// What furnishes it, from its centre.
    pub props: &'static [Placed],
    /// What bodies slide along: the four sides, then the solid props.
    pub solids: Vec<Footprint>,
    /// Where someone warping in appears, and the way they face.
    pub spawn: Vec2,
    pub spawn_yaw: f32,
}

impl Site {
    fn new(at: Where) -> Site {
        let center = at.center();
        let half = at.place.half();
        let corner = |sx: f32, sy: f32| center + Vec2::new(half.x * sx, half.y * sy);
        let side = |a: Vec2, b: Vec2| Footprint::Segment { a, b, radius: WALL };
        let props = prop::layout(at.place);
        let mut solids = vec![
            side(corner(-1.0, -1.0), corner(1.0, -1.0)),
            side(corner(1.0, -1.0), corner(1.0, 1.0)),
            side(corner(1.0, 1.0), corner(-1.0, 1.0)),
            side(corner(-1.0, 1.0), corner(-1.0, -1.0)),
        ];
        solids.extend(props.iter().filter_map(|q| q.footprint(center)));
        // In from the south wall, far enough for the camera behind to see
        // over it, facing north into the room.
        let spawn = center + Vec2::new(0.0, (-half.y + 4.0).min(0.0));
        Site {
            at,
            center,
            half,
            props,
            solids,
            spawn,
            spawn_yaw: 0.0,
        }
    }

    /// Whether `p` lies inside the walls.
    pub fn contains(&self, p: Vec2) -> bool {
        let d = p - self.center;
        d.x.abs() <= self.half.x && d.y.abs() <= self.half.y
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::authority::VIEW;

    #[test]
    fn no_two_sites_are_within_sight_of_each_other() {
        let mut sites: Vec<Site> = Place::ALL[1..]
            .iter()
            .map(|p| Where::public(*p).site())
            .collect();
        sites.extend((0..8).map(|s| Where::bedroom(s).site()));
        for (i, a) in sites.iter().enumerate() {
            assert!(a.contains(a.spawn), "{:?} spawns inside", a.at);
            for b in &sites[i + 1..] {
                let reach = a.half.length() + b.half.length() + VIEW;
                assert!(
                    a.center.distance(b.center) > reach,
                    "{:?} and {:?} see each other",
                    a.at,
                    b.at
                );
            }
        }
    }
}
