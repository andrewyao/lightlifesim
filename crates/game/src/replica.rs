//! The client half of the protocol.
//!
//! One `Replica` per connection. It holds what the room last said, predicts
//! your own body, and interpolates everyone else. The shell forwards bytes,
//! calls `input` once per 50 ms client tick, and reads `view`.
//!
//! Prediction: every unacked `Input` stays in `pending`. On each snapshot
//! your body restarts from the room's position and replays `pending`
//! through `physics::step`, the function the room runs.

use std::collections::VecDeque;

use crate::geom::Vec2;
use crate::model::{ActorId, ActorState, Body, Input, Look, Member, TICK_HZ, Tick};
use crate::physics;
use crate::place::Where;
use crate::wire::{self, Action, ClientMsg, Frame, ServerMsg, WireError};

const TICK_MS: f64 = 1000.0 / TICK_HZ as f64;
/// Other actors render this far behind the newest snapshot.
const INTERP_MS: f64 = 100.0;
const KEPT_SNAPSHOTS: usize = 10;
const MAX_PENDING: usize = 64;
const CLOCK_SNAP_MS: f64 = 250.0;
const MAX_QUEUE: usize = 256;

#[derive(Debug)]
struct Snap {
    tick: Tick,
    actors: Vec<ActorState>,
}

/// What the HUD and renderer read for one frame.
#[derive(Debug)]
pub struct ViewState<'a> {
    pub you: ActorId,
    /// Your own body, predicted.
    pub me: Option<ActorState>,
    /// Everyone else in your place, interpolated.
    pub others: Vec<ActorState>,
    pub roster: &'a [Member],
}

impl ViewState<'_> {
    /// Where you are, once the room has placed you.
    pub fn at(&self) -> Option<Where> {
        self.me.map(|m| m.at)
    }

    /// A player's name.
    pub fn name_of(&self, id: ActorId) -> Option<&str> {
        self.roster.iter().find(|m| m.id == id).map(|m| m.name.as_str())
    }

    pub fn actor(&self, id: ActorId) -> Option<&ActorState> {
        self.me
            .as_ref()
            .filter(|m| m.id == id)
            .or_else(|| self.others.iter().find(|a| a.id == id))
    }
}

#[derive(Debug)]
pub struct Replica {
    you: ActorId,
    roster: Vec<Member>,
    snapshots: VecDeque<Snap>,
    pending: VecDeque<Input>,
    next_input: u32,
    predicted: Option<(Where, Body)>,
    clock: Option<f64>,
    notices: Vec<String>,
    replaced: bool,
}

impl Replica {
    /// The first frame on every socket.
    pub fn hello(name: &str, look: Look, resume: Option<ActorId>) -> Frame {
        wire::frame(&ClientMsg::Hello {
            name: name.to_owned(),
            look,
            resume,
        })
    }

    pub fn act(action: Action) -> Frame {
        wire::frame(&ClientMsg::Act(action))
    }

    pub fn leave() -> Frame {
        wire::frame(&ClientMsg::Leave)
    }

    /// Builds a replica from the room's first frame, which is `Welcome`.
    pub fn new(welcome: &[u8]) -> Result<Replica, WireError> {
        let ServerMsg::Welcome { you, .. } = wire::decode_server(welcome)? else {
            return Err(WireError::Unexpected);
        };
        Ok(Replica {
            you,
            roster: Vec::new(),
            snapshots: VecDeque::new(),
            pending: VecDeque::new(),
            next_input: 1,
            predicted: None,
            clock: None,
            notices: Vec::new(),
            replaced: false,
        })
    }

    pub fn you(&self) -> ActorId {
        self.you
    }

    /// A newer socket took this player over.
    pub fn replaced(&self) -> bool {
        self.replaced
    }

    /// Applies one frame from the room.
    pub fn receive(&mut self, bytes: &[u8], now_ms: f64) -> Result<(), WireError> {
        match wire::decode_server(bytes)? {
            ServerMsg::Welcome { .. } | ServerMsg::Full => return Err(WireError::Unexpected),
            ServerMsg::Refused(why) | ServerMsg::Notice(why) => self.push_notice(why),
            ServerMsg::Roster(members) => self.roster = members,
            ServerMsg::Snapshot { tick, ack, actors } => {
                self.observe_clock(tick, now_ms);
                self.reconcile(ack, &actors);
                self.snapshots.push_back(Snap { tick, actors });
                if self.snapshots.len() > KEPT_SNAPSHOTS {
                    self.snapshots.pop_front();
                }
            }
            ServerMsg::Replaced => self.replaced = true,
        }
        Ok(())
    }

    fn push_notice(&mut self, text: String) {
        if self.notices.len() < MAX_QUEUE {
            self.notices.push(text);
        }
    }

    pub fn take_notices(&mut self) -> Vec<String> {
        std::mem::take(&mut self.notices)
    }

    fn me_state(&self) -> Option<&ActorState> {
        self.snapshots.back()?.actors.iter().find(|a| a.id == self.you)
    }

    /// One client tick of intent. Moves the prediction and returns the
    /// frame to send, or `None` before the room has placed you.
    pub fn input(&mut self, mv: Vec2, yaw: f32, jump: bool) -> Option<Frame> {
        let (at, body) = self.predicted?;
        let input = Input {
            tick: Tick(self.next_input),
            mv,
            yaw,
            jump,
        }
        .clamped();
        self.next_input += 1;
        self.predicted = Some((at, physics::step(body, &input, &at.site().solids)));
        if self.pending.len() == MAX_PENDING {
            self.pending.pop_front();
        }
        self.pending.push_back(input);
        Some(wire::frame(&ClientMsg::Input(input)))
    }

    fn reconcile(&mut self, ack: Tick, actors: &[ActorState]) {
        while self.pending.front().is_some_and(|i| i.tick <= ack) {
            self.pending.pop_front();
        }
        let Some(server) = actors.iter().find(|a| a.id == self.you) else {
            self.predicted = None;
            return;
        };
        // A warp just landed: inputs sent for the old place mean nothing here.
        if self.predicted.is_some_and(|(at, _)| at != server.at) {
            self.pending.clear();
        }
        let solids = server.at.site().solids;
        let body = self
            .pending
            .iter()
            .fold(server.body, |b, input| physics::step(b, input, &solids));
        self.predicted = Some((server.at, body));
    }

    fn observe_clock(&mut self, tick: Tick, now_ms: f64) {
        let sample = now_ms - f64::from(tick.0) * TICK_MS;
        self.clock = Some(match self.clock {
            Some(c) if (sample - c).abs() < CLOCK_SNAP_MS => c + (sample - c) * 0.1,
            _ => sample,
        });
    }

    fn server_ticks(&self, now_ms: f64) -> f64 {
        match (self.clock, self.snapshots.back()) {
            (Some(c), _) => (now_ms - c) / TICK_MS,
            (None, Some(s)) => f64::from(s.tick.0),
            (None, None) => 0.0,
        }
    }

    pub fn view(&self, now_ms: f64) -> ViewState<'_> {
        let at = self.server_ticks(now_ms - INTERP_MS);
        let me = self.me_state().map(|s| ActorState {
            body: self.predicted.map_or(s.body, |(_, b)| b),
            ..*s
        });
        let others = self.snapshots.back().map_or_else(Vec::new, |s| {
            s.actors
                .iter()
                .filter(|a| a.id != self.you)
                .map(|a| ActorState {
                    body: self.interpolate(a, at),
                    ..*a
                })
                .collect()
        });
        ViewState {
            you: self.you,
            me,
            others,
            roster: &self.roster,
        }
    }

    fn interpolate(&self, newest: &ActorState, at: f64) -> Body {
        let body_at = |s: &Snap| {
            s.actors
                .iter()
                .find(|a| a.id == newest.id && a.at == newest.at)
                .map(|a| a.body)
        };
        let mut later: Option<(f64, Body)> = None;
        for s in self.snapshots.iter().rev() {
            let Some(body) = body_at(s) else { break };
            let t = f64::from(s.tick.0);
            if t <= at {
                return match later {
                    Some((lt, lb)) if lt > t => lerp(body, lb, ((at - t) / (lt - t)) as f32),
                    _ => body,
                };
            }
            later = Some((t, body));
        }
        later.map_or(newest.body, |(_, b)| b)
    }
}

fn lerp(a: Body, b: Body, t: f32) -> Body {
    let tau = std::f32::consts::TAU;
    let turn = (b.yaw - a.yaw).rem_euclid(tau);
    let turn = if turn > tau / 2.0 { turn - tau } else { turn };
    Body {
        pos: a.pos.lerp(b.pos, t),
        yaw: a.yaw + turn * t,
        z: a.z + (b.z - a.z) * t,
        vz: b.vz,
    }
}
