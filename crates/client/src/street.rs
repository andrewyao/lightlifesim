//! The street you walk down between places. The room only times the trip;
//! the street is drawn here alone, with you walking up its sidewalk from
//! the place you left toward the one you are headed for.
//!
//! You walk north (+z) along the sidewalk at x = 0. The road runs on your
//! left, houses stand on both sides, and side streets cross your way at
//! zebra crossings. The place you are headed for closes the street's end.

use lightrender::{Environment, Instance, Material, Shape};
use game::physics::WALK_SPEED;
use game::{Body, Place, Placed, Prop, Vec2, Way};
use glam::Vec3;

use crate::draw::{MARKER, finish};

/// Far from every site, so nothing of a place is ever drawn here.
const ORIGIN: Vec2 = Vec2::new(-5000.0, 0.0);

/// Sidewalk to sidewalk, a walk's length: you cover it at walking pace.
pub fn length() -> f32 {
    WALK_SPEED * Way::Walk.seconds() as f32
}

/// Where you are `done` (0 to 1) of the way along, facing up the street.
pub fn body(done: f64) -> Body {
    Body {
        pos: ORIGIN + Vec2::new(0.0, length() * done as f32),
        yaw: 0.0,
        ..Body::default()
    }
}

const SIDEWALK: [f32; 3] = [0.7, 0.69, 0.66];
const CURB: [f32; 3] = [0.8, 0.8, 0.78];
const ROAD: [f32; 3] = [0.24, 0.24, 0.26];
const PAINT: [f32; 3] = [0.95, 0.95, 0.92];
const LANE: [f32; 3] = [0.95, 0.8, 0.25];
const LAWN: [f32; 3] = [0.4, 0.62, 0.3];
const POLE: [f32; 3] = [0.25, 0.27, 0.3];
const LAMP: [f32; 3] = [1.0, 0.92, 0.7];
const GLASS: [f32; 3] = [0.3, 0.42, 0.55];
const DOOR: [f32; 3] = [0.4, 0.26, 0.18];
const ROOF: [f32; 3] = [0.35, 0.3, 0.3];

/// House walls, picked in turn down each side.
const HOUSES: [([f32; 3], Material); 6] = [
    ([0.86, 0.72, 0.56], Material::Plaster),
    ([0.62, 0.36, 0.3], Material::Brick),
    ([0.7, 0.8, 0.88], Material::Plaster),
    ([0.92, 0.86, 0.66], Material::Plaster),
    ([0.55, 0.42, 0.36], Material::Brick),
    ([0.78, 0.86, 0.72], Material::Plaster),
];

/// Your sidewalk's far edge; the road starts at the curb past it.
const WALK_HALF: f32 = 1.5;
const ROAD_FROM: f32 = 1.5;
const ROAD_TO: f32 = 9.5;
/// The far sidewalk, then the lawns and houses past it.
const FAR_WALK_TO: f32 = 12.5;
/// Where front lawns end and houses begin, on your side and across.
const NEAR_FRONT: f32 = -3.5;
const FAR_FRONT: f32 = 14.5;
/// Side streets cross here, as fractions of the way, and are this wide.
const CROSSINGS: [f32; 2] = [0.34, 0.68];
const SIDE_WIDTH: f32 = 8.0;
/// Each house's frontage, along the street.
const LOT: f32 = 11.0;

/// The street, ending at `to`'s door.
pub fn instances(to: Place) -> Vec<Instance> {
    let len = length();
    let crossings: Vec<f32> = CROSSINGS.iter().map(|f| f * len).collect();
    let on_crossing = |z: f32, margin: f32| {
        crossings
            .iter()
            .any(|c| (z - c).abs() < SIDE_WIDTH / 2.0 + margin)
    };
    let mut out = Vec::new();
    let o = Vec3::new(ORIGIN.x, 0.0, ORIGIN.y);
    let mut put = |shape: Shape, at: [f32; 3], size: [f32; 3], color: [f32; 3], m: Material| {
        out.push(
            Instance::new(shape, o + Vec3::from(at), Vec3::from(size), 0.0, color).with_material(m),
        );
    };
    let (back, front) = (-20.0, len + 30.0);
    let span = front - back;
    let mid = (back + front) / 2.0;

    put(
        Shape::Box,
        [0.0, -0.06, mid],
        [400.0, 0.1, span + 200.0],
        LAWN,
        Material::Grass,
    );
    put(
        Shape::Box,
        [(ROAD_FROM + ROAD_TO) / 2.0, 0.005, mid],
        [ROAD_TO - ROAD_FROM, 0.02, span],
        ROAD,
        Material::Asphalt,
    );
    for (x0, x1) in [(-WALK_HALF, WALK_HALF), (ROAD_TO, FAR_WALK_TO)] {
        put(
            Shape::Box,
            [(x0 + x1) / 2.0, 0.06, mid],
            [x1 - x0, 0.12, span],
            SIDEWALK,
            Material::Concrete,
        );
    }
    for x in [ROAD_FROM, ROAD_TO] {
        put(
            Shape::Box,
            [x, 0.08, mid],
            [0.18, 0.16, span],
            CURB,
            Material::Concrete,
        );
    }
    // The road's centre line, dashed, gapped at each crossing.
    let centre = (ROAD_FROM + ROAD_TO) / 2.0;
    let mut z = back;
    while z < front {
        if !on_crossing(z, 1.0) {
            put(
                Shape::Box,
                [centre, 0.02, z],
                [0.15, 0.02, 2.0],
                LANE,
                Material::Plain,
            );
        }
        z += 4.0;
    }

    for &c in &crossings {
        // The side street, off to both sides, over the sidewalks.
        put(
            Shape::Box,
            [0.0, 0.14, c],
            [400.0, 0.02, SIDE_WIDTH],
            ROAD,
            Material::Asphalt,
        );
        // Zebra stripes where your way crosses it, and where the far
        // sidewalk does.
        for x0 in [-WALK_HALF, ROAD_TO] {
            let mut x = x0 + 0.3;
            while x < x0 + 3.0 {
                put(
                    Shape::Box,
                    [x, 0.16, c],
                    [0.45, 0.02, SIDE_WIDTH - 1.0],
                    PAINT,
                    Material::Plain,
                );
                x += 0.9;
            }
        }
        // A stop line on the main road each side of the side street.
        put(
            Shape::Box,
            [centre, 0.02, c - SIDE_WIDTH / 2.0 - 0.8],
            [ROAD_TO - ROAD_FROM, 0.02, 0.3],
            PAINT,
            Material::Plain,
        );
        put(
            Shape::Box,
            [centre, 0.02, c + SIDE_WIDTH / 2.0 + 0.8],
            [ROAD_TO - ROAD_FROM, 0.02, 0.3],
            PAINT,
            Material::Plain,
        );
    }

    // Houses down both sides, facing the street, none on a side street.
    for (side, front_x) in [(-1.0f32, NEAR_FRONT), (1.0, FAR_FRONT)] {
        let mut z = back + LOT / 2.0;
        let mut i = if side < 0.0 { 0 } else { 3 };
        while z < len - 4.0 {
            if !on_crossing(z, LOT / 2.0) {
                house(&mut put, side, front_x, z, i);
                i += 1;
            }
            z += LOT;
        }
    }

    // Lamps along both curbs, trees along your lawn and the far one.
    let mut z = back + 6.0;
    while z < len {
        if !on_crossing(z, 1.5) {
            lamp(&mut put, ROAD_FROM - 0.4, z);
            lamp(&mut put, ROAD_TO + 0.4, z + 10.0);
        }
        z += 20.0;
    }
    let mut trees = Vec::new();
    let mut z = back + 12.0;
    while z < len - 6.0 {
        if !on_crossing(z, 3.0) {
            trees.push(Placed {
                prop: Prop::Tree,
                at: Vec2::new(-2.6, z),
                turns: 0,
            });
            trees.push(Placed {
                prop: Prop::Tree,
                at: Vec2::new(FAR_WALK_TO + 1.0, z + 7.0),
                turns: 0,
            });
        }
        z += 15.0;
    }
    for q in &trees {
        crate::furniture::prop_instances(q, ORIGIN, &mut out);
    }

    destination(&mut out, to, o + Vec3::Z * (len + 3.0));
    out
}

type Put<'a> = dyn FnMut(Shape, [f32; 3], [f32; 3], [f32; 3], Material) + 'a;

/// A house on `side` of the street (-1 yours, 1 across), its front at
/// `front_x`, centred `z` along.
fn house(put: &mut Put<'_>, side: f32, front_x: f32, z: f32, i: usize) {
    let (wall, material) = HOUSES[i % HOUSES.len()];
    let tall = [5.0, 7.5, 6.0, 9.0][i % 4];
    let (wide, deep) = (LOT - 1.5, 9.0);
    let cx = front_x + side * deep / 2.0;
    put(
        Shape::Box,
        [cx, tall / 2.0, z],
        [deep, tall, wide],
        wall,
        material,
    );
    put(
        Shape::Box,
        [cx, tall + 0.15, z],
        [deep + 0.4, 0.3, wide + 0.4],
        ROOF,
        Material::Concrete,
    );
    // The face toward the street: a door and a row of windows per floor.
    let face = front_x - side * 0.03;
    put(
        Shape::Box,
        [face, 1.05, z],
        [0.08, 2.1, 1.1],
        DOOR,
        Material::Wood,
    );
    let mut y = 1.6;
    while y + 1.0 < tall {
        for dz in [-3.0, 3.0] {
            put(
                Shape::Box,
                [face, y, z + dz],
                [0.08, 1.1, 1.4],
                GLASS,
                Material::Metal,
            );
        }
        y += 2.6;
    }
}

fn lamp(put: &mut Put<'_>, x: f32, z: f32) {
    put(
        Shape::Cylinder,
        [x, 2.1, z],
        [0.12, 4.2, 0.12],
        POLE,
        Material::Metal,
    );
    put(
        Shape::Sphere,
        [x, 4.3, z],
        [0.4, 0.4, 0.4],
        LAMP,
        Material::Glow,
    );
}

/// The front of the place you are headed for, across the street's end at
/// `at`, in its own walls' colour, with a glowing sign over the door.
fn destination(out: &mut Vec<Instance>, to: Place, at: Vec3) {
    let (material, wall) = finish(to).wall;
    let (wide, tall, deep) = (30.0, if to == Place::Bedroom { 7.0 } else { 10.0 }, 12.0);
    let mut put = |shape: Shape, d: [f32; 3], size: [f32; 3], color: [f32; 3], m: Material| {
        out.push(
            Instance::new(shape, at + Vec3::from(d), Vec3::from(size), 0.0, color).with_material(m),
        );
    };
    put(
        Shape::Box,
        [4.0, tall / 2.0, deep / 2.0],
        [wide, tall, deep],
        wall,
        material,
    );
    put(
        Shape::Box,
        [4.0, tall + 0.2, deep / 2.0],
        [wide + 0.6, 0.4, deep + 0.6],
        ROOF,
        Material::Concrete,
    );
    put(
        Shape::Box,
        [0.0, 1.4, -0.03],
        [2.4, 2.8, 0.1],
        DOOR,
        Material::Wood,
    );
    put(
        Shape::Box,
        [0.0, 3.6, -0.1],
        [6.0, 0.9, 0.2],
        MARKER,
        Material::Glow,
    );
    for dx in [-9.0, -5.0, 5.0, 9.0, 13.0] {
        put(
            Shape::Box,
            [dx, 2.0, -0.03],
            [2.2, 1.6, 0.08],
            GLASS,
            Material::Metal,
        );
        put(
            Shape::Box,
            [dx, 5.6, -0.03],
            [2.2, 1.6, 0.08],
            GLASS,
            Material::Metal,
        );
    }
}

/// An afternoon outdoors, far enough to see your destination from the start.
pub fn environment() -> Environment {
    Environment {
        fog: [60.0, 200.0],
        ..Environment::default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn you_walk_the_street_at_walking_pace_from_one_end_to_the_other() {
        let (start, end) = (body(0.0).pos, body(1.0).pos);
        let seconds = start.distance(end) / WALK_SPEED;
        assert!((seconds - Way::Walk.seconds() as f32).abs() < 1e-3);
        assert!(end.y > start.y, "up the street, the way you face");
    }

    #[test]
    fn the_street_ends_at_the_place_you_are_headed_for() {
        let sign = |to| {
            instances(to)
                .iter()
                .filter(|i| i.material == Material::Glow && i.color == MARKER)
                .count()
        };
        for to in Place::ALL {
            assert_eq!(sign(to), 1, "{to:?}");
        }
        let end = ORIGIN.y + length();
        for to in Place::ALL {
            let wall = finish(to).wall.1;
            assert!(
                instances(to)
                    .iter()
                    .any(|i| i.color == wall && i.model.w_axis.z > end),
                "{to:?}'s front stands past the street's end"
            );
        }
    }
}
