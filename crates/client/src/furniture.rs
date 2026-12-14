//! How each prop looks: a handful of the engine's shapes, laid out facing
//! south (-z) as `game::Prop` says, then turned and moved into place.

use game::{Placed, Prop, Vec2};
use glam::{Quat, Vec3};
use lightrender::{Instance, Material, Shape};

const WOOD: [f32; 3] = [0.55, 0.38, 0.24];
const DARK_WOOD: [f32; 3] = [0.36, 0.24, 0.15];
const PALE_WOOD: [f32; 3] = [0.78, 0.64, 0.46];
const METAL: [f32; 3] = [0.62, 0.64, 0.68];
const BLACK: [f32; 3] = [0.1, 0.1, 0.12];
const WHITE: [f32; 3] = [0.92, 0.92, 0.9];
const LEAF: [f32; 3] = [0.25, 0.55, 0.22];
const STONE: [f32; 3] = [0.66, 0.65, 0.62];
const WATER: [f32; 3] = [0.25, 0.5, 0.75];

/// Book spines, cushions, clothes on a rack.
const BRIGHT: [[f32; 3]; 6] = [
    [0.72, 0.2, 0.2],
    [0.2, 0.36, 0.7],
    [0.85, 0.65, 0.2],
    [0.25, 0.55, 0.32],
    [0.55, 0.3, 0.6],
    [0.9, 0.9, 0.85],
];

/// Appends `q`'s shapes, its site centred on `center`.
pub fn prop_instances(q: &Placed, center: Vec2, out: &mut Vec<Instance>) {
    let yaw = q.yaw();
    let turn = Quat::from_rotation_y(yaw);
    let base = Vec3::new(center.x + q.at.x, 0.0, center.y + q.at.y);
    let mut put =
        |shape: Shape, at: [f32; 3], size: [f32; 3], color: [f32; 3], material: Material| {
            let c = base + turn * Vec3::from(at);
            out.push(Instance::new(shape, c, Vec3::from(size), yaw, color).with_material(material));
        };
    use Material::{Concrete, Fabric, Foliage, Glow, Metal, Plain, Stone, Water, Wood};
    use Shape::{Blob, Box, Capsule, Cone, Cylinder, Sphere};
    // Four legs under a top `w` wide, `d` deep, `h` high.
    let legs = |put: &mut dyn FnMut(Shape, [f32; 3], [f32; 3], [f32; 3], Material),
                w: f32,
                d: f32,
                h: f32,
                color,
                material| {
        for (sx, sz) in [(-1.0, -1.0), (1.0, -1.0), (-1.0, 1.0), (1.0, 1.0)] {
            put(
                Box,
                [sx * (w / 2.0 - 0.05), h / 2.0, sz * (d / 2.0 - 0.05)],
                [0.06, h, 0.06],
                color,
                material,
            );
        }
    };
    match q.prop {
        Prop::Bed => {
            put(Box, [0.0, 0.2, 0.0], [2.0, 0.4, 2.2], WOOD, Wood);
            put(Box, [0.0, 0.47, -0.05], [1.9, 0.18, 2.05], WHITE, Fabric);
            put(
                Box,
                [0.0, 0.57, -0.35],
                [1.94, 0.06, 1.45],
                [0.3, 0.45, 0.75],
                Fabric,
            );
            put(Box, [0.0, 0.62, 0.8], [0.9, 0.12, 0.35], WHITE, Fabric);
            put(Box, [0.0, 0.6, 1.07], [2.0, 1.2, 0.08], DARK_WOOD, Wood);
        }
        Prop::Desk | Prop::ReadingTable | Prop::SchoolDesk => {
            let (w, d, color) = match q.prop {
                Prop::Desk => (1.4, 0.7, WOOD),
                Prop::ReadingTable => (2.4, 1.2, DARK_WOOD),
                _ => (0.9, 0.6, PALE_WOOD),
            };
            put(Box, [0.0, 0.73, 0.0], [w, 0.05, d], color, Wood);
            legs(
                &mut put,
                w,
                d,
                0.72,
                if q.prop == Prop::SchoolDesk {
                    METAL
                } else {
                    color
                },
                Wood,
            );
            if q.prop == Prop::Desk {
                put(
                    Box,
                    [0.0, 0.77, 0.05],
                    [0.4, 0.03, 0.28],
                    [0.25, 0.26, 0.3],
                    Metal,
                );
            } else {
                put(Box, [0.15, 0.77, 0.0], [0.25, 0.04, 0.32], BRIGHT[1], Plain);
            }
        }
        Prop::Chair => {
            put(Box, [0.0, 0.45, 0.0], [0.45, 0.05, 0.45], WOOD, Wood);
            put(Box, [0.0, 0.75, 0.2], [0.45, 0.55, 0.05], WOOD, Wood);
            legs(&mut put, 0.45, 0.45, 0.44, DARK_WOOD, Wood);
        }
        Prop::Wardrobe => {
            put(Box, [0.0, 1.0, 0.0], [1.2, 2.0, 0.6], WOOD, Wood);
            put(Box, [0.0, 1.0, -0.305], [0.02, 1.9, 0.01], DARK_WOOD, Plain);
            for x in [-0.08, 0.08] {
                put(Sphere, [x, 1.0, -0.31], [0.05, 0.05, 0.05], METAL, Metal);
            }
        }
        Prop::Bookshelf => {
            put(Box, [0.0, 1.0, 0.2], [4.0, 2.0, 0.1], DARK_WOOD, Wood);
            for x in [-1.97, 1.97] {
                put(Box, [x, 1.0, 0.0], [0.06, 2.0, 0.5], DARK_WOOD, Wood);
            }
            for (row, y) in [0.08, 0.55, 1.02, 1.49, 1.96].into_iter().enumerate() {
                put(Box, [0.0, y, 0.0], [3.9, 0.04, 0.48], DARK_WOOD, Wood);
                if row == 4 {
                    continue;
                }
                for k in 0..13 {
                    let tall = 0.3 + ((k * 7 + row * 3) % 5) as f32 * 0.025;
                    let x = -1.8 + k as f32 * 0.29;
                    put(
                        Box,
                        [x, y + 0.02 + tall / 2.0, -0.02],
                        [0.24, tall, 0.34],
                        BRIGHT[(k + row * 2) % 6],
                        Plain,
                    );
                }
            }
        }
        Prop::Lamp => {
            put(Cylinder, [0.0, 0.02, 0.0], [0.3, 0.04, 0.3], BLACK, Metal);
            put(Cylinder, [0.0, 0.7, 0.0], [0.04, 1.4, 0.04], BLACK, Metal);
            put(
                Cone,
                [0.0, 1.5, 0.0],
                [0.45, 0.3, 0.45],
                [1.0, 0.85, 0.55],
                Glow,
            );
        }
        Prop::Rug => put(
            Box,
            [0.0, 0.012, 0.0],
            [2.6, 0.02, 1.8],
            [0.62, 0.22, 0.25],
            Fabric,
        ),
        Prop::Counter => {
            put(Box, [0.0, 0.5, 0.0], [3.0, 1.0, 0.8], WOOD, Wood);
            put(Box, [0.0, 1.03, 0.0], [3.1, 0.06, 0.9], PALE_WOOD, Wood);
            put(Box, [0.6, 1.2, 0.1], [0.4, 0.3, 0.05], BLACK, Metal);
        }
        Prop::Plant => {
            put(
                Cylinder,
                [0.0, 0.25, 0.0],
                [0.5, 0.5, 0.5],
                [0.72, 0.4, 0.25],
                Stone,
            );
            put(Blob, [0.0, 0.85, 0.0], [0.8, 0.8, 0.8], LEAF, Foliage);
        }
        Prop::Treadmill => {
            put(
                Box,
                [0.0, 0.12, 0.0],
                [0.85, 0.24, 1.8],
                [0.2, 0.2, 0.22],
                Metal,
            );
            put(Box, [0.0, 0.25, 0.1], [0.62, 0.02, 1.5], BLACK, Fabric);
            for x in [-0.4, 0.4] {
                put(Box, [x, 0.75, -0.8], [0.06, 1.1, 0.06], METAL, Metal);
            }
            put(
                Box,
                [0.0, 1.3, -0.82],
                [0.85, 0.25, 0.2],
                [0.2, 0.2, 0.22],
                Metal,
            );
        }
        Prop::WeightBench => {
            put(Box, [0.0, 0.45, 0.1], [0.35, 0.1, 1.3], BLACK, Fabric);
            legs(&mut put, 0.35, 1.3, 0.4, METAL, Metal);
            for x in [-0.45, 0.45] {
                put(Box, [x, 0.8, -0.55], [0.05, 1.6, 0.05], METAL, Metal);
                put(Box, [x * 1.4, 1.2, -0.55], [0.06, 0.45, 0.45], BLACK, Metal);
            }
            put(Box, [0.0, 1.2, -0.55], [1.5, 0.04, 0.04], METAL, Metal);
        }
        Prop::DumbbellRack => {
            put(Box, [0.0, 0.4, 0.0], [3.0, 0.08, 0.6], METAL, Metal);
            legs(&mut put, 3.0, 0.6, 0.38, METAL, Metal);
            for k in 0..8 {
                let x = -1.3 + k as f32 * 0.37;
                put(
                    Box,
                    [x, 0.5, 0.0],
                    [0.3, 0.12, 0.14],
                    if k % 2 == 0 { BLACK } else { [0.7, 0.15, 0.15] },
                    Metal,
                );
            }
        }
        Prop::Mat => put(
            Box,
            [0.0, 0.02, 0.0],
            [2.0, 0.04, 1.2],
            [0.2, 0.4, 0.75],
            Fabric,
        ),
        Prop::PunchBag => {
            put(Cylinder, [0.0, 0.1, 0.0], [0.6, 0.2, 0.6], BLACK, Metal);
            put(Box, [0.0, 0.6, 0.0], [0.06, 1.0, 0.06], METAL, Metal);
            put(
                Capsule,
                [0.0, 1.35, 0.0],
                [0.5, 0.45, 0.5],
                [0.72, 0.12, 0.12],
                Fabric,
            );
        }
        Prop::Bench => {
            put(Box, [0.0, 0.45, 0.0], [1.8, 0.06, 0.5], WOOD, Wood);
            put(Box, [0.0, 0.78, 0.22], [1.8, 0.4, 0.05], WOOD, Wood);
            legs(&mut put, 1.8, 0.5, 0.44, BLACK, Metal);
        }
        Prop::Whiteboard => {
            put(Box, [0.0, 1.5, 0.02], [5.1, 1.3, 0.04], METAL, Metal);
            put(Box, [0.0, 1.5, -0.01], [5.0, 1.2, 0.02], WHITE, Plain);
            put(Box, [0.0, 0.86, -0.04], [5.0, 0.04, 0.08], METAL, Metal);
        }
        Prop::Lockers => {
            put(
                Box,
                [0.0, 0.95, 0.0],
                [4.0, 1.9, 0.6],
                [0.25, 0.42, 0.68],
                Metal,
            );
            for k in 1..8 {
                put(
                    Box,
                    [-2.0 + k as f32 * 0.5, 0.95, -0.305],
                    [0.02, 1.85, 0.01],
                    [0.15, 0.25, 0.4],
                    Plain,
                );
            }
        }
        Prop::ClothesRack => {
            put(Box, [0.0, 1.4, 0.0], [1.8, 0.04, 0.04], METAL, Metal);
            for x in [-0.88, 0.88] {
                put(Box, [x, 0.7, 0.0], [0.04, 1.4, 0.04], METAL, Metal);
                put(Box, [x, 0.02, 0.0], [0.08, 0.04, 0.4], METAL, Metal);
            }
            for k in 0..7 {
                let x = -0.7 + k as f32 * 0.23;
                put(Box, [x, 1.02, 0.0], [0.1, 0.7, 0.42], BRIGHT[k % 6], Fabric);
            }
        }
        Prop::Fountain => {
            put(Cylinder, [0.0, 0.25, 0.0], [3.2, 0.5, 3.2], STONE, Stone);
            put(Cylinder, [0.0, 0.5, 0.0], [2.9, 0.04, 2.9], WATER, Water);
            put(Cylinder, [0.0, 0.9, 0.0], [0.4, 1.2, 0.4], STONE, Stone);
            put(Cylinder, [0.0, 1.5, 0.0], [1.0, 0.15, 1.0], STONE, Stone);
            put(Sphere, [0.0, 1.75, 0.0], [0.35, 0.35, 0.35], WATER, Water);
        }
        Prop::Kiosk => {
            put(
                Box,
                [0.0, 0.5, 0.0],
                [2.0, 1.0, 2.0],
                [0.9, 0.55, 0.2],
                Wood,
            );
            for (sx, sz) in [(-1.0, -1.0), (1.0, -1.0), (-1.0, 1.0), (1.0, 1.0)] {
                put(
                    Box,
                    [sx * 0.95, 1.65, sz * 0.95],
                    [0.08, 1.3, 0.08],
                    WHITE,
                    Metal,
                );
            }
            put(
                Box,
                [0.0, 2.35, 0.0],
                [2.4, 0.15, 2.4],
                [0.8, 0.2, 0.25],
                Fabric,
            );
        }
        Prop::DjBooth => {
            put(Box, [0.0, 0.55, 0.0], [2.4, 1.1, 1.0], BLACK, Metal);
            put(
                Box,
                [0.0, 0.6, -0.51],
                [2.2, 0.1, 0.02],
                [0.7, 0.3, 1.0],
                Glow,
            );
            for x in [-0.6, 0.6] {
                put(Cylinder, [x, 1.12, 0.1], [0.4, 0.04, 0.4], METAL, Metal);
            }
        }
        Prop::Speaker => {
            put(Box, [0.0, 0.7, 0.0], [0.7, 1.4, 0.7], BLACK, Plain);
            put(
                Sphere,
                [0.0, 0.95, -0.36],
                [0.45, 0.45, 0.04],
                [0.25, 0.25, 0.28],
                Metal,
            );
            put(
                Sphere,
                [0.0, 0.4, -0.36],
                [0.3, 0.3, 0.04],
                [0.25, 0.25, 0.28],
                Metal,
            );
        }
        Prop::Sofa => {
            let cloth = [0.35, 0.3, 0.6];
            put(Box, [0.0, 0.25, 0.0], [2.2, 0.5, 0.9], cloth, Fabric);
            put(Box, [0.0, 0.7, 0.35], [2.2, 0.6, 0.2], cloth, Fabric);
            for x in [-1.0, 1.0] {
                put(Box, [x, 0.55, 0.0], [0.2, 0.3, 0.9], cloth, Fabric);
            }
            for x in [-0.45, 0.45] {
                put(
                    Box,
                    [x, 0.55, -0.05],
                    [0.85, 0.12, 0.7],
                    [0.45, 0.4, 0.72],
                    Fabric,
                );
            }
        }
        Prop::SnackTable => {
            put(Box, [0.0, 0.74, 0.0], [2.5, 0.04, 1.0], WHITE, Fabric);
            legs(&mut put, 2.4, 0.9, 0.72, METAL, Metal);
            for (k, color) in BRIGHT.into_iter().take(5).enumerate() {
                let x = -0.9 + k as f32 * 0.45;
                put(Cylinder, [x, 0.8, 0.0], [0.3, 0.08, 0.3], color, Plain);
            }
        }
        Prop::DanceFloor => {
            const TILES: [[f32; 3]; 3] = [[0.55, 0.25, 0.85], [0.2, 0.7, 0.75], [0.9, 0.35, 0.6]];
            for i in 0..4 {
                for j in 0..4 {
                    let at = [-3.0 + i as f32 * 2.0, 0.012, -3.0 + j as f32 * 2.0];
                    put(Box, at, [1.95, 0.02, 1.95], TILES[(i + j) % 3], Glow);
                }
            }
        }
        Prop::Tree => {
            put(
                Cylinder,
                [0.0, 1.5, 0.0],
                [0.35, 3.0, 0.35],
                [0.4, 0.28, 0.18],
                Material::Bark,
            );
            put(Blob, [0.0, 3.6, 0.0], [2.6, 2.4, 2.6], LEAF, Foliage);
            put(
                Blob,
                [0.5, 4.5, 0.2],
                [1.8, 1.6, 1.8],
                [0.3, 0.6, 0.25],
                Foliage,
            );
        }
        Prop::Bush => put(
            Blob,
            [0.0, 0.5, 0.0],
            [1.5, 1.0, 1.5],
            [0.28, 0.5, 0.22],
            Foliage,
        ),
        Prop::Pond => {
            put(Cylinder, [0.0, 0.08, 0.0], [6.4, 0.16, 6.4], STONE, Stone);
            put(Cylinder, [0.0, 0.12, 0.0], [6.0, 0.1, 6.0], WATER, Water);
        }
        Prop::Path => put(
            Box,
            [0.0, 0.012, 0.0],
            [3.0, 0.02, 3.0],
            [0.8, 0.74, 0.6],
            Concrete,
        ),
        Prop::Door => {
            put(Box, [0.0, 1.0, 0.0], [0.9, 2.0, 0.06], WOOD, Wood);
            for x in [-0.49, 0.49] {
                put(Box, [x, 1.04, 0.0], [0.08, 2.08, 0.1], WHITE, Plain);
            }
            put(Box, [0.0, 2.06, 0.0], [1.06, 0.08, 0.1], WHITE, Plain);
            put(Sphere, [0.33, 1.0, -0.06], [0.08, 0.08, 0.08], METAL, Metal);
        }
    }
}
