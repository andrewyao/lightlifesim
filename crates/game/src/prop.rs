//! What furnishes each place: beds and desks, shelves, treadmills, shop
//! counters, a DJ booth, trees. A prop is a kind, where it stands, and how
//! many quarter turns it is turned. The room and every replica lay out the
//! same props from the place alone, and walk into the solid ones as into
//! walls; the client decides how each kind looks.

use crate::geom::{Aabb2, Footprint, Vec2};
use crate::place::Place;

/// A kind of prop. Before it is turned, each faces south (-y), the way you
/// come in: a seat's sitter, a shelf's books, a desk's front.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub enum Prop {
    Bed,
    Desk,
    Chair,
    Wardrobe,
    Bookshelf,
    Lamp,
    Rug,
    ReadingTable,
    Counter,
    Plant,
    Treadmill,
    WeightBench,
    DumbbellRack,
    Mat,
    PunchBag,
    Bench,
    SchoolDesk,
    Whiteboard,
    Lockers,
    ClothesRack,
    Fountain,
    Kiosk,
    DjBooth,
    Speaker,
    Sofa,
    SnackTable,
    DanceFloor,
    Tree,
    Bush,
    Pond,
    Path,
    Door,
}

/// What of a prop bodies walk into.
#[derive(Copy, Clone, Debug, PartialEq)]
pub enum Base {
    /// A box this far from its centre each way, before turning.
    Box(Vec2),
    /// A disc of this radius.
    Round(f32),
    /// Nothing: it lies on the floor, this far from its centre each way.
    Flat(Vec2),
}

impl Prop {
    pub fn base(self) -> Base {
        let b = |x, y| Base::Box(Vec2::new(x, y));
        let flat = |x, y| Base::Flat(Vec2::new(x, y));
        match self {
            Prop::Bed => b(1.0, 1.1),
            Prop::Desk => b(0.7, 0.35),
            Prop::Chair => b(0.25, 0.25),
            Prop::Wardrobe => b(0.6, 0.3),
            Prop::Bookshelf => b(2.0, 0.25),
            Prop::Lamp => Base::Round(0.2),
            Prop::Rug => flat(1.3, 0.9),
            Prop::ReadingTable => b(1.2, 0.6),
            Prop::Counter => b(1.5, 0.4),
            Prop::Plant => Base::Round(0.4),
            Prop::Treadmill => b(0.45, 0.9),
            Prop::WeightBench => b(0.35, 0.8),
            Prop::DumbbellRack => b(1.5, 0.3),
            Prop::Mat => flat(1.0, 0.6),
            Prop::PunchBag => Base::Round(0.3),
            Prop::Bench => b(0.9, 0.3),
            Prop::SchoolDesk => b(0.45, 0.3),
            Prop::Whiteboard => b(2.5, 0.06),
            Prop::Lockers => b(2.0, 0.3),
            Prop::ClothesRack => b(0.9, 0.2),
            Prop::Fountain => Base::Round(1.6),
            Prop::Kiosk => b(1.0, 1.0),
            Prop::DjBooth => b(1.2, 0.5),
            Prop::Speaker => b(0.35, 0.35),
            Prop::Sofa => b(1.1, 0.45),
            Prop::SnackTable => b(1.2, 0.45),
            Prop::DanceFloor => flat(4.0, 4.0),
            Prop::Tree => Base::Round(0.35),
            Prop::Bush => Base::Round(0.7),
            Prop::Pond => Base::Round(3.0),
            Prop::Path => flat(1.5, 1.5),
            Prop::Door => b(0.5, 0.05),
        }
    }
}

/// A prop where it stands: `at` from its site's centre, turned `turns`
/// quarter turns.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Placed {
    pub prop: Prop,
    pub at: Vec2,
    pub turns: u8,
}

impl Placed {
    /// Half its size each way, turned: what it covers of the floor.
    pub fn half(&self) -> Vec2 {
        let h = match self.prop.base() {
            Base::Box(h) | Base::Flat(h) => h,
            Base::Round(r) => Vec2::new(r, r),
        };
        if self.turns % 2 == 1 {
            Vec2::new(h.y, h.x)
        } else {
            h
        }
    }

    /// Its turn about the vertical in radians: one turn takes its front
    /// from south (-y) to west (-x).
    pub fn yaw(&self) -> f32 {
        f32::from(self.turns % 4) * std::f32::consts::FRAC_PI_2
    }

    /// What bodies walk into, centred on `center`; none for what lies flat.
    pub fn footprint(&self, center: Vec2) -> Option<Footprint> {
        match self.prop.base() {
            Base::Flat(_) => None,
            _ => Some(self.reach(center)),
        }
    }

    /// What of the floor it covers, solid or flat, centred on `center`.
    pub fn reach(&self, center: Vec2) -> Footprint {
        let at = center + self.at;
        match self.prop.base() {
            Base::Round(radius) => Footprint::Circle { center: at, radius },
            Base::Box(_) | Base::Flat(_) => {
                let h = self.half();
                Footprint::Aabb(Aabb2 {
                    min: at - h,
                    max: at + h,
                })
            }
        }
    }
}

const fn p(prop: Prop, x: f32, y: f32, turns: u8) -> Placed {
    Placed {
        prop,
        at: Vec2::new(x, y),
        turns,
    }
}

/// A desk and the chair before it, south of it, turned to face it.
const fn seat(desk: Prop, x: f32, y: f32) -> [Placed; 2] {
    [p(desk, x, y, 0), p(Prop::Chair, x, y - 0.7, 2)]
}

const BEDROOM: &[Placed] = &[
    p(Prop::Bed, -2.6, 1.9, 0),
    p(Prop::Lamp, -1.2, 3.0, 0),
    p(Prop::Desk, 2.6, 2.95, 0),
    p(Prop::Chair, 2.6, 2.2, 2),
    p(Prop::Wardrobe, 3.5, -1.5, 1),
    p(Prop::Bookshelf, -3.55, -1.3, 3),
    p(Prop::Rug, 0.0, 0.2, 0),
    p(Prop::Door, 0.4, 3.3, 0),
];

const LIBRARY: &[Placed] = &[
    p(Prop::Bookshelf, -10.0, 9.5, 0),
    p(Prop::Bookshelf, -5.0, 9.5, 0),
    p(Prop::Bookshelf, 0.0, 9.5, 0),
    p(Prop::Bookshelf, 5.0, 9.5, 0),
    p(Prop::Bookshelf, 10.0, 9.5, 0),
    p(Prop::Bookshelf, -9.0, 5.5, 0),
    p(Prop::Bookshelf, -4.5, 5.5, 0),
    p(Prop::Bookshelf, 4.5, 5.5, 0),
    p(Prop::Bookshelf, 9.0, 5.5, 0),
    p(Prop::Bookshelf, -9.0, 2.5, 0),
    p(Prop::Bookshelf, 9.0, 2.5, 0),
    p(Prop::ReadingTable, -6.0, -2.0, 0),
    p(Prop::Chair, -6.6, -3.0, 2),
    p(Prop::Chair, -5.4, -3.0, 2),
    p(Prop::Chair, -6.6, -1.0, 0),
    p(Prop::Chair, -5.4, -1.0, 0),
    p(Prop::ReadingTable, 6.0, -2.0, 0),
    p(Prop::Chair, 5.4, -3.0, 2),
    p(Prop::Chair, 6.6, -3.0, 2),
    p(Prop::Chair, 5.4, -1.0, 0),
    p(Prop::Chair, 6.6, -1.0, 0),
    p(Prop::Counter, -10.0, -7.0, 0),
    p(Prop::Plant, 12.8, -8.8, 0),
    p(Prop::Plant, -12.8, 8.8, 0),
    p(Prop::Rug, 0.0, 1.0, 0),
];

const GYM: &[Placed] = &[
    p(Prop::Treadmill, -11.0, 7.8, 0),
    p(Prop::Treadmill, -9.0, 7.8, 0),
    p(Prop::Treadmill, -7.0, 7.8, 0),
    p(Prop::Treadmill, -5.0, 7.8, 0),
    p(Prop::WeightBench, 4.0, 5.0, 0),
    p(Prop::WeightBench, 7.0, 5.0, 0),
    p(Prop::WeightBench, 10.0, 5.0, 0),
    p(Prop::DumbbellRack, 7.0, 9.4, 0),
    p(Prop::Mat, -8.0, 1.0, 0),
    p(Prop::Mat, -5.0, 1.0, 0),
    p(Prop::Mat, -2.0, 1.0, 0),
    p(Prop::PunchBag, 11.0, -2.0, 0),
    p(Prop::PunchBag, 11.0, -5.0, 0),
    p(Prop::Bench, -13.3, -5.0, 3),
    p(Prop::Bench, -13.3, -1.0, 3),
];

const SCHOOL: &[Placed] = &{
    let mut out = [p(Prop::Rug, 0.0, 0.0, 0); 38];
    out[0] = p(Prop::Whiteboard, 0.0, 11.75, 0);
    out[1] = p(Prop::Desk, 0.0, 9.6, 2);
    out[2] = p(Prop::Chair, 0.0, 10.4, 0);
    out[3] = p(Prop::Lockers, -15.5, -8.0, 3);
    out[4] = p(Prop::Lockers, -15.5, -3.5, 3);
    out[5] = p(Prop::Lockers, -15.5, 1.0, 3);
    out[6] = p(Prop::Bench, 15.5, -6.0, 1);
    out[7] = p(Prop::Plant, 15.2, 11.2, 0);
    let xs = [-6.0, -3.0, 0.0, 3.0, 6.0];
    let ys = [2.0, 4.5, 7.0];
    let mut i = 8;
    let mut row = 0;
    while row < ys.len() {
        let mut col = 0;
        while col < xs.len() {
            let [d, c] = seat(Prop::SchoolDesk, xs[col], ys[row]);
            out[i] = d;
            out[i + 1] = c;
            i += 2;
            col += 1;
        }
        row += 1;
    }
    out
};

const MALL: &[Placed] = &[
    p(Prop::Fountain, 0.0, 2.0, 0),
    p(Prop::Counter, -12.0, 8.5, 0),
    p(Prop::Counter, 12.0, 8.5, 0),
    p(Prop::ClothesRack, -15.0, 0.0, 1),
    p(Prop::ClothesRack, -15.0, 3.5, 1),
    p(Prop::ClothesRack, -11.0, 0.0, 1),
    p(Prop::ClothesRack, -11.0, 3.5, 1),
    p(Prop::Kiosk, 11.0, 0.0, 0),
    p(Prop::Bench, -4.0, -3.0, 0),
    p(Prop::Bench, 4.0, -3.0, 0),
    p(Prop::Plant, -6.0, 2.0, 0),
    p(Prop::Plant, 6.0, 2.0, 0),
    p(Prop::Plant, -17.0, -11.0, 0),
    p(Prop::Plant, 17.0, -11.0, 0),
];

const PARTY: &[Placed] = &[
    p(Prop::DanceFloor, 0.0, 3.0, 0),
    p(Prop::DjBooth, 0.0, 8.8, 0),
    p(Prop::Speaker, -2.6, 9.0, 0),
    p(Prop::Speaker, 2.6, 9.0, 0),
    p(Prop::Sofa, -10.8, 0.0, 3),
    p(Prop::Sofa, -10.8, 4.0, 3),
    p(Prop::SnackTable, 10.8, 3.0, 1),
    p(Prop::Plant, 11.0, -8.8, 0),
    p(Prop::Plant, -11.0, -8.8, 0),
];

const PARK: &[Placed] = &[
    p(Prop::Path, 0.0, -9.0, 0),
    p(Prop::Path, 0.0, -6.0, 0),
    p(Prop::Path, 0.0, -3.0, 0),
    p(Prop::Path, 0.0, 0.0, 0),
    p(Prop::Path, 0.0, 3.0, 0),
    p(Prop::Pond, 0.0, 9.0, 0),
    p(Prop::Bench, -3.5, 3.0, 3),
    p(Prop::Bench, 3.5, 3.0, 1),
    p(Prop::Tree, -15.0, 10.0, 0),
    p(Prop::Tree, -10.0, 14.0, 0),
    p(Prop::Tree, -18.0, -5.0, 0),
    p(Prop::Tree, 15.0, 12.0, 0),
    p(Prop::Tree, 18.0, -2.0, 0),
    p(Prop::Tree, 12.0, -10.0, 0),
    p(Prop::Tree, -12.0, -12.0, 0),
    p(Prop::Tree, 8.0, 15.0, 0),
    p(Prop::Tree, -5.0, 15.5, 0),
    p(Prop::Tree, 17.0, 6.0, 0),
    p(Prop::Bush, -6.0, -8.0, 0),
    p(Prop::Bush, 6.0, -6.0, 0),
    p(Prop::Bush, -16.0, 2.0, 0),
    p(Prop::Bush, 14.0, 3.0, 0),
];

/// Every prop of `place`, from its site's centre.
pub fn layout(place: Place) -> &'static [Placed] {
    match place {
        Place::Bedroom => BEDROOM,
        Place::Library => LIBRARY,
        Place::Gym => GYM,
        Place::School => SCHOOL,
        Place::Mall => MALL,
        Place::Party => PARTY,
        Place::Park => PARK,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::physics::BODY_RADIUS;
    use crate::place::{WALL, Where};

    fn solid(p: &Placed) -> bool {
        !matches!(p.prop.base(), Base::Flat(_))
    }

    #[test]
    fn every_prop_stands_inside_its_walls() {
        for place in Place::ALL {
            let room = place.half() - Vec2::new(WALL, WALL);
            for q in layout(place) {
                let far = q.at.abs() + q.half();
                assert!(
                    far.x <= room.x && far.y <= room.y,
                    "{place:?} {q:?} reaches {far:?}"
                );
            }
        }
    }

    #[test]
    fn no_two_solid_props_overlap() {
        for place in Place::ALL {
            let solids: Vec<&Placed> = layout(place).iter().filter(|q| solid(q)).collect();
            for (i, a) in solids.iter().enumerate() {
                for b in &solids[i + 1..] {
                    let gap = (a.at - b.at).abs() - a.half() - b.half();
                    assert!(
                        gap.x >= 0.0 || gap.y >= 0.0,
                        "{place:?}: {a:?} overlaps {b:?}"
                    );
                }
            }
        }
    }

    #[test]
    fn you_arrive_with_room_to_walk_forward() {
        for place in Place::ALL {
            let site = Where::public(place).site();
            for step in 0..6 {
                let p = site.spawn + Vec2::new(0.0, step as f32 * 0.5);
                for s in &site.solids {
                    assert!(
                        s.distance(p) > BODY_RADIUS,
                        "{place:?}: blocked {} m ahead by {s:?}",
                        step as f32 * 0.5
                    );
                }
            }
        }
    }

    #[test]
    fn a_site_walks_into_its_solid_props_and_over_its_flat_ones() {
        let site = Where::public(Place::Party).site();
        let props = layout(Place::Party);
        assert_eq!(
            site.solids.len(),
            4 + props.iter().filter(|q| solid(q)).count()
        );
        let floor = site.center
            + props
                .iter()
                .find(|q| q.prop == Prop::DanceFloor)
                .expect("a dance floor")
                .at;
        assert!(site.solids.iter().all(|s| s.distance(floor) > BODY_RADIUS));
        let booth = site.center
            + props
                .iter()
                .find(|q| q.prop == Prop::DjBooth)
                .expect("a DJ")
                .at;
        assert!(site.solids.iter().any(|s| s.distance(booth) == 0.0));
    }
}
