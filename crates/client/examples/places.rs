//! Renders a contact sheet of every place, seen from behind a player
//! standing just inside, the way the game's camera sees it.
//!
//! cargo run --release -p client --example places -- <out.png>

use std::path::PathBuf;

use client::draw::{self, follow};
use client::gait::Gaits;
use game::{ActorId, ActorState, Body, Kind, Look, Place, Vec2, ViewState, Where};
use lightrender::scene::ease_eye;
use lightrender::{Offscreen, write_png};

const SHOT: [u32; 2] = [480, 300];
const COLS: u32 = 4;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let out = PathBuf::from(std::env::args().nth(1).ok_or("usage: places <out.png>")?);
    let mut off = Offscreen::new(art::installed(), SHOT)?;
    let rows = (Place::ALL.len() as u32).div_ceil(COLS);
    let width = COLS * SHOT[0];
    let mut sheet = vec![0u8; (width * SHOT[1] * rows * 4) as usize];
    for (i, place) in Place::ALL.into_iter().enumerate() {
        let site = Where::public(place).site();
        let body = Body {
            pos: site.spawn,
            yaw: site.spawn_yaw,
            ..Body::default()
        };
        let me = ActorState {
            id: ActorId(1),
            kind: Kind::Player,
            look: Look {
                female: i % 2 == 1,
                top: (i % 10) as u8,
                ..Look::default()
            },
            at: site.at,
            body,
        };
        let friend = ActorState {
            id: ActorId(2),
            look: Look {
                female: i % 2 == 0,
                top: 3,
                ..Look::default()
            },
            body: Body {
                pos: body.pos + Vec2::new(1.5, 4.0),
                yaw: 3.0,
                ..Body::default()
            },
            ..me
        };
        let offers = [game::Offer {
            npc: friend.id,
            scenario: String::new(),
        }];
        let view = ViewState {
            you: me.id,
            me: Some(me),
            others: vec![ActorState {
                kind: Kind::Townsperson,
                ..friend
            }],
            roster: &[],
            progress: None,
            offers: &offers,
            used: &[],
        };
        let mut gaits = Gaits::default();
        gaits.update(view.me.iter().chain(view.others.iter()), 0.0);
        let cam = follow(body, ease_eye(None, 0.0, 0.0), body.yaw, 0.0);
        let cam = lightrender::FollowCamera {
            distance: cam.free_distance(|a, b| draw::clip(&site, a, b)),
            ..cam
        };
        let view_at = cam.view(off.aspect());
        let frame = draw::paint(&view, &gaits, view_at.eye);
        let rgba = off.render(&view_at, &frame.scene(0.0));
        let (col, row) = (i as u32 % COLS, i as u32 / COLS);
        for y in 0..SHOT[1] {
            let src = (y * SHOT[0] * 4) as usize;
            let dst = (((row * SHOT[1] + y) * width + col * SHOT[0]) * 4) as usize;
            sheet[dst..dst + (SHOT[0] * 4) as usize]
                .copy_from_slice(&rgba[src..src + (SHOT[0] * 4) as usize]);
        }
    }
    write_png(&out, [width, rows * SHOT[1]], &sheet)?;
    println!("wrote {}", out.display());
    Ok(())
}
