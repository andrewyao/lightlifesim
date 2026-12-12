//! What `window.__lifesim.state()` returns: plain JSON for automated
//! browser checks.

use serde::Serialize;

use game::{Nearby, ViewState};

#[derive(Clone, Debug, Default, Serialize)]
pub struct Probe {
    pub gpu: String,
    pub connected: bool,
    pub you: Option<u32>,
    pub me: Option<Me>,
    /// The names of the other people in your place.
    pub here: Vec<String>,
    pub players: usize,
    pub yaw: f32,
    pub score: i32,
    /// Body, IQ, EQ.
    pub stats: [u8; 3],
    /// Each townsperson with a problem for you.
    pub offers: Vec<Offered>,
    pub townspeople: usize,
    /// What the interact button would do: `talk:<npc>` or `use:<prop>`.
    pub nearby: Option<String>,
    /// How many problems you have answered.
    pub answered: usize,
    /// Everyone you've met: name, friendship points, whether friends.
    pub friends: Vec<(String, u8, bool)>,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct Offered {
    pub npc: u32,
    pub scenario: String,
    pub x: f32,
    pub z: f32,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct Me {
    pub place: String,
    pub x: f32,
    pub z: f32,
    /// Feet over the floor.
    pub y: f32,
}

pub fn probe(view: Option<&ViewState<'_>>, yaw: f32, gpu: &str) -> Probe {
    let Some(v) = view else {
        return Probe {
            gpu: gpu.into(),
            yaw,
            ..Probe::default()
        };
    };
    Probe {
        gpu: gpu.into(),
        connected: true,
        you: Some(v.you.0),
        me: v.me.map(|m| Me {
            place: format!("{:?}", m.at.place),
            x: m.body.pos.x,
            z: m.body.pos.y,
            y: m.body.z,
        }),
        here: v
            .others
            .iter()
            .filter(|a| a.kind == game::Kind::Player)
            .map(|a| v.name_of(a.id).unwrap_or("someone").to_owned())
            .collect(),
        players: v.roster.len(),
        yaw,
        score: v.progress.map_or(0, game::Progress::score),
        stats: v
            .progress
            .map_or([0; 3], |p| [p.stats.body, p.stats.iq, p.stats.eq]),
        offers: v
            .offers
            .iter()
            .filter_map(|o| {
                let at = v.actor(o.npc)?.body.pos;
                Some(Offered {
                    npc: o.npc.0,
                    scenario: o.scenario.clone(),
                    x: at.x,
                    z: at.y,
                })
            })
            .collect(),
        townspeople: v
            .others
            .iter()
            .filter(|a| a.kind == game::Kind::Townsperson)
            .count(),
        nearby: v.nearby().map(|n| match n {
            Nearby::Talk { npc, .. } => format!("talk:{}", npc.0),
            Nearby::Use { prop, .. } => format!("use:{prop}"),
        }),
        answered: v.progress.map_or(0, |p| p.journal.len()),
        friends: v.progress.map_or_else(Vec::new, |p| {
            p.friends
                .iter()
                .map(|f| (f.name.clone(), f.points, f.friends()))
                .collect()
        }),
    }
}
