//! Renders a contact sheet of the avatar maker's choices: a row for each
//! of a boy's and a girl's builds, a column for each clothes style, with
//! skin tones, hair, and colours varied across the sheet. An optional
//! second argument turns everyone that many radians.
//!
//! cargo run --release -p client --example avatars -- <out.png> [yaw]

use std::path::PathBuf;

use client::draw;
use client::gait::Gaits;
use lightrender::{Offscreen, write_png};
use game::{Build, Look, Style};

const SHOT: [u32; 2] = [200, 300];

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let out = PathBuf::from(
        std::env::args()
            .nth(1)
            .ok_or("usage: avatars <out.png> [yaw]")?,
    );
    let yaw: f32 = std::env::args().nth(2).map_or(Ok(0.0), |y| y.parse())?;
    let mut off = Offscreen::new(art::installed(), SHOT)?;
    let cols = Style::ALL.len() as u32;
    let rows = 2 * Build::ALL.len() as u32;
    let width = cols * SHOT[0];
    let mut sheet = vec![0u8; (width * SHOT[1] * rows * 4) as usize];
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
                draw::portrait(look, yaw, &mut Gaits::default(), 0.0, off.aspect());
            let rgba = off.render(&camera, &frame.scene(0.0));
            for y in 0..SHOT[1] {
                let src = (y * SHOT[0] * 4) as usize;
                let dst = (((row * SHOT[1] + y) * width + col * SHOT[0]) * 4) as usize;
                sheet[dst..dst + (SHOT[0] * 4) as usize]
                    .copy_from_slice(&rgba[src..src + (SHOT[0] * 4) as usize]);
            }
        }
    }
    write_png(&out, [width, rows * SHOT[1]], &sheet)?;
    println!("wrote {}", out.display());
    Ok(())
}
