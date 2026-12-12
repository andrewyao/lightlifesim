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
use crate::model::{
    ActorId, ActorState, Body, Expression, Input, Look, Member, PlayerId, TICK_HZ, Tick,
};
use crate::physics;
use crate::place::{Place, Where};
use crate::progress::{self, Outcome, Progress};
use crate::scenario::{self, Scenario, Stat};
use crate::travel::Way;
use crate::wire::{self, Action, ClientMsg, Frame, Offer, ServerMsg, WireError};

const TICK_MS: f64 = 1000.0 / TICK_HZ as f64;
/// Other actors render this far behind the newest snapshot.
const INTERP_MS: f64 = 100.0;
const KEPT_SNAPSHOTS: usize = 10;
const MAX_PENDING: usize = 64;
const CLOCK_SNAP_MS: f64 = 250.0;
const MAX_QUEUE: usize = 256;

/// Something the room said once, for the HUD to show.
#[derive(Clone, Debug, PartialEq)]
pub enum Event {
    AtHome(String),
    RoomFull,
    Arrived(Place),
    Answered(Outcome),
    Trained {
        stat: Stat,
        gain: i32,
    },
    /// Someone in your place, perhaps you, said or did this.
    Expressed {
        who: ActorId,
        what: Expression,
    },
    /// You and this player just became friends.
    Befriended(String),
}

/// The trip you are on, on this browser's clock.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct Trip {
    pub to: Place,
    pub by: Way,
    pub from_ms: f64,
    pub until_ms: f64,
}

impl Trip {
    /// How far along you are, 0 to 1.
    pub fn done(&self, now_ms: f64) -> f64 {
        ((now_ms - self.from_ms) / (self.until_ms - self.from_ms).max(1.0)).clamp(0.0, 1.0)
    }

    /// Whole seconds still to go.
    pub fn left(&self, now_ms: f64) -> u32 {
        ((self.until_ms - now_ms) / 1000.0).ceil().max(0.0) as u32
    }
}

/// Who a browser says it is, in its first frame.
#[derive(Clone, Copy, Debug)]
pub struct Hello<'a> {
    pub name: &'a str,
    pub look: Look,
    pub player: PlayerId,
    pub progress: &'a Progress,
    /// The actor this tab held before a reload, to take back.
    pub resume: Option<ActorId>,
}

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
    /// Yours as the room last said, once it has.
    pub progress: Option<&'a Progress>,
    /// Who here has a problem for you.
    pub offers: &'a [Offer],
    /// The props you used this visit, by index.
    pub used: &'a [u8],
}

/// Something within reach that a button would do.
#[derive(Copy, Clone, Debug, PartialEq)]
pub enum Nearby {
    /// A townsperson with a problem for you.
    Talk {
        npc: ActorId,
        scenario: &'static Scenario,
    },
    /// A prop that trains a stat, not yet used this visit.
    Use {
        prop: u8,
        stat: Stat,
        verb: &'static str,
    },
}

/// Short of the room's reach, since others are drawn a little behind.
const TALK_MARGIN: f32 = 0.3;

impl ViewState<'_> {
    /// What the interact button does here: talk to the nearest townsperson
    /// with a problem for you, or else use the nearest prop.
    pub fn nearby(&self) -> Option<Nearby> {
        let me = self.me?;
        let talk = self
            .offers
            .iter()
            .filter_map(|o| {
                let d = self.actor(o.npc)?.body.pos.distance(me.body.pos);
                let scenario = scenario::by_id(&o.scenario)?;
                (d <= crate::authority::TALK_REACH - TALK_MARGIN).then_some((d, o.npc, scenario))
            })
            .min_by(|a, b| a.0.total_cmp(&b.0));
        if let Some((_, npc, scenario)) = talk {
            return Some(Nearby::Talk { npc, scenario });
        }
        let (prop, stat, verb) = progress::activity_near(&me.at.site(), me.body.pos, self.used)?;
        Some(Nearby::Use { prop, stat, verb })
    }

    /// Where you are, once the room has placed you.
    pub fn at(&self) -> Option<Where> {
        self.me.map(|m| m.at)
    }

    /// A player's name.
    pub fn name_of(&self, id: ActorId) -> Option<&str> {
        self.roster
            .iter()
            .find(|m| m.id == id)
            .map(|m| m.name.as_str())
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
    events: Vec<Event>,
    replaced: bool,
    progress: Option<Progress>,
    offers: Vec<Offer>,
    used: Vec<u8>,
    trip: Option<Trip>,
}

impl Replica {
    /// The first frame on every socket.
    pub fn hello(h: &Hello<'_>) -> Frame {
        wire::frame(&ClientMsg::Hello {
            name: h.name.to_owned(),
            look: h.look,
            resume: h.resume,
            progress: h.progress.clone(),
            player: h.player,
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
            events: Vec::new(),
            replaced: false,
            progress: None,
            offers: Vec::new(),
            used: Vec::new(),
            trip: None,
        })
    }

    pub fn you(&self) -> ActorId {
        self.you
    }

    /// The trip you are on, if any.
    pub fn trip(&self) -> Option<Trip> {
        self.trip
    }

    /// A newer socket took this player over.
    pub fn replaced(&self) -> bool {
        self.replaced
    }

    /// Applies one frame from the room.
    pub fn receive(&mut self, bytes: &[u8], now_ms: f64) -> Result<(), WireError> {
        match wire::decode_server(bytes)? {
            ServerMsg::Welcome { .. } | ServerMsg::Full => return Err(WireError::Unexpected),
            ServerMsg::AtHome(name) => self.push(Event::AtHome(name)),
            ServerMsg::RoomFull => self.push(Event::RoomFull),
            ServerMsg::Progress(p) => self.progress = Some(p),
            ServerMsg::Offers(o) => self.offers = o,
            ServerMsg::Leaving { to, by, ticks } => {
                // `ticks` is what is left: on rejoining mid-trip, less than
                // the whole. Every trip by `by` takes as long, so when it
                // ends says when it began.
                let until_ms = now_ms + f64::from(ticks) * TICK_MS;
                self.trip = Some(Trip {
                    to,
                    by,
                    from_ms: until_ms - f64::from(by.ticks()) * TICK_MS,
                    until_ms,
                });
            }
            ServerMsg::Stayed => self.trip = None,
            ServerMsg::Arrived(place) => {
                self.trip = None;
                self.used.clear();
                self.push(Event::Arrived(place));
            }
            ServerMsg::Answered(o) => self.push(Event::Answered(o)),
            ServerMsg::Expressed { who, what } => self.push(Event::Expressed { who, what }),
            ServerMsg::Befriended(name) => self.push(Event::Befriended(name)),
            ServerMsg::Trained { prop, stat, gain } => {
                if !self.used.contains(&prop) {
                    self.used.push(prop);
                }
                self.push(Event::Trained { stat, gain });
            }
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

    fn push(&mut self, e: Event) {
        if self.events.len() < MAX_QUEUE {
            self.events.push(e);
        }
    }

    pub fn take_events(&mut self) -> Vec<Event> {
        std::mem::take(&mut self.events)
    }

    /// Your progress as the room last said it.
    pub fn progress(&self) -> Option<&Progress> {
        self.progress.as_ref()
    }

    fn me_state(&self) -> Option<&ActorState> {
        self.snapshots
            .back()?
            .actors
            .iter()
            .find(|a| a.id == self.you)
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
            progress: self.progress.as_ref(),
            offers: &self.offers,
            used: &self.used,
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
