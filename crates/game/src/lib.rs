//! LifeSim `game`: the rules, the places, and the whole sync protocol, with
//! no I/O.
//!
//! - `geom`       ground-plane vectors, footprints, the yaw convention.
//! - `rng`        a seeded PCG32. The only source of randomness.
//! - `place`      the bedroom and the places you go to, and their sites.
//! - `travel`     the ways to get between places, and how long each takes.
//! - `model`      ids, `Input`, looks, and what snapshots carry.
//! - `physics`    one fixed step of walking, shared by room and prediction.
//! - `npc`        the townspeople: who stands where, and what they do.
//! - `scenario`   the problems townspeople bring you, and their answers.
//! - `progress`   a player's stats, setbacks, journal, and score.
//! - `save`       what a browser keeps, and the checks on what it sends.
//! - `authority`  the server half. `Room`: membership, trips, the tick.
//! - `replica`    the client half. Prediction and interpolation.
//! - `rooms`      the room list's shape and the cap on running rooms.
//! - `wire`       the byte format both halves speak. Shells see `Frame` only.
//!
//! `Room` and `Replica` are plain structs with `&mut self` methods, so a
//! whole session runs headlessly in a test. No tokio, no wasm-bindgen, no
//! clock, no OS randomness.

mod authority;
pub mod geom;
pub mod model;
mod npc;
pub mod physics;
pub mod place;
pub mod progress;
pub mod prop;
mod replica;
mod rng;
pub mod rooms;
pub mod save;
pub mod scenario;
pub mod travel;
mod wire;

pub use authority::{MAX_PLAYERS, Room, Step, TALK_REACH, To, VIEW};
pub use geom::{Aabb2, Footprint, Vec2, Vec3};
pub use model::{
    ActorId, ActorState, Body, Build, ConnId, Emote, Expression, Input, Kind, Look, Member, Phrase,
    PlayerId, Style, TICK_HZ, Tick,
};
pub use place::{Place, Site, Where};
pub use progress::{Friend, Outcome, Progress, Stats};
pub use prop::{Base, Placed, Prop};
pub use replica::Trip;
pub use replica::{Event, Hello, Nearby, Replica, ViewState};
pub use scenario::{Scenario, Stat, Verdict};
pub use travel::Way;
pub use wire::{Action, Frame, MAX_CLIENT_FRAME, Offer, WireError};
