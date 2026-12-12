//! What `window.__lifesim.state()` returns: plain JSON for automated
//! browser checks.

use serde::Serialize;

use game::ViewState;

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
            .map(|a| v.name_of(a.id).unwrap_or("someone").to_owned())
            .collect(),
        players: v.roster.len(),
        yaw,
    }
}
