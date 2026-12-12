//! One fixed step of walking on a flat floor, shared by the room and the
//! client's prediction, so both move a body the same way.

use crate::geom::{Footprint, Vec2, facing, right};
use crate::model::{Body, Input, TICK_HZ};

/// A person's radius on the floor.
pub const BODY_RADIUS: f32 = 0.35;
/// Metres per second on the flat.
pub const WALK_SPEED: f32 = 4.5;
/// Metres per second per second.
pub const GRAVITY: f32 = 20.0;
/// Leaving the floor at this rises about 0.9 m.
pub const JUMP_SPEED: f32 = 6.0;

const DT: f32 = 1.0 / TICK_HZ as f32;

/// Moves `body` one tick by `input`, sliding along `solids`.
pub fn step(body: Body, input: &Input, solids: &[Footprint]) -> Body {
    let dir = facing(input.yaw) * input.mv.x + right(input.yaw) * input.mv.y;
    let pos = slide(
        body.pos,
        body.pos + dir * (WALK_SPEED * DT),
        BODY_RADIUS,
        solids,
    );
    let standing = body.z <= 0.0 && body.vz <= 0.0;
    let mut vz = if standing && input.jump {
        JUMP_SPEED
    } else {
        body.vz
    };
    let mut z = body.z;
    if !standing || vz > 0.0 {
        vz -= GRAVITY * DT;
        z += vz * DT;
    }
    if z <= 0.0 {
        z = 0.0;
        vz = 0.0;
    }
    Body {
        pos,
        yaw: input.yaw,
        z,
        vz,
    }
}

/// Where a body of `radius` heading from `from` to `to` ends up, pushed
/// clear of every solid.
pub fn slide(from: Vec2, to: Vec2, radius: f32, solids: &[Footprint]) -> Vec2 {
    let reach = from.distance(to) + radius + 0.5;
    let near: Vec<&Footprint> = solids
        .iter()
        .filter(|s| s.distance(from) <= reach)
        .collect();
    let mut p = to;
    for _ in 0..3 {
        let mut moved = false;
        for s in &near {
            let q = s.clear(p, radius);
            if q != p {
                p = q;
                moved = true;
            }
        }
        if !moved {
            break;
        }
    }
    p
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::Tick;
    use crate::place::{Place, Where};

    fn walk(yaw: f32) -> Input {
        Input {
            tick: Tick(1),
            mv: Vec2::new(1.0, 0.0),
            yaw,
            jump: false,
        }
    }

    #[test]
    fn walking_moves_a_tick_of_pace_and_a_wall_stops_it() {
        let site = Where::public(Place::Gym).site();
        let start = Body {
            pos: site.center,
            ..Body::default()
        };
        let b = step(start, &walk(0.0), &site.solids);
        assert!((b.pos.distance(start.pos) - WALK_SPEED * DT).abs() < 1e-4);
        let mut b = start;
        for _ in 0..200 {
            b = step(b, &walk(0.0), &site.solids);
        }
        assert!(site.contains(b.pos), "the north wall holds it in");
        assert!(b.pos.y < site.center.y + site.half.y - BODY_RADIUS + 0.01);
    }

    #[test]
    fn a_jump_rises_and_comes_back_to_the_floor() {
        let mut b = Body::default();
        let jump = Input {
            jump: true,
            ..Input::default()
        };
        b = step(b, &jump, &[]);
        assert!(b.z > 0.0);
        let mut top: f32 = 0.0;
        for _ in 0..40 {
            b = step(b, &Input::default(), &[]);
            top = top.max(b.z);
        }
        assert!(top > 0.7 && top < 1.2, "rose {top}");
        assert_eq!((b.z, b.vz), (0.0, 0.0));
    }
}
