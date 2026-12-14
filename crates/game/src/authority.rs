//! The server half. One `Room` per room name: who is in it, where each
//! player is, the townspeople, and the tick.
//!
//! Everyone arrives in their own bedroom and travels from place to place,
//! standing still while the trip lasts (`travel::Way`). A
//! snapshot holds only the people in the recipient's own place, so a
//! bedroom is private and friends meet by going to the same place.
//!
//! Each arrival somewhere public hands a few of the townspeople there a
//! problem for that player alone, so two friends in the gym each meet
//! their own. Answers and training change the player's `Progress`, which
//! goes back to their browser to keep.
//!
//! Players talk in fixed phrases and emotes, heard by everyone in the same
//! place. Friendship grows from time spent in the same place, from
//! answering each other, from a high five returned, and from both getting
//! the same problem right.

use std::collections::{BTreeMap, VecDeque};

use crate::geom::Vec2;
use crate::model::{
    ActorId, ActorState, Body, ConnId, Emote, Expression, Input, Kind, Look, Member, PlayerId,
    TICK_HZ, Tick,
};
use crate::npc::{self, Npc};
use crate::physics;
use crate::place::{Place, Where};
use crate::progress::{self, Progress};
use crate::rng::Rng;
use crate::rooms::{Stage, Summary};
use crate::save::clean_name;
use crate::scenario::{Scenario, Verdict};
use crate::travel::Way;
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
/// A player may say or do something this often.
const EXPRESS_EVERY: u32 = TICK_HZ;
/// Two players this close hear each other's phrases.
pub const HEAR: f32 = 8.0;
/// Answering someone within this long of them counts as an exchange.
const EXCHANGE_WITHIN: u32 = 10 * TICK_HZ;
/// A high five returned within this long, this close, lands.
const HIGH_FIVE_WITHIN: u32 = 3 * TICK_HZ;
pub const HIGH_FIVE_REACH: f32 = 2.5;
/// A pair earns from each kind of moment at most this often.
const BOND_COOLDOWN: u32 = 30 * TICK_HZ;
/// Friendship from an exchange, a high five, a minute together, and both
/// getting the same problem right.
pub const EXCHANGE: u8 = 2;
pub const HIGH_FIVE: u8 = 5;
pub const TOGETHER: u8 = 1;
const TOGETHER_EVERY: u32 = 60 * TICK_HZ;
pub const BOTH_RIGHT: u8 = 3;

/// What brought two players closer, for its cooldown.
#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Moment {
    Exchange,
    HighFive,
}

/// Where frames go.
pub use lightrooms::To;

/// What a call into the room produced: frames to send, sockets to close.
pub type Step = lightrooms::Step<Frame>;

/// `Step`'s frame builders. A trait, since `Step` is lightrooms'.
trait Emit {
    fn one(&mut self, conn: ConnId, msg: &ServerMsg);
    fn all(&mut self, msg: &ServerMsg);
}

impl Emit for Step {
    fn one(&mut self, conn: ConnId, msg: &ServerMsg) {
        self.send.push((To::One(conn), wire::frame(msg)));
    }

    fn all(&mut self, msg: &ServerMsg) {
        self.send.push((To::All, wire::frame(msg)));
    }
}

#[derive(Debug)]
struct Human {
    player: PlayerId,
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
    /// What this player last said or did, and when.
    last: Option<(u32, Expression)>,
    /// Where this player is headed, how, and the tick they get there.
    trip: Option<(Place, Way, u32)>,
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
    /// When each pair last grew closer from each kind of moment.
    moments: BTreeMap<(PlayerId, PlayerId, Moment), u32>,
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
            moments: BTreeMap::new(),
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
            player,
        } = wire::decode_client(hello)?
        else {
            return Err(WireError::Unexpected);
        };
        let name = clean_name(&name);
        let look = look.sanitized();
        let player = if player == PlayerId(0) {
            PlayerId(u64::from(self.rng.next_u32()) << 32 | u64::from(self.rng.next_u32()))
        } else {
            player
        };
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
            step.one(conn, &ServerMsg::RoomFull);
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
                player,
                name,
                conn: Some(conn),
                grace_until: None,
                slot,
                inputs: VecDeque::new(),
                ack: Tick(0),
                progress: progress.sanitized(),
                offers: Vec::new(),
                used: Vec::new(),
                last: None,
                trip: None,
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
            if let Some((to, by, at)) = h.trip {
                let ticks = at.saturating_sub(self.now);
                step.one(conn, &ServerMsg::Leaving { to, by, ticks });
            }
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
            Action::Warp(place) => self.set_out(id, place),
            Action::Answer { npc, choice } => self.answer(id, npc, choice),
            Action::Use(prop) => self.use_prop(id, prop),
            Action::Express(what) => self.express(id, what),
            Action::Join(other) => self.join_player(id, other),
            Action::Stay => self.stay(id),
            Action::Dress(look) => self.dress(id, look),
        }
    }

    fn dress(&mut self, id: ActorId, look: Look) {
        if let Some(a) = self.actors.get_mut(&id)
            && a.at.place == Place::Bedroom
        {
            a.look = look.sanitized();
        }
    }

    fn travelling(&self, id: ActorId) -> bool {
        self.humans.get(&id).is_some_and(|h| h.trip.is_some())
    }

    /// Starts `id` on a trip to `place` the fastest way their score has
    /// unlocked, unless they are there or already headed there. Going back
    /// where they are turns them round.
    fn set_out(&mut self, id: ActorId, place: Place) {
        let (Some(h), Some(a)) = (self.humans.get_mut(&id), self.actors.get(&id)) else {
            return;
        };
        if a.at == destination(h, place) {
            if h.trip.take().is_some() {
                self.mail.push((id, ServerMsg::Stayed));
            }
            return;
        }
        if h.trip.is_some_and(|(to, ..)| to == place) {
            return;
        }
        let by = Way::best(h.progress.score());
        let ticks = by.ticks();
        h.trip = Some((place, by, self.now + ticks));
        self.mail.push((
            id,
            ServerMsg::Leaving {
                to: place,
                by,
                ticks,
            },
        ));
    }

    fn stay(&mut self, id: ActorId) {
        if let Some(h) = self.humans.get_mut(&id)
            && h.trip.take().is_some()
        {
            self.mail.push((id, ServerMsg::Stayed));
        }
    }

    /// Everyone whose trip is over gets there.
    fn arrive_all(&mut self) {
        let now = self.now;
        let due: Vec<(ActorId, Place)> = self
            .humans
            .iter()
            .filter_map(|(id, h)| match h.trip {
                Some((to, _, at)) if at <= now => Some((*id, to)),
                _ => None,
            })
            .collect();
        for (id, to) in due {
            if let Some(h) = self.humans.get_mut(&id) {
                h.trip = None;
            }
            self.arrive(id, to);
        }
    }

    /// The other players in `id`'s place, by id, with where they stand.
    fn beside(&self, id: ActorId) -> Vec<(ActorId, Vec2)> {
        let Some((at, _)) = self.standing(id) else {
            return Vec::new();
        };
        self.humans
            .keys()
            .filter(|o| **o != id)
            .filter_map(|o| Some((*o, self.standing(*o)?)))
            .filter(|(_, (w, _))| *w == at)
            .map(|(o, (_, p))| (o, p))
            .collect()
    }

    fn express(&mut self, id: ActorId, what: Expression) {
        let now = self.now;
        let Some((_, pos)) = self.standing(id) else {
            return;
        };
        let Some(h) = self.humans.get_mut(&id) else {
            return;
        };
        if h.last.is_some_and(|(t, _)| now - t < EXPRESS_EVERY) {
            return;
        }
        h.last = Some((now, what));
        let beside = self.beside(id);
        for (o, _) in beside.iter().chain([(id, pos)].iter()) {
            self.mail.push((*o, ServerMsg::Expressed { who: id, what }));
        }
        for (o, at) in beside {
            let Some((then, theirs)) = self.humans.get(&o).and_then(|h| h.last) else {
                continue;
            };
            let ago = now - then;
            let five = Expression::Emote(Emote::HighFive);
            if what == five
                && theirs == five
                && ago <= HIGH_FIVE_WITHIN
                && at.distance(pos) <= HIGH_FIVE_REACH
            {
                self.moment(id, o, Moment::HighFive, HIGH_FIVE);
            } else if ago <= EXCHANGE_WITHIN && at.distance(pos) <= HEAR {
                self.moment(id, o, Moment::Exchange, EXCHANGE);
            }
        }
    }

    /// `a` and `b` shared a moment of this kind, unless they did lately.
    fn moment(&mut self, a: ActorId, b: ActorId, kind: Moment, by: u8) {
        let (Some(pa), Some(pb)) = (self.humans.get(&a), self.humans.get(&b)) else {
            return;
        };
        let key = (pa.player.min(pb.player), pa.player.max(pb.player), kind);
        if self
            .moments
            .get(&key)
            .is_some_and(|t| self.now - t < BOND_COOLDOWN)
        {
            return;
        }
        self.moments.insert(key, self.now);
        self.bond(a, b, by);
    }

    /// `a` and `b` grow closer by `by`, each in their own progress.
    fn bond(&mut self, a: ActorId, b: ActorId, by: u8) {
        let (Some(ha), Some(hb)) = (self.humans.get(&a), self.humans.get(&b)) else {
            return;
        };
        if ha.player == hb.player {
            return;
        }
        let ends = [
            (a, hb.player, hb.name.clone()),
            (b, ha.player, ha.name.clone()),
        ];
        for (me, other, name) in ends {
            let Some(h) = self.humans.get_mut(&me) else {
                continue;
            };
            if h.progress.befriend(other, &name, by) {
                self.mail.push((me, ServerMsg::Befriended(name)));
            }
            self.mail
                .push((me, ServerMsg::Progress(h.progress.clone())));
        }
    }

    /// Sets out for where `other` is, unless they're at home.
    fn join_player(&mut self, id: ActorId, other: ActorId) {
        let Some((at, _)) = self
            .standing(other)
            .filter(|_| self.humans.contains_key(&other))
        else {
            return;
        };
        if at.place == Place::Bedroom {
            let name = self
                .humans
                .get(&other)
                .map_or_else(String::new, |h| h.name.clone());
            self.mail.push((id, ServerMsg::AtHome(name)));
            return;
        }
        self.set_out(id, at.place);
    }

    /// Where `id` stands, if they are in the room.
    fn standing(&self, id: ActorId) -> Option<(Where, Vec2)> {
        self.actors.get(&id).map(|a| (a.at, a.body.pos))
    }

    fn answer(&mut self, id: ActorId, npc: ActorId, choice: u8) {
        if self.travelling(id) {
            return;
        }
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
        let outcome_id = outcome.scenario.clone();
        h.offers.remove(i);
        let (progress, left) = (h.progress.clone(), offers(h));
        self.mail.push((id, ServerMsg::Answered(outcome)));
        self.mail.push((id, ServerMsg::Progress(progress)));
        self.mail.push((id, ServerMsg::Offers(left)));
        let right = |p: &Progress| {
            p.journal.iter().any(|e| {
                e.scenario == outcome_id && e.choice().is_some_and(|c| c.verdict == Verdict::Good)
            })
        };
        let Some(me) = self.humans.get(&id) else {
            return;
        };
        if !right(&me.progress) {
            return;
        }
        let both: Vec<ActorId> = self
            .humans
            .iter()
            .filter(|(o, h)| **o != id && right(&h.progress))
            .map(|(o, _)| *o)
            .collect();
        for o in both {
            self.bond(id, o, BOTH_RIGHT);
        }
    }

    fn use_prop(&mut self, id: ActorId, prop: u8) {
        if self.travelling(id) {
            return;
        }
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
    fn arrive(&mut self, id: ActorId, place: Place) {
        let Some(h) = self.humans.get_mut(&id) else {
            return;
        };
        let to = destination(h, place);
        // Inputs sent for the old place would walk the new one.
        h.inputs.clear();
        let Some(a) = self.actors.get_mut(&id) else {
            return;
        };
        if a.at == to {
            return;
        }
        let site = to.site();
        // Spread arrivals a little so friends arriving together don't stack.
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
                let npc = free.swap_remove(self.rng.below(free.len()));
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
        self.arrive_all();
        self.take_inputs();
        self.think();
        self.move_actors();
        if self.now.is_multiple_of(TOGETHER_EVERY) {
            self.together();
        }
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
                    if h.trip.is_some() {
                        // On the way somewhere: you stand and wait.
                        a.input.mv = crate::geom::Vec2::ZERO;
                        a.input.jump = false;
                    }
                }
                None => {
                    a.input.mv = crate::geom::Vec2::ZERO;
                    a.input.jump = false;
                }
            }
        }
    }

    /// Every pair of players online in the same public place grows closer.
    fn together(&mut self) {
        let here: Vec<(ActorId, Where)> = self
            .humans
            .iter()
            .filter(|(_, h)| h.conn.is_some())
            .filter_map(|(id, _)| Some((*id, self.standing(*id)?.0)))
            .filter(|(_, at)| at.place != Place::Bedroom)
            .collect();
        for (i, (a, at)) in here.iter().enumerate() {
            for (b, bt) in &here[i + 1..] {
                if at == bt {
                    self.bond(*a, *b, TOGETHER);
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
                    player: h.player,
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

/// The site `place` means for `h`: their own bedroom, or the public place.
fn destination(h: &Human, place: Place) -> Where {
    match place {
        Place::Bedroom => Where::bedroom(h.slot),
        p => Where::public(p),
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

impl lightrooms::Game for Room {
    type Frame = Frame;
    type Error = WireError;
    const MAX_CLIENT_FRAME: usize = crate::wire::MAX_CLIENT_FRAME;

    fn new(seed: u64) -> Room {
        Room::new(seed)
    }

    fn join(&mut self, conn: ConnId, hello: &[u8]) -> Result<Step, WireError> {
        Room::join(self, conn, hello)
    }

    fn frame(&mut self, conn: ConnId, bytes: &[u8]) -> Result<Step, WireError> {
        Room::frame(self, conn, bytes)
    }

    fn leave(&mut self, conn: ConnId) -> Step {
        Room::leave(self, conn)
    }

    fn tick(&mut self) -> Step {
        Room::tick(self)
    }

    fn summary(&self) -> lightrooms::rooms::Summary {
        Room::summary(self)
    }

    fn is_empty(&self) -> bool {
        Room::is_empty(self)
    }

    fn full() -> Frame {
        crate::rooms::full()
    }
}
