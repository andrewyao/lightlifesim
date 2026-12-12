//! The byte format. Everything here except `Frame`, `WireError`, and
//! `Action` is private.
//!
//! `Room` and `Replica` take bytes and return `Frame`s, so neither shell
//! names a message and postcard stays changeable in this file.
//!
//! Layout: byte 0 is `VERSION`, the rest is postcard. Decode rejects another
//! version, trailing bytes, and non-finite floats (via `geom`'s leaf types).
//!
//! WIRE STABILITY: enum variants and struct fields are append-only.

use serde::{Deserialize, Serialize};

use crate::model::{ActorId, ActorState, Input, Look, Member, Tick};
use crate::place::Place;

pub(crate) const VERSION: u8 = 1;
/// The largest frame a client may send.
pub const MAX_CLIENT_FRAME: usize = 16 * 1024;

/// One WebSocket binary message. Opaque to shells.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Frame(pub(crate) Vec<u8>);

impl Frame {
    pub fn as_bytes(&self) -> &[u8] {
        &self.0
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum WireError {
    Version {
        got: u8,
    },
    Malformed,
    /// A well-formed message that is not valid at this point in the protocol.
    Unexpected,
}

/// Something a player does once, apart from moving.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Action {
    /// Go to a place at once. To the bedroom means your own.
    Warp(Place),
}

#[derive(Debug, Serialize, Deserialize)]
pub(crate) enum ClientMsg {
    /// First frame on every socket. `resume` is the id a reloaded client held.
    Hello {
        name: String,
        look: Look,
        resume: Option<ActorId>,
    },
    Input(Input),
    Act(Action),
    /// The player leaves the room for good.
    Leave,
}

#[derive(Debug, Serialize, Deserialize)]
pub(crate) enum ServerMsg {
    /// First frame on every socket.
    Welcome { you: ActorId, tick: Tick },
    Roster(Vec<Member>),
    /// Every tick. Holds what the recipient can see: the people in the same
    /// place. `ack` is the last `Input::tick` the room consumed for them.
    Snapshot {
        tick: Tick,
        ack: Tick,
        actors: Vec<ActorState>,
    },
    /// A line for this player alone.
    Notice(String),
    /// Sent instead of a welcome when the room is full of players. The
    /// socket closes after it.
    Refused(String),
    /// Sent to a socket whose player a newer socket resumed, just before it
    /// closes.
    Replaced,
    /// Sent instead of a welcome when the hello would start a room past
    /// `rooms::MAX_ROOMS`. The socket closes after it.
    Full,
}

pub(crate) fn encode<T: Serialize>(msg: &T) -> Vec<u8> {
    let mut out = vec![VERSION];
    out.extend(postcard::to_allocvec(msg).expect("in-memory encode cannot fail"));
    out
}

pub(crate) fn frame<T: Serialize>(msg: &T) -> Frame {
    Frame(encode(msg))
}

pub(crate) fn decode<T: for<'de> Deserialize<'de>>(bytes: &[u8]) -> Result<T, WireError> {
    let (&version, body) = bytes.split_first().ok_or(WireError::Malformed)?;
    if version != VERSION {
        return Err(WireError::Version { got: version });
    }
    match postcard::take_from_bytes(body) {
        Ok((msg, [])) => Ok(msg),
        _ => Err(WireError::Malformed),
    }
}

pub(crate) fn decode_client(bytes: &[u8]) -> Result<ClientMsg, WireError> {
    if bytes.len() > MAX_CLIENT_FRAME {
        return Err(WireError::Malformed);
    }
    decode(bytes)
}

pub(crate) fn decode_server(bytes: &[u8]) -> Result<ServerMsg, WireError> {
    decode(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decode_rejects_trailing_bytes_wrong_version_non_finite_and_oversized() {
        let input = ClientMsg::Input(Input::default());
        let mut bytes = encode(&input);
        assert!(decode_client(&bytes).is_ok());
        bytes.push(0);
        assert_eq!(decode_client(&bytes).err(), Some(WireError::Malformed));
        let mut wrong = encode(&input);
        wrong[0] = 99;
        assert_eq!(decode_client(&wrong).err(), Some(WireError::Version { got: 99 }));
        assert_eq!(decode_client(&[]).err(), Some(WireError::Malformed));
        let nan = encode(&ClientMsg::Input(Input {
            yaw: f32::NAN,
            ..Input::default()
        }));
        assert_eq!(decode_client(&nan).err(), Some(WireError::Malformed));
        let big = vec![VERSION; MAX_CLIENT_FRAME + 1];
        assert_eq!(decode_client(&big).err(), Some(WireError::Malformed));
    }

    #[test]
    fn an_action_round_trips_as_json_for_the_debug_hook() {
        let a = Action::Warp(Place::Gym);
        let json = serde_json::to_string(&a).unwrap();
        assert_eq!(json, r#"{"Warp":"Gym"}"#);
        assert_eq!(serde_json::from_str::<Action>(&json).unwrap(), a);
    }
}
