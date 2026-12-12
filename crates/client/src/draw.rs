//! What a frame draws: the place you are in, everyone in it, and the
//! camera behind you. Pure, so native examples render the same scene the
//! browser does.

use lightrender::figure::{Character, Cut, Figure, Outfit, Paint, Pose};
use lightrender::{Environment, FollowCamera, Grade, Instance, Material, OrbitCamera, Shape};
use game::model::{Build, Style};
use game::{ActorId, ActorState, Body, Kind, Look, Place, Site, ViewState, Where};
use glam::Vec3;

use crate::gait::Gaits;

/// Skin tones, lightest to darkest.
pub const SKIN: [[f32; 3]; game::model::SKIN_TONES as usize] = [
    [0.98, 0.86, 0.76],
    [0.94, 0.78, 0.64],
    [0.87, 0.68, 0.52],
    [0.78, 0.58, 0.42],
    [0.66, 0.47, 0.33],
    [0.55, 0.38, 0.26],
    [0.43, 0.29, 0.2],
    [0.3, 0.2, 0.14],
];

pub const HAIR: [[f32; 3]; game::model::HAIR_COLORS as usize] = [
    [0.08, 0.06, 0.05],
    [0.3, 0.19, 0.11],
    [0.52, 0.34, 0.18],
    [0.86, 0.7, 0.42],
    [0.66, 0.26, 0.12],
    [0.62, 0.62, 0.64],
    [0.35, 0.45, 0.85],
    [0.88, 0.42, 0.62],
];

pub const CLOTH: [[f32; 3]; game::model::CLOTH_COLORS as usize] = [
    [0.38, 0.62, 0.86],
    [0.14, 0.14, 0.16],
    [0.2, 0.32, 0.62],
    [0.72, 0.18, 0.18],
    [0.22, 0.52, 0.3],
    [0.95, 0.72, 0.2],
    [0.52, 0.3, 0.66],
    [0.95, 0.52, 0.62],
    [0.45, 0.48, 0.52],
    [0.12, 0.5, 0.55],
];

/// How tall walls stand indoors, and the park's fence.
pub const WALL_HEIGHT: f32 = 2.6;
pub const FENCE_HEIGHT: f32 = 1.0;

/// Where an actor's feet are.
pub fn feet(b: Body) -> Vec3 {
    Vec3::new(b.pos.x, b.z, b.pos.y)
}

/// A person's figure, as their look and their gait say.
pub fn figure(a: &ActorState, pose: Pose) -> Figure {
    figure_of(a.look, feet(a.body), a.body.yaw, pose)
}

pub fn figure_of(look: Look, feet: Vec3, yaw: f32, pose: Pose) -> Figure {
    Figure {
        character: if look.female {
            Character::Woman
        } else {
            Character::Man
        },
        outfit: Outfit::Bare,
        feet,
        yaw,
        paint: paint_of(look),
        pose,
        scale: PERSON_SCALE,
    }
}

/// How much taller than the figures were baked (`lightrender::AVATAR_HEIGHT`)
/// people stand: about 1.6 m, a 14 year old.
pub const PERSON_SCALE: f32 = 1.63;

/// The kit's bodies are grown superheroes. A teenager has a bigger head
/// for their size, narrower shoulders, and far less muscle.
const TEEN_HEAD: f32 = 1.12;
const TEEN_SHOULDERS: f32 = 0.78;

/// White trainers, and dark shoes.
const TRAINERS: [f32; 3] = [0.88, 0.88, 0.86];
const SHOES: [f32; 3] = [0.16, 0.13, 0.12];

/// How a look paints a figure: its palettes' colours, where its style's
/// clothes end, and how thick its build is.
pub fn paint_of(look: Look) -> Paint {
    let (cut, shoes) = match look.style {
        // A T-shirt and jeans.
        Style::Casual => (
            Cut {
                sleeve: 0.5,
                leg: 2.0,
                waist: 0.3,
                collar: 0.0,
            },
            TRAINERS,
        ),
        // A vest and shorts.
        Style::Sporty => (
            Cut {
                sleeve: -0.3,
                leg: 0.55,
                waist: 0.3,
                collar: 0.0,
            },
            TRAINERS,
        ),
        // A long hoodie and trousers.
        Style::Street => (
            Cut {
                sleeve: 1.95,
                leg: 2.0,
                waist: -0.4,
                collar: 0.35,
            },
            SHOES,
        ),
        // A polo shirt and knee-length chinos.
        Style::Preppy => (
            Cut {
                sleeve: 0.6,
                leg: 1.15,
                waist: 0.4,
                collar: 0.25,
            },
            SHOES,
        ),
    };
    Paint {
        skin: SKIN[usize::from(look.skin % game::model::SKIN_TONES)],
        hair: HAIR[usize::from(look.hair % game::model::HAIR_COLORS)],
        top: CLOTH[usize::from(look.top % game::model::CLOTH_COLORS)],
        bottom: CLOTH[usize::from(look.bottom % game::model::CLOTH_COLORS)],
        shoes,
        cut,
        hairdo: look.hairdo % game::model::HAIRDOS,
        girth: match look.build {
            Build::Slim => [0.92, 0.95],
            Build::Average => [1.0, 1.05],
            Build::Athletic => [1.05, 1.12],
            Build::Heavy => [1.25, 1.2],
        },
        head: TEEN_HEAD,
        shoulders: TEEN_SHOULDERS,
    }
}

/// What the floor and walls of each place are made of, and their colours.
pub(crate) struct Finish {
    pub(crate) floor: (Material, [f32; 3]),
    pub(crate) wall: (Material, [f32; 3]),
}

pub(crate) fn finish(place: Place) -> Finish {
    let f = |floor: (Material, [f32; 3]), wall: (Material, [f32; 3])| Finish { floor, wall };
    match place {
        Place::Bedroom => f(
            (Material::Wood, [0.72, 0.56, 0.4]),
            (Material::Plaster, [0.62, 0.74, 0.86]),
        ),
        Place::Library => f(
            (Material::Wood, [0.5, 0.34, 0.22]),
            (Material::Plaster, [0.86, 0.8, 0.66]),
        ),
        Place::Gym => f(
            (Material::Concrete, [0.32, 0.34, 0.38]),
            (Material::Brick, [0.62, 0.36, 0.3]),
        ),
        Place::School => f(
            (Material::Tile, [0.82, 0.82, 0.78]),
            (Material::Plaster, [0.92, 0.88, 0.7]),
        ),
        Place::Mall => f(
            (Material::Tile, [0.92, 0.9, 0.86]),
            (Material::Plaster, [0.95, 0.95, 0.95]),
        ),
        Place::Party => f(
            (Material::Wood, [0.36, 0.24, 0.2]),
            (Material::Plaster, [0.3, 0.22, 0.42]),
        ),
        Place::Park => f(
            (Material::Grass, [0.4, 0.62, 0.3]),
            (Material::Wood, [0.55, 0.4, 0.26]),
        ),
    }
}

/// The floor and walls of `site`, seen from `eye`. A wall with the eye
/// outside it is left out, so the camera looks into the room past it.
pub fn site_instances(site: &Site, eye: Vec3) -> Vec<Instance> {
    let fin = finish(site.at.place);
    let c = site.center;
    let mut out = vec![
        Instance::new(
            Shape::Box,
            Vec3::new(c.x, -0.05 + 0.006, c.y),
            Vec3::new(site.half.x * 2.0 + 0.6, 0.1, site.half.y * 2.0 + 0.6),
            0.0,
            fin.floor.1,
        )
        .with_material(fin.floor.0),
    ];
    let tall = if site.at.place.outdoor() {
        FENCE_HEIGHT
    } else {
        WALL_HEIGHT
    };
    for s in &site.solids {
        if let game::Footprint::Segment { a, b, radius } = *s {
            let mid = (a + b) * 0.5;
            let inward = site.center - mid;
            if (eye.x - mid.x) * inward.x + (eye.z - mid.y) * inward.y < 0.0 {
                continue;
            }
            let len = a.distance(b) + radius * 2.0;
            let yaw = game::geom::yaw_toward(b - a);
            out.push(
                Instance::new(
                    Shape::Box,
                    Vec3::new(mid.x, tall / 2.0, mid.y),
                    Vec3::new(radius * 2.0, tall, len),
                    yaw,
                    fin.wall.1,
                )
                .with_material(fin.wall.0),
            );
        }
    }
    for q in site.props {
        crate::furniture::prop_instances(q, c, &mut out);
    }
    out
}

/// The light and air of a place: open sky in the park, a lit room indoors.
pub fn environment(place: Place) -> Environment {
    if place.outdoor() {
        return Environment {
            fog: [60.0, 160.0],
            ..Environment::default()
        };
    }
    let party = place == Place::Party;
    Environment {
        sky: if party {
            [0.1, 0.07, 0.16]
        } else {
            [0.86, 0.84, 0.8]
        },
        ground: [0.3, 0.3, 0.32],
        sun: Vec3::new(0.3, 1.0, 0.45),
        sun_color: if party {
            [0.75, 0.55, 0.95]
        } else {
            [1.0, 0.97, 0.92]
        },
        haze: [1.0, 0.98, 0.95, 0.0],
        ground_material: Material::Plain,
        fog: [80.0, 200.0],
        grade: Grade::NONE,
    }
}

/// How far along `from`..`to` the line first meets a wall, or infinity if
/// it meets none: what `FollowCamera::free_distance` needs to keep the eye
/// inside the room.
pub fn clip(site: &Site, from: Vec3, to: Vec3) -> f32 {
    let len = from.distance(to);
    let tall = if site.at.place.outdoor() {
        FENCE_HEIGHT
    } else {
        WALL_HEIGHT
    };
    let p = game::Vec2::new(from.x, from.z);
    let d = game::Vec2::new(to.x - from.x, to.z - from.z);
    site.solids
        .iter()
        .filter_map(|s| s.line_span(p, d))
        .filter_map(|(enter, exit)| {
            let t = enter.max(0.0);
            // Over the top of the wall the line is clear.
            let y = from.y + (to.y - from.y) * t;
            (t <= 1.0 && exit >= 0.0 && y < tall).then_some(t * len)
        })
        .fold(f32::INFINITY, f32::min)
}

/// Third person, behind and above you, looking along `yaw`, at `eye_z`:
/// your feet's height, eased so a jump does not jolt the view.
pub fn follow(body: Body, eye_z: f32, yaw: f32, look: f32) -> FollowCamera {
    FollowCamera {
        pitch: 0.45,
        distance: 5.0,
        look,
        ..FollowCamera::new(Vec3::new(body.pos.x, eye_z, body.pos.y), yaw)
    }
}

/// `eye` eased `dt_ms` on toward the feet's height `z`.
pub fn ease_eye(eye: Option<f32>, z: f32, dt_ms: f64) -> f32 {
    match eye {
        Some(e) => e + (z - e) * (1.0 - (-dt_ms / 180.0).exp()) as f32,
        None => z,
    }
}

/// One frame's worth of things to draw, owned so the caller can lend them
/// to a `SceneDraw`.
#[derive(Clone, Debug, Default)]
pub struct Frame {
    pub instances: Vec<Instance>,
    pub figures: Vec<Figure>,
    pub env: Environment,
}

impl Frame {
    pub fn scene(&self, seconds: f32) -> lightrender::SceneDraw<'_> {
        lightrender::SceneDraw {
            instances: &self.instances,
            models: &[],
            figures: &self.figures,
            wedges: &[],
            veils: &[],
            lights: &[],
            env: self.env,
            seconds,
        }
    }
}

/// A look standing alone in a bedroom, turned `yaw` from facing you, and
/// the camera that sees it head to toe: the avatar maker's preview.
pub fn portrait(
    look: Look,
    yaw: f32,
    gaits: &mut Gaits,
    now: f64,
    aspect: f32,
) -> (lightrender::View, Frame) {
    let site = Where::bedroom(0).site();
    let body = Body {
        pos: site.center,
        yaw,
        ..Body::default()
    };
    let me = ActorState {
        id: ActorId(1),
        kind: Kind::Player,
        look,
        at: site.at,
        body,
    };
    let view = ViewState {
        you: me.id,
        me: Some(me),
        others: vec![],
        roster: &[],
        progress: None,
        offers: &[],
        used: &[],
    };
    gaits.update(view.me.iter(), now);
    let camera = OrbitCamera {
        target: feet(body) + Vec3::Y * 0.52 * PERSON_SCALE,
        yaw: std::f32::consts::PI,
        pitch: 0.12,
        distance: 1.25 * PERSON_SCALE,
    }
    .view(aspect);
    let frame = paint(&view, gaits, camera.eye);
    (camera, frame)
}

/// Your place and everyone in it, seen from `eye`.
pub fn paint(view: &ViewState<'_>, gaits: &Gaits, eye: Vec3) -> Frame {
    let Some(me) = view.me else {
        return Frame::default();
    };
    let site = me.at.site();
    let figures = view
        .me
        .iter()
        .chain(view.others.iter())
        .map(|a| figure(a, gaits.pose(a.id)))
        .collect();
    let mut instances = site_instances(&site, eye);
    for o in view.offers {
        if let Some(a) = view.others.iter().find(|a| a.id == o.npc) {
            instances.extend(marker(feet(a.body)));
        }
    }
    Frame {
        instances,
        figures,
        env: environment(me.at.place),
    }
}

/// Where `p` shows on screen from `camera`, as fractions of the width from
/// the left and the height from the top; `None` behind the camera.
pub fn on_screen(camera: &lightrender::View, p: Vec3) -> Option<(f32, f32)> {
    let clip = camera.proj * camera.view * p.extend(1.0);
    if clip.w <= 0.01 {
        return None;
    }
    let (x, y) = (clip.x / clip.w, clip.y / clip.w);
    Some(((x + 1.0) / 2.0, (1.0 - y) / 2.0))
}

/// Over a person's head, where their speech bubble goes.
pub fn over_head(feet: Vec3) -> Vec3 {
    feet + Vec3::Y * 1.08 * PERSON_SCALE
}

/// The colour of the "!" over someone with a problem for you.
pub const MARKER: [f32; 3] = [1.0, 0.82, 0.2];

/// A glowing "!" over the head of whoever stands at `feet`.
pub fn marker(feet: Vec3) -> [Instance; 2] {
    let glow = |shape, at: f32, size: Vec3| Instance {
        material: Material::Glow,
        ..Instance::new(shape, feet + Vec3::Y * at, size, 0.0, MARKER)
    };
    let top = 1.05 * PERSON_SCALE;
    [
        glow(Shape::Capsule, top + 0.62, Vec3::new(0.18, 0.2, 0.18)),
        glow(Shape::Sphere, top + 0.22, Vec3::splat(0.19)),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use game::Where;

    #[test]
    fn a_line_through_a_wall_is_clipped_and_one_over_it_is_not() {
        let site = Where::public(Place::Gym).site();
        let c = site.center;
        let inside = Vec3::new(c.x, 1.5, c.y);
        let out = Vec3::new(c.x, 1.5, c.y - site.half.y - 4.0);
        let hit = clip(&site, inside, out);
        assert!(
            (hit - (site.half.y - game::place::WALL)).abs() < 0.05,
            "{hit}"
        );
        let over = Vec3::new(c.x, WALL_HEIGHT + 1.0, c.y - site.half.y - 4.0);
        let high = Vec3::new(c.x, WALL_HEIGHT + 1.0, c.y);
        assert_eq!(clip(&site, high, over), f32::INFINITY);
        let body = Body {
            pos: site.spawn,
            ..Body::default()
        };
        let cam = follow(body, 0.0, 0.0, 0.0);
        assert_eq!(
            cam.free_distance(|a, b| clip(&site, a, b)),
            cam.distance,
            "the camera sees over the wall behind the spawn"
        );
    }

    #[test]
    fn every_place_has_a_floor_its_furniture_and_four_walls_less_those_the_eye_is_behind() {
        for place in Place::ALL {
            let site = Where::public(place).site();
            let mut furniture = Vec::new();
            for q in site.props {
                let before = furniture.len();
                crate::furniture::prop_instances(q, site.center, &mut furniture);
                assert!(furniture.len() > before, "{place:?}: {q:?} draws nothing");
            }
            let c = Vec3::new(site.center.x, 1.5, site.center.y);
            assert_eq!(
                site_instances(&site, c).len(),
                5 + furniture.len(),
                "{place:?}"
            );
            let behind_south = c - Vec3::Z * (site.half.y + 2.0);
            assert_eq!(
                site_instances(&site, behind_south).len(),
                4 + furniture.len(),
                "{place:?}"
            );
            let _ = environment(place);
        }
    }
}
