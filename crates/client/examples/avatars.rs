//! Renders a contact sheet of the avatar maker's choices: a row for each
//! of a boy's and a girl's builds, a column for each clothes style, with
//! skin tones, hair, and colours varied across the sheet. An optional
//! second argument turns everyone that many radians; a third, `head`,
//! frames just the heads, as beside your stats.
//!
//! cargo run --release -p client --example avatars -- <out.png> [yaw] [head]

use std::path::PathBuf;

use client::draw::{self, Shot};
use client::gait::Gaits;
use game::{Build, Look, Style};
use lightrender::{Offscreen, write_png};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let out = PathBuf::from(
        std::env::args()
            .nth(1)
            .ok_or("usage: avatars <out.png> [yaw] [head]")?,
    );
    let yaw: f32 = std::env::args().nth(2).map_or(Ok(0.0), |y| y.parse())?;
    let (shot, size) = match std::env::args().nth(3).as_deref() {
        Some("head") => (Shot::Head, [160, 160]),
        _ => (Shot::Full, [200, 300]),
    };
    let mut off = Offscreen::new(art::installed(), size)?;
    let cols = Style::ALL.len() as u32;
    let rows = 2 * Build::ALL.len() as u32;
    let width = cols * size[0];
    let mut sheet = vec![0u8; (width * size[1] * rows * 4) as usize];
    for row in 0..rows {
        for (col, style) in Style::ALL.into_iter().enumerate() {
            let col = col as u32;
            let n = (row * cols + col) as u8;
            let look = Look {
                female: row >= Build::ALL.len() as u32,
                skin: n % 8,
                hair: (n / 3) % 8,
                hairdo: n % 3,
                build: Build::ALL[(row % Build::ALL.len() as u32) as usize],
                style,
                top: (n * 3) % 10,
                bottom: (n * 7 + 1) % 10,
            };
            let (camera, frame) =
                draw::portrait(look, shot, yaw, &mut Gaits::default(), 0.0, off.aspect());
            let rgba = off.render(&camera, &frame.scene(0.0));
            for y in 0..size[1] {
                let src = (y * size[0] * 4) as usize;
                let dst = (((row * size[1] + y) * width + col * size[0]) * 4) as usize;
                sheet[dst..dst + (size[0] * 4) as usize]
                    .copy_from_slice(&rgba[src..src + (size[0] * 4) as usize]);
            }
        }
    }
    write_png(&out, [width, rows * size[1]], &sheet)?;
    println!("wrote {}", out.display());
    Ok(())
}
