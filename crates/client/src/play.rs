//! The running app: the session, the controls, the camera, the GPU, and the
//! signals the Leptos chrome reads.
//!
//! Frames are applied in the socket handler, which also pumps the 50 ms
//! input clock, so a background tab whose rAF is throttled still tracks the
//! room. rAF only draws.

use client::i18n::{t, tf};
use std::cell::{Cell, RefCell};
use std::rc::{Rc, Weak};
use std::time::Duration;

use client::auto;
use client::draw;
use client::gait::Gaits;
use client::input::{Controls, Ticker};
use game::scenario::{Scenario, Setback, Stat};
use game::{
    Action, ActorId, Event, Expression, Nearby, Outcome, Place, Progress, Replica, Stats, Vec2,
    ViewState,
};
use leptos::prelude::*;
use web_sys::HtmlCanvasElement;

use crate::collab::{Got, Session, Socket};

pub type Shared = Rc<RefCell<Play>>;

const TOAST_MS: f64 = 4000.0;
/// Auto mode lets you look round a place this long before it moves on.
const AUTO_LOOK_MS: f64 = 1500.0;
const MAX_DPR: f64 = 2.0;
/// The HUD refreshes at most this often.
const HUD_EVERY_MS: f64 = 150.0;

pub fn now_ms() -> f64 {
    web_sys::window()
        .and_then(|w| w.performance())
        .map_or(0.0, |p| p.now())
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum Screen {
    Connecting,
    Game,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Toast {
    pub text: String,
    pub until_ms: f64,
}

/// Another player in the room, and where they are.
#[derive(Clone, Debug, PartialEq)]
pub struct PlayerView {
    pub id: ActorId,
    pub name: String,
    pub place: Place,
    /// In the same place as you.
    pub here: bool,
    pub online: bool,
    /// Your friendship points with them.
    pub points: u8,
    pub friends: bool,
    /// Somewhere public that isn't where you are: you can go to them.
    pub joinable: bool,
}

/// Words or an emote over someone's head, placed as fractions of the
/// screen.
#[derive(Clone, Debug, PartialEq)]
pub struct Bubble {
    pub key: u32,
    pub text: String,
    pub x: f32,
    pub y: f32,
    pub mine: bool,
}

/// How long a bubble stays up.
const BUBBLE_MS: f64 = 3000.0;

/// What a bubble says for an expression.
pub fn bubble_text(what: Expression) -> String {
    match what {
        Expression::Say(p) => t(p.text()).to_owned(),
        Expression::Emote(e) => format!("{} {}", e.icon(), t(e.name())),
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct Hud {
    pub place: Place,
    pub players: Vec<PlayerView>,
    pub score: i32,
    pub stats: Stats,
    pub setbacks: Vec<Setback>,
    /// What the interact button would do here, said for its label.
    pub nearby: Option<String>,
}

/// The card over the game, when one is open.
#[derive(Clone, Debug, PartialEq)]
pub enum Card {
    /// A townsperson's problem, waiting for your answer.
    Ask {
        npc: ActorId,
        scenario: &'static Scenario,
    },
    /// What your answer did, and why.
    Told(Outcome),
}

/// Plain copies of app state for the chrome.
#[derive(Copy, Clone, Debug)]
pub struct Ui {
    pub screen: RwSignal<Screen>,
    pub gpu: RwSignal<String>,
    pub hud: RwSignal<Option<Hud>>,
    pub toasts: RwSignal<Vec<Toast>>,
    /// The list of places to warp to is open.
    pub warp: RwSignal<bool>,
    pub card: RwSignal<Option<Card>>,
    pub journal: RwSignal<bool>,
    pub progress: RwSignal<Option<Progress>>,
    /// The list of phrases and emotes is open.
    pub say: RwSignal<bool>,
    pub bubbles: RwSignal<Vec<Bubble>>,
    /// The trip you are on, if any.
    pub trip: RwSignal<Option<TripView>>,
    /// Auto mode is on: it takes you from problem to problem.
    pub auto: RwSignal<bool>,
}

/// The trip you are on, as the banner over the street shows it.
#[derive(Copy, Clone, Debug, PartialEq)]
pub struct TripView {
    pub to: Place,
    pub by: game::Way,
    /// Whole seconds still to go.
    pub left: u32,
    /// The next way your score would unlock that makes trips faster.
    pub next: Option<game::Way>,
}

impl Ui {
    /// A card or the journal is open, or you are on your way somewhere,
    /// so walking stops.
    pub fn busy(&self) -> bool {
        self.card.with_untracked(Option::is_some)
            || self.journal.get_untracked()
            || self.trip.with_untracked(Option::is_some)
    }
}

impl Ui {
    pub fn new() -> Ui {
        Ui {
            screen: RwSignal::new(Screen::Connecting),
            gpu: RwSignal::new("starting GPU".into()),
            hud: RwSignal::new(None),
            toasts: RwSignal::new(Vec::new()),
            warp: RwSignal::new(false),
            card: RwSignal::new(None),
            journal: RwSignal::new(false),
            progress: RwSignal::new(None),
            say: RwSignal::new(false),
            bubbles: RwSignal::new(Vec::new()),
            trip: RwSignal::new(None),
            auto: RwSignal::new(false),
        }
    }
}

fn set<T: PartialEq + Send + Sync + 'static>(s: RwSignal<T>, v: T) {
    if s.with_untracked(|old| *old != v) {
        s.set(v);
    }
}

#[derive(Debug)]
pub struct Play {
    pub ui: Ui,
    pub session: Session,
    pub controls: Controls,
    ticker: Ticker,
    gaits: Gaits,
    /// Turn the controls to face your body once it appears.
    align: bool,
    /// Last frame you were on the street, between places.
    walking: bool,
    pub gpu: Option<lightrender::Gpu>,
    pub gpu_status: String,
    pub canvas: Option<HtmlCanvasElement>,
    toasts: Vec<Toast>,
    /// The camera's eased height, and when it was.
    eye: Option<(f32, f64)>,
    /// Where you were last frame, to snap the camera round on a warp.
    at: Option<game::Where>,
    hud_at: f64,
    /// A card the room's answer or auto mode opened, for `sync` to show.
    opened: Option<Card>,
    /// The townsperson you last answered, until the room drops their offer.
    answered: Cell<Option<ActorId>>,
    /// Auto mode waits until then, to let you look round a new place.
    auto_after: f64,
    /// Auto mode's closest yet to whom it walks you to, and when.
    closest: (f32, f64),
    /// What each person last said or did, until when.
    said: Vec<(ActorId, Expression, f64)>,
    /// Where those show this frame, for `sync`.
    bubbles: Vec<Bubble>,
}

impl Play {
    pub fn new(ui: Ui, session: Session) -> Play {
        Play {
            ui,
            session,
            controls: Controls::default(),
            ticker: Ticker::default(),
            gaits: Gaits::default(),
            align: true,
            walking: false,
            gpu: None,
            gpu_status: "starting".into(),
            canvas: None,
            toasts: Vec::new(),
            eye: None,
            at: None,
            hud_at: f64::NEG_INFINITY,
            opened: None,
            answered: Cell::new(None),
            auto_after: f64::NEG_INFINITY,
            closest: (f32::INFINITY, 0.0),
            said: Vec::new(),
            bubbles: Vec::new(),
        }
    }

    fn toast(&mut self, text: String, now: f64) {
        self.toasts.push(Toast {
            text,
            until_ms: now + TOAST_MS,
        });
        if self.toasts.len() > 4 {
            self.toasts.remove(0);
        }
    }

    /// Applies one frame. False means the socket broke the protocol.
    fn on_frame(&mut self, bytes: &[u8]) -> bool {
        let now = now_ms();
        match self.session.receive(bytes, now) {
            Err(_) => return false,
            Ok(Got::Welcome) => self.align = true,
            Ok(Got::Full) => {
                crate::collab::leave_notice(&tf(
                    "The server is running its limit of {max} rooms, so #{room} could not start.",
                    &[
                        ("max", &game::rooms::MAX_ROOMS),
                        ("room", &self.session.room),
                    ],
                ));
                crate::collab::go_home();
                return true;
            }
            Ok(Got::Frame) => {}
        }
        let events = self
            .session
            .replica_mut()
            .map(Replica::take_events)
            .unwrap_or_default();
        for e in events {
            match e {
                Event::AtHome(name) => {
                    self.toast(tf("{name} is at home right now.", &[("name", &name)]), now);
                }
                Event::RoomFull => {
                    let max = game::MAX_PLAYERS;
                    self.toast(
                        tf("This room already has {max} players.", &[("max", &max)]),
                        now,
                    );
                }
                Event::Arrived(place) => {
                    self.toast(t(place.arrival()).into(), now);
                    self.answered.set(None);
                    self.auto_after = now + AUTO_LOOK_MS;
                }
                Event::Trained { stat, gain } => self.toast(trained(stat, gain), now),
                Event::Answered(o) => self.opened = Some(Card::Told(o)),
                Event::Expressed { who, what } => {
                    self.said.retain(|(w, ..)| *w != who);
                    self.said.push((who, what, now + BUBBLE_MS));
                    self.gaits.express(who, what, now);
                }
                Event::Befriended(name) => {
                    self.toast(
                        tf("You and {name} are friends now! 💛", &[("name", &name)]),
                        now,
                    );
                }
            }
        }
        let kept = self.session.replica().and_then(|r| r.progress()).cloned();
        if let Some(p) = kept
            && p != self.session.progress
        {
            crate::store::set_progress(&p);
            self.session.progress = p;
        }
        self.pump(now);
        true
    }

    /// What auto mode does now: opens a card, sets out, or returns where
    /// to walk, as the controls' move and yaw.
    fn autopilot(&mut self, now: f64) -> Option<(Vec2, f32)> {
        let ui = self.ui;
        if !ui.auto.get_untracked()
            || ui.busy()
            || ui.warp.get_untracked()
            || ui.say.get_untracked()
            || self.opened.is_some()
            || now < self.auto_after
            // Your own steering wins.
            || self.controls.intent().0 != Vec2::ZERO
        {
            return None;
        }
        let r = self.session.replica()?;
        if r.trip().is_some() {
            return None;
        }
        match client::auto::next(&r.view(now), self.answered.get()) {
            auto::Step::Wait => None,
            auto::Step::Walk { yaw, dist } => {
                if dist < self.closest.0 - 0.2 {
                    self.closest = (dist, now);
                }
                // Stuck behind something: sidestep a while, then try again.
                let stuck = now - self.closest.1;
                if stuck > 3000.0 {
                    self.closest = (f32::INFINITY, now);
                }
                let side = if stuck > 1500.0 { 1.0 } else { 0.0 };
                Some((Vec2::new(1.0, side), yaw))
            }
            auto::Step::Ask { npc, scenario } => {
                self.closest = (f32::INFINITY, now);
                self.opened = Some(Card::Ask { npc, scenario });
                None
            }
            auto::Step::Go(place) => {
                self.act(Action::Warp(place));
                self.auto_after = now + AUTO_LOOK_MS;
                None
            }
            auto::Step::Done => {
                ui.auto.set(false);
                self.toast(
                    t("Auto is off: no one has a problem for you right now. Train your stats to meet more.").into(),
                    now,
                );
                None
            }
        }
    }

    /// Sends every input tick that is due.
    fn pump(&mut self, now: f64) {
        let due = self.ticker.due(now);
        let steer = if due > 0 { self.autopilot(now) } else { None };
        if let Some((_, yaw)) = steer {
            self.controls.set_yaw(yaw);
        }
        for _ in 0..due {
            let Some(r) = self.session.replica_mut() else {
                continue;
            };
            let walking = r.trip().is_some();
            if walking != self.walking {
                self.walking = walking;
                self.align = !walking;
                self.eye = None;
                if walking {
                    // Look up the street, the way you walk.
                    self.controls.set_yaw(0.0);
                }
            }
            let at = r.view(now).me.map(|me| (me.at, me.body.yaw));
            // On arrival, and after every warp, face the way your body does.
            if let Some((at, yaw)) = at
                && (self.align || self.at != Some(at))
            {
                self.controls.set_yaw(yaw);
                self.align = false;
                self.at = Some(at);
                self.eye = None;
            }
            let (mv, yaw) = steer.unwrap_or_else(|| self.controls.intent());
            let mv = if self.ui.busy() { Vec2::ZERO } else { mv };
            let jump = self.controls.take_jump();
            if let Some(f) = r.input(mv, yaw, jump) {
                self.session.send(&f);
            }
        }
    }

    /// Draws one animation frame.
    fn frame(&mut self, now: f64) {
        self.controls.spin(now);
        self.pump(now);
        self.fit_canvas();
        let Some(gpu) = &mut self.gpu else { return };
        let aspect = gpu.aspect();
        let Some(view) = self.session.replica().map(|r| r.view(now)) else {
            return;
        };
        let Some(me) = view.me else { return };
        let trip = self.session.replica().and_then(|r| r.trip());
        let me = match trip {
            Some(t) => game::ActorState {
                body: client::street::body(t.done(now)),
                ..me
            },
            None => me,
        };
        if trip.is_some() {
            self.gaits.update(std::iter::once(&me), now);
        } else {
            self.gaits
                .update(view.me.iter().chain(view.others.iter()), now);
        }
        let dt = self.eye.map_or(0.0, |e| now - e.1);
        let eye_z = lightrender::scene::ease_eye(self.eye.map(|e| e.0), me.body.z, dt);
        self.eye = Some((eye_z, now));
        let site = me.at.site();
        let cam = draw::follow(
            me.body,
            eye_z,
            self.controls.intent().1,
            self.controls.look(),
        );
        let cam = lightrender::FollowCamera {
            distance: match trip {
                Some(_) => cam.distance,
                None => cam.free_distance(|a, b| draw::clip(&site, a, b)),
            },
            ..cam
        };
        let camera = cam.view(aspect);
        self.said.retain(|(.., until)| *until > now);
        self.bubbles = self
            .said
            .iter()
            .filter(|_| trip.is_none())
            .filter_map(|(who, what, _)| {
                let a = view.actor(*who)?;
                // Projected onto a 1 by 1 screen: fractions of the width and height.
                let [x, y] = camera.project(draw::over_head(draw::feet(a.body)), [1, 1])?;
                Some(Bubble {
                    key: who.0,
                    text: bubble_text(*what),
                    x,
                    y,
                    mine: *who == view.you,
                })
            })
            .collect();
        let frame = match trip {
            Some(t) => draw::Frame {
                instances: client::street::instances(t.to),
                figures: vec![draw::figure(&me, self.gaits.pose(me.id))],
                env: client::street::environment(),
            },
            None => draw::paint(&view, &self.gaits, camera.eye),
        };
        gpu.draw(&camera, &frame.scene((now / 1000.0) as f32));
    }

    fn fit_canvas(&mut self) {
        let Some(c) = &self.canvas else { return };
        let dpr = web_sys::window().map_or(1.0, |w| w.device_pixel_ratio().min(MAX_DPR));
        let w = (f64::from(c.client_width()) * dpr).round().max(1.0) as u32;
        let h = (f64::from(c.client_height()) * dpr).round().max(1.0) as u32;
        // Configuring the GPU sets the canvas to its size, so a GPU that
        // arrives after the canvas was fitted would shrink it back.
        if [c.width(), c.height()] != [w, h] {
            c.set_width(w);
            c.set_height(h);
        }
        if let Some(g) = &mut self.gpu
            && g.size() != [w, h]
        {
            g.resize(w, h);
        }
    }

    pub fn act(&self, a: Action) {
        if let Action::Answer { npc, .. } = a {
            self.answered.set(Some(npc));
        }
        self.session.send(&Replica::act(a));
    }

    /// Does what the interact button does here: uses a prop at once, or
    /// returns the card a townsperson's problem opens.
    pub fn interact(&self) -> Option<Card> {
        let nearby = self.session.replica()?.view(now_ms()).nearby()?;
        match nearby {
            Nearby::Talk { npc, scenario } => Some(Card::Ask { npc, scenario }),
            Nearby::Use { prop, .. } => {
                self.act(Action::Use(prop));
                None
            }
        }
    }
}

fn trained(stat: Stat, gain: i32) -> String {
    match gain {
        0 => tf("No {stat} gained this time.", &[("stat", &t(stat.name()))]),
        g => format!("+{g} {}", t(stat.name())),
    }
}

fn hud(view: &ViewState<'_>) -> Option<Hud> {
    let me = view.me?;
    let progress = view.progress.cloned().unwrap_or_default();
    let friend = |m: &game::Member| progress.friend(m.player);
    Some(Hud {
        score: progress.score(),
        stats: progress.stats,
        setbacks: progress.setbacks.clone(),
        nearby: view.nearby().map(|n| match n {
            Nearby::Talk { scenario, .. } => tf("Talk · {who}", &[("who", &t(scenario.who))]),
            Nearby::Use { verb, .. } => t(verb).to_owned(),
        }),
        place: me.at.place,
        players: view
            .roster
            .iter()
            .filter(|m| m.id != view.you)
            .map(|m| PlayerView {
                id: m.id,
                name: m.name.clone(),
                place: m.at.place,
                here: m.at == me.at,
                online: m.online,
                points: friend(m).map_or(0, |f| f.points),
                friends: friend(m).is_some_and(game::Friend::friends),
                joinable: m.online && m.at.place != Place::Bedroom && m.at != me.at,
            })
            .collect(),
    })
}

/// Copies app state into the chrome's signals. Call with no borrow held.
pub fn sync(sh: &Shared) {
    let now = now_ms();
    let mut guard = sh.borrow_mut();
    let p = &mut *guard;
    p.toasts.retain(|t| t.until_ms > now);
    let ui = p.ui;
    let toasts = p.toasts.clone();
    let gpu = p.gpu_status.clone();
    let opened = p.opened.take();
    let bubbles = p.bubbles.clone();
    let progress = p.session.replica().and_then(|r| r.progress()).cloned();
    let trip = p
        .session
        .replica()
        .and_then(|r| r.trip())
        .map(|t| TripView {
            to: t.to,
            by: t.by,
            left: t.left(now),
            next: game::Way::next(progress.as_ref().map_or(0, Progress::score)),
        });
    let Some(view) = p.session.replica().map(|r| r.view(now)) else {
        drop(guard);
        set(ui.screen, Screen::Connecting);
        set(ui.toasts, toasts);
        set(ui.gpu, gpu);
        return;
    };
    let due = now - p.hud_at >= HUD_EVERY_MS;
    let h = due.then(|| hud(&view));
    drop(view);
    if due {
        p.hud_at = now;
    }
    drop(guard);
    set(ui.screen, Screen::Game);
    set(ui.toasts, toasts);
    set(ui.gpu, gpu);
    if progress.is_some() {
        set(ui.progress, progress);
    }
    if opened.is_some() {
        set(ui.card, opened);
    }
    set(ui.bubbles, bubbles);
    set(ui.trip, trip);
    if let Some(h) = h {
        set(ui.hud, h);
    }
}

/// Leaves the room for the home page.
pub fn leave_room(sh: &Shared) {
    let welcomed = {
        let mut p = sh.borrow_mut();
        let welcomed = p.session.replica().is_some();
        p.session.leave();
        welcomed
    };
    if welcomed {
        set_timeout(crate::collab::go_home, Duration::from_millis(500));
    } else {
        crate::collab::go_home();
    }
}

/// Opens a socket to the room and keeps reopening it with backoff.
pub fn connect(sh: &Shared) {
    let url = crate::collab::url(&sh.borrow().session.room);
    let w: Weak<RefCell<Play>> = Rc::downgrade(sh);
    let (w1, w2, w3) = (w.clone(), w.clone(), w);
    let socket = Socket::open(
        &url,
        Rc::new(move || {
            if let Some(sh) = w1.upgrade() {
                sh.borrow().session.opened();
            }
        }),
        Rc::new(move |bytes: Vec<u8>| {
            if let Some(sh) = w2.upgrade() {
                let ok = sh.borrow_mut().on_frame(&bytes);
                if !ok {
                    lost(&sh);
                }
            }
        }),
        Rc::new(move || {
            if let Some(sh) = w3.upgrade() {
                lost(&sh);
            }
        }),
    );
    match socket {
        Some(s) => sh.borrow_mut().session.attach(s),
        None => lost(sh),
    }
}

fn lost(sh: &Shared) {
    if sh.borrow().session.leaving {
        crate::collab::go_home();
        return;
    }
    let wait = sh.borrow_mut().session.closed();
    sync(sh);
    let sh = sh.clone();
    set_timeout(move || connect(&sh), Duration::from_millis(u64::from(wait)));
}

/// Draws every animation frame for the life of the page.
pub fn animate(sh: Shared) {
    fn tick(sh: Shared) {
        request_animation_frame(move || {
            sh.borrow_mut().frame(now_ms());
            sync(&sh);
            tick(sh);
        });
    }
    tick(sh);
}
