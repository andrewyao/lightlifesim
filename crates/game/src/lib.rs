//! LifeSim `game`: the rules, the places, and the whole sync protocol, with
//! no I/O.
//!
//! - `geom`       ground-plane vectors, footprints, the yaw convention.
//! - `rng`        a seeded PCG32. The only source of randomness.
//! - `place`      the bedroom and the places you warp to, and their sites.
//! - `model`      ids, `Input`, looks, and what snapshots carry.
//! - `physics`    one fixed step of walking, shared by room and prediction.
//! - `save`       what a browser keeps, and the checks on what it sends.
//! - `authority`  the server half. `Room`: membership, warps, the tick.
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
pub mod physics;
pub mod place;
pub mod prop;
mod replica;
mod rng;
pub mod rooms;
pub mod save;
mod wire;

pub use authority::{MAX_PLAYERS, Room, Step, To, VIEW};
pub use geom::{Aabb2, Footprint, Vec2, Vec3};
pub use model::{ActorId, ActorState, Body, Build, ConnId, Input, Kind, Look, Member, Style, TICK_HZ, Tick};
pub use place::{Place, Site, Where};
pub use prop::{Base, Placed, Prop};
pub use replica::{Replica, ViewState};
pub use wire::{Action, Frame, MAX_CLIENT_FRAME, WireError};
