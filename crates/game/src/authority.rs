//! The server half. One `Room` per room name: who is in it, where each
//! player is, the townspeople, and the tick.
//!
//! Everyone arrives in their own bedroom and warps from place to place. A
//! snapshot holds only the people in the recipient's own place, so a
//! bedroom is private and friends meet by going to the same place.
//!
//! Each arrival somewhere public hands a few of the townspeople there a
//! problem for that player alone, so two friends in the gym each meet
//! their own. Answers and training change the player's `Progress`, which
//! goes back to their browser to keep.

use std::collections::{BTreeMap, VecDeque};

use crate::geom::Vec2;
use crate::model::{ActorId, ActorState, Body, ConnId, Input, Kind, Look, Member, TICK_HZ, Tick};
use crate::npc::{self, Npc};
use crate::physics;
use crate::place::{Place, Where};
use crate::progress::{self, Progress};
use crate::rng::Rng;
use crate::rooms::{Stage, Summary};
use crate::save::clean_name;
use crate::scenario::Scenario;
use crate::wire::{self, Action, ClientMsg, Frame, Offer, ServerMsg, WireError};

pub const MAX_PLAYERS: usize = 8;
/// A dropped player keeps their place this many ticks.
pub const GRACE_TICKS: u32 = 10 * TICK_HZ;
/// Inputs beyond this per player drop the oldest.
const MAX_QUEUED: usize = 4;
/// How far anyone sees. Sites lie much further apart than this.
pub const VIEW: f32 = 70.0;
/// How close you stand to a townsperson to answer them, centre to centre.
pub const TALK_REACH: f32 = 2.5;

/// Where frames go.
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum To {
    One(ConnId),
    All,
}

/// What a call into the room produced: frames to send, sockets to close.
#[derive(Debug, Default)]
pub struct Step {
    pub send: Vec<(To, Frame)>,
    pub close: Vec<ConnId>,
}

impl Step {
    fn one(&mut self, conn: ConnId, msg: &ServerMsg) {
        self.send.push((To::One(conn), wire::frame(msg)));
    }

    fn all(&mut self, msg: &ServerMsg) {
        self.send.push((To::All, wire::frame(msg)));
    }
}

#[derive(Debug)]
struct Human {
    name: String,
    conn: Option<ConnId>,
    /// Set while disconnected: the player goes at this tick.
    grace_until: Option<u32>,
    /// Which bedroom is theirs.
    slot: u8,
    inputs: VecDeque<Input>,
    ack: Tick,
    progress: Progress,
    /// Who here has a problem for this player, and which.
    offers: Vec<(ActorId, &'static Scenario)>,
    /// The props used this visit, by index.
    used: Vec<u8>,
}

#[derive(Debug)]
struct Actor {
    kind: Kind,
    look: Look,
    at: Where,
    body: Body,
    input: Input,
}

impl Actor {
    fn state(&self, id: ActorId) -> ActorState {
        ActorState {
            id,
            kind: self.kind,
            look: self.look,
            at: self.at,
            body: self.body,
        }
    }
}

#[derive(Debug)]
pub struct Room {
    rng: Rng,
    now: u32,
    next_id: u32,
    humans: BTreeMap<ActorId, Human>,
    conns: BTreeMap<ConnId, ActorId>,
    actors: BTreeMap<ActorId, Actor>,
    npcs: BTreeMap<ActorId, Npc>,
    /// Messages for one player each, sent with the next tick.
    mail: Vec<(ActorId, ServerMsg)>,
    roster_sent: Option<Vec<Member>>,
}

impl Room {
    pub fn new(seed: u64) -> Room {
        let mut room = Room {
            rng: Rng::new(seed),
            now: 0,
            next_id: 1,
            humans: BTreeMap::new(),
            conns: BTreeMap::new(),
            actors: BTreeMap::new(),
            npcs: BTreeMap::new(),
            mail: Vec::new(),
            roster_sent: None,
        };
        for place in Place::ALL {
            let at = Where::public(place);
            for (look, body, brain) in npc::populate(&at.site(), &mut room.rng) {
                let id = room.fresh_id();
                room.actors.insert(
                    id,
                    Actor {
                        kind: Kind::Townsperson,
                        look,
                        at,
                        body,
                        input: Input::default(),
                    },
                );
                room.npcs.insert(id, brain);
            }
        }
        room
    }

    pub fn is_empty(&self) -> bool {
        self.humans.is_empty()
    }

    pub fn summary(&self) -> Summary {
        Summary {
            players: self.humans.len().min(255) as u8,
            host: self.humans.values().next().map(|h| h.name.clone()),
            stage: Stage::Playing,
        }
    }

    fn fresh_id(&mut self) -> ActorId {
        let id = ActorId(self.next_id);
        self.next_id = self.next_id.wrapping_add(1).max(1);
        id
    }

    // ---- membership -------------------------------------------------------

    /// A socket's first frame.
    pub fn join(&mut self, conn: ConnId, hello: &[u8]) -> Result<Step, WireError> {
        let ClientMsg::Hello {
            name,
            look,
            resume,
            progress,
        } = wire::decode_client(hello)?
        else {
            return Err(WireError::Unexpected);
        };
        let name = clean_name(&name);
        let look = look.sanitized();
        let mut step = Step::default();
        if let Some(id) = resume
            && let Some(h) = self.humans.get_mut(&id)
        {
            if let Some(old) = h.conn.replace(conn) {
                self.conns.remove(&old);
                step.one(old, &ServerMsg::Replaced);
                step.close.push(old);
            }
            h.grace_until = None;
            h.name = name;
            // A new socket means a new replica, which counts its inputs
            // from one again.
            h.inputs.clear();
            h.ack = Tick(0);
            if let Some(a) = self.actors.get_mut(&id) {
                a.look = look;
            }
            self.conns.insert(conn, id);
            self.welcome(conn, id, &mut step);
            return Ok(step);
        }
        if self.humans.len() >= MAX_PLAYERS {
            step.one(
                conn,
                &ServerMsg::Refused(format!("This room already has {MAX_PLAYERS} players.")),
            );
            step.close.push(conn);
            return Ok(step);
        }
        let slot = (0..MAX_PLAYERS as u8)
            .find(|s| self.humans.values().all(|h| h.slot != *s))
            .expect("fewer than MAX_PLAYERS humans");
        let id = self.fresh_id();
        let home = Where::bedroom(slot);
        let site = home.site();
        self.actors.insert(
            id,
            Actor {
                kind: Kind::Player,
                look,
                at: home,
                body: Body {
                    pos: site.spawn,
                    yaw: site.spawn_yaw,
                    ..Body::default()
                },
                input: Input::default(),
            },
        );
        self.humans.insert(
            id,
            Human {
                name,
                conn: Some(conn),
                grace_until: None,
                slot,
                inputs: VecDeque::new(),
                ack: Tick(0),
                progress: progress.sanitized(),
                offers: Vec::new(),
                used: Vec::new(),
            },
        );
        self.conns.insert(conn, id);
        self.welcome(conn, id, &mut step);
        Ok(step)
    }

    fn welcome(&mut self, conn: ConnId, id: ActorId, step: &mut Step) {
        step.one(
            conn,
            &ServerMsg::Welcome {
                you: id,
                tick: Tick(self.now),
            },
        );
        step.one(conn, &ServerMsg::Roster(self.roster()));
        if let Some(h) = self.humans.get(&id) {
            step.one(conn, &ServerMsg::Progress(h.progress.clone()));
            step.one(conn, &ServerMsg::Offers(offers(h)));
        }
    }

    /// The socket closed. The player waits out the grace.
    pub fn leave(&mut self, conn: ConnId) -> Step {
        if let Some(id) = self.conns.remove(&conn)
            && let Some(h) = self.humans.get_mut(&id)
            && h.conn == Some(conn)
        {
            h.conn = None;
            h.grace_until = Some(self.now + GRACE_TICKS);
        }
        Step::default()
    }

    /// One frame from a joined socket.
    pub fn frame(&mut self, conn: ConnId, bytes: &[u8]) -> Result<Step, WireError> {
        let msg = wire::decode_client(bytes)?;
        let Some(&id) = self.conns.get(&conn) else {
            return Err(WireError::Unexpected);
        };
        let mut step = Step::default();
        match msg {
            ClientMsg::Hello { .. } => return Err(WireError::Unexpected),
            ClientMsg::Input(input) => {
                if let Some(h) = self.humans.get_mut(&id)
                    && input.tick > h.ack
                    && h.inputs.back().is_none_or(|i| input.tick > i.tick)
                {
                    if h.inputs.len() == MAX_QUEUED {
                        h.inputs.pop_front();
                    }
                    h.inputs.push_back(input.clamped());
                }
            }
            ClientMsg::Act(action) => self.act(id, action),
            ClientMsg::Leave => {
                self.conns.remove(&conn);
                self.remove_human(id);
                step.close.push(conn);
            }
        }
        Ok(step)
    }

    fn remove_human(&mut self, id: ActorId) {
        if self.humans.remove(&id).is_some() {
            self.actors.remove(&id);
        }
    }

    fn act(&mut self, id: ActorId, action: Action) {
        match action {
            Action::Warp(place) => self.warp(id, place),
            Action::Answer { npc, choice } => self.answer(id, npc, choice),
            Action::Use(prop) => self.use_prop(id, prop),
        }
    }

    /// Where `id` stands, if they are in the room.
    fn standing(&self, id: ActorId) -> Option<(Where, Vec2)> {
        self.actors.get(&id).map(|a| (a.at, a.body.pos))
    }

    fn answer(&mut self, id: ActorId, npc: ActorId, choice: u8) {
        let Some((at, pos)) = self.standing(id) else {
            return;
        };
        let Some(other) = self.standing(npc) else {
            return;
        };
        if other.0 != at || other.1.distance(pos) > TALK_REACH {
            return;
        }
        let Some(h) = self.humans.get_mut(&id) else {
            return;
        };
        let Some(i) = h.offers.iter().position(|(n, _)| *n == npc) else {
            return;
        };
        let Some(outcome) = h.progress.answer(h.offers[i].1, choice) else {
            return;
        };
        h.offers.remove(i);
        let (progress, left) = (h.progress.clone(), offers(h));
        self.mail.push((id, ServerMsg::Answered(outcome)));
        self.mail.push((id, ServerMsg::Progress(progress)));
        self.mail.push((id, ServerMsg::Offers(left)));
    }

    fn use_prop(&mut self, id: ActorId, prop: u8) {
        let Some((at, pos)) = self.standing(id) else {
            return;
        };
        let Some(h) = self.humans.get_mut(&id) else {
            return;
        };
        let Some((found, stat, _)) =
            progress::activity_near(&at.site(), pos, &h.used).filter(|(i, ..)| *i == prop)
        else {
            return;
        };
        h.used.push(found);
        let gain = h.progress.train(stat);
        let progress = h.progress.clone();
        self.mail
            .push((id, ServerMsg::Trained { prop, stat, gain }));
        self.mail.push((id, ServerMsg::Progress(progress)));
    }

    /// Puts `id` at the arrival spot of `place`, or of its own bedroom.
    fn warp(&mut self, id: ActorId, place: Place) {
        let Some(h) = self.humans.get_mut(&id) else {
            return;
        };
        let to = match place {
            Place::Bedroom => Where::bedroom(h.slot),
            p => Where::public(p),
        };
        // Inputs sent for the old place would walk the new one.
        h.inputs.clear();
        let Some(a) = self.actors.get_mut(&id) else {
            return;
        };
        if a.at == to {
            return;
        }
        let site = to.site();
        // Spread arrivals a little so friends warping together don't stack.
        let jitter = crate::geom::Vec2::new(self.rng.range(-1.0, 1.0), self.rng.range(-0.5, 0.5));
        a.at = to;
        a.body = Body {
            pos: site.spawn + jitter,
            yaw: site.spawn_yaw,
            ..Body::default()
        };
        a.input = Input::default();
        h.used.clear();
        h.offers.clear();
        if place != Place::Bedroom {
            let picks = h.progress.offers(place, &mut self.rng);
            let mut free: Vec<ActorId> = self
                .actors
                .iter()
                .filter(|(n, a)| a.at == to && self.npcs.contains_key(n))
                .map(|(n, _)| *n)
                .collect();
            for s in picks {
                if free.is_empty() {
                    break;
                }
                let npc = free.swap_remove(self.rng.below(free.len() as u32) as usize);
                h.offers.push((npc, s));
            }
        }
        self.mail.push((id, ServerMsg::Arrived(place)));
        self.mail.push((id, ServerMsg::Offers(offers(h))));
    }

    // ---- the tick ---------------------------------------------------------

    pub fn tick(&mut self) -> Step {
        self.now += 1;
        self.expire();
        self.take_inputs();
        self.think();
        self.move_actors();
        let mut step = Step::default();
        self.publish(&mut step);
        step
    }

    fn expire(&mut self) {
        let now = self.now;
        let gone: Vec<ActorId> = self
            .humans
            .iter()
            .filter(|(_, h)| h.grace_until.is_some_and(|g| g <= now))
            .map(|(id, _)| *id)
            .collect();
        for id in gone {
            self.remove_human(id);
        }
    }

    fn take_inputs(&mut self) {
        for (id, h) in &mut self.humans {
            let Some(a) = self.actors.get_mut(id) else {
                continue;
            };
            match h.inputs.pop_front() {
                Some(input) => {
                    h.ack = input.tick;
                    a.input = input;
                }
                None => {
                    a.input.mv = crate::geom::Vec2::ZERO;
                    a.input.jump = false;
                }
            }
        }
    }

    /// Each townsperson decides what to do, minding the nearest player.
    fn think(&mut self) {
        let players: Vec<(Where, Vec2)> = self
            .humans
            .keys()
            .filter_map(|id| self.standing(*id))
            .collect();
        for (id, brain) in &mut self.npcs {
            let Some(a) = self.actors.get_mut(id) else {
                continue;
            };
            let near = players
                .iter()
                .filter(|(at, _)| *at == a.at)
                .map(|(_, p)| *p)
                .min_by(|p, q| p.distance(a.body.pos).total_cmp(&q.distance(a.body.pos)));
            a.input = brain.think(a.body, near, &a.at.site(), self.now, &mut self.rng);
        }
    }

    fn move_actors(&mut self) {
        for a in self.actors.values_mut() {
            let site = a.at.site();
            a.body = physics::step(a.body, &a.input, &site.solids);
            a.input.jump = false;
        }
    }

    fn roster(&self) -> Vec<Member> {
        self.humans
            .iter()
            .filter_map(|(id, h)| {
                Some(Member {
                    id: *id,
                    name: h.name.clone(),
                    at: self.actors.get(id)?.at,
                    online: h.conn.is_some(),
                })
            })
            .collect()
    }

    fn publish(&mut self, step: &mut Step) {
        let roster = self.roster();
        if self.roster_sent.as_ref() != Some(&roster) {
            step.all(&ServerMsg::Roster(roster.clone()));
            self.roster_sent = Some(roster);
        }
        let mut mail = std::mem::take(&mut self.mail);
        for (id, h) in &self.humans {
            let Some(conn) = h.conn else { continue };
            for (_, msg) in mail.extract_if(.., |(to, _)| to == id) {
                step.one(conn, &msg);
            }
            let Some(me) = self.actors.get(id) else {
                continue;
            };
            let actors = self
                .actors
                .iter()
                .filter(|(_, a)| a.at == me.at && a.body.pos.distance(me.body.pos) <= VIEW)
                .take(256)
                .map(|(id, a)| a.state(*id))
                .collect();
            step.one(
                conn,
                &ServerMsg::Snapshot {
                    tick: Tick(self.now),
                    ack: h.ack,
                    actors,
                },
            );
        }
    }
}

/// What a player's offers look like on the wire.
fn offers(h: &Human) -> Vec<Offer> {
    h.offers
        .iter()
        .map(|(npc, s)| Offer {
            npc: *npc,
            scenario: s.id.to_owned(),
        })
        .collect()
}

#[cfg(test)]
mod tests;
