//! The running app: the session, the controls, the camera, the GPU, the
//! speakers, and the signals the Leptos chrome reads.
//!
//! One 50 ms clock runs the room, pumped from rAF and from a timer besides,
//! so a background tab whose rAF is throttled still keeps time. rAF draws.

use client::i18n::{t, tf};
use std::cell::{Cell, RefCell};
use std::collections::VecDeque;
use std::rc::Rc;
use std::time::Duration;

use client::auto;
use client::draw;
use client::gait::Gaits;
use client::input::{Controls, TICK_MS, Ticker};
use client::music::Mood;
use client::sound::{self, Cue};
use game::scenario::{Scenario, Setback, Stat};
use game::{
    Action, ActorId, Event, Expression, Look, Nearby, Outcome, Place, Progress, Prop, Replica,
    Site, Stats, Vec2, ViewState,
};
use leptos::prelude::*;
use web_sys::HtmlCanvasElement;

use crate::audio::Audio;
use crate::collab::Session;

pub type Shared = Rc<RefCell<Play>>;

const TOAST_MS: f64 = 4000.0;
/// Next lets you look round a place this long before it moves on.
const NEXT_LOOK_MS: f64 = 1500.0;
const MAX_DPR: f64 = 2.0;
/// The HUD refreshes at most this often.
const HUD_EVERY_MS: f64 = 150.0;
/// Walking this close to your bedroom door asks where to go.
const DOOR_REACH: f32 = 1.3;
/// A click this close to the door, in fractions of the screen, opens it.
const DOOR_CLICK: f32 = 0.08;

pub fn now_ms() -> f64 {
    web_sys::window()
        .and_then(|w| w.performance())
        .map_or(0.0, |p| p.now())
}

#[derive(Clone, Debug, PartialEq)]
pub struct Toast {
    pub text: String,
    pub until_ms: f64,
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
    pub score: i32,
    pub level: usize,
    pub to_next_level: usize,
    pub look: game::Look,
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
    pub gpu: RwSignal<String>,
    /// Frames a second and triangles a frame, for the corner.
    pub perf: RwSignal<String>,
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
    /// Next was pressed: it takes you to the next problem, until its card
    /// opens.
    pub next: RwSignal<bool>,
    /// The avatar maker is open.
    pub dress: RwSignal<bool>,
    /// The list of keys is open.
    pub help: RwSignal<bool>,
    /// Whether sound effects and music play, as `Audio` keeps them.
    pub sound: RwSignal<bool>,
    pub music: RwSignal<bool>,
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
    /// A card, the journal, or the avatar maker is open, or you are on your
    /// way somewhere, so walking stops.
    pub fn busy(&self) -> bool {
        self.card.with_untracked(Option::is_some)
            || self.journal.get_untracked()
            || self.dress.get_untracked()
            || self.trip.with_untracked(Option::is_some)
    }

    pub fn new() -> Ui {
        Ui {
            gpu: RwSignal::new("starting GPU".into()),
            perf: RwSignal::new(String::new()),
            hud: RwSignal::new(None),
            toasts: RwSignal::new(Vec::new()),
            warp: RwSignal::new(false),
            card: RwSignal::new(None),
            journal: RwSignal::new(false),
            progress: RwSignal::new(None),
            say: RwSignal::new(false),
            bubbles: RwSignal::new(Vec::new()),
            trip: RwSignal::new(None),
            next: RwSignal::new(false),
            dress: RwSignal::new(false),
            help: RwSignal::new(false),
            sound: RwSignal::new(true),
            music: RwSignal::new(true),
        }
    }
}

fn set<T: PartialEq + Send + Sync + 'static>(s: RwSignal<T>, v: T) {
    if s.with_untracked(|old| *old != v) {
        s.set(v);
    }
}

/// Where the door of a bedroom stands.
fn door(site: &Site) -> Option<Vec2> {
    site.props
        .iter()
        .find(|q| q.prop == Prop::Door)
        .map(|q| site.center + q.at)
}

#[derive(Debug)]
pub struct Play {
    pub ui: Ui,
    pub session: Session,
    pub controls: Controls,
    pub audio: Audio,
    ticker: Ticker,
    gaits: Gaits,
    /// Turn the controls to face your body once it appears.
    align: bool,
    /// Last tick you were on the street, between places.
    walking: bool,
    pub gpu: Option<lightrender::Gpu>,
    pub gpu_status: String,
    pub canvas: Option<HtmlCanvasElement>,
    toasts: Vec<Toast>,
    /// The camera's eased height, and when it was.
    eye: Option<(f32, f64)>,
    /// Where you were last tick, to snap the camera round on a warp.
    at: Option<game::Where>,
    hud_at: f64,
    /// When each frame of the last second was drawn.
    frames: VecDeque<f64>,
    /// Triangles the last frame drew.
    triangles: u64,
    /// A card the room's answer or a townsperson you reached opened, for
    /// `sync` to show.
    opened: Option<Card>,
    /// The townsperson you last answered, until the room drops their offer.
    answered: Cell<Option<ActorId>>,
    /// Next waits until then, to let you look round a new place.
    next_after: f64,
    /// Next's closest yet to whom it walks you to, and when.
    closest: (f32, f64),
    /// You stood at your bedroom door last tick.
    at_door: bool,
    /// Where the door shows this frame, as fractions of the screen.
    door: Option<[f32; 2]>,
    /// What each person last said or did, until when.
    said: Vec<(ActorId, Expression, f64)>,
    /// Where those show this frame, for `sync`.
    bubbles: Vec<Bubble>,
}

impl Play {
    pub fn new(ui: Ui, session: Session) -> Play {
        let audio = Audio::new();
        ui.sound.set(audio.sound_on());
        ui.music.set(audio.music_on());
        Play {
            ui,
            session,
            controls: Controls::default(),
            audio,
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
            frames: VecDeque::new(),
            triangles: 0,
            opened: None,
            answered: Cell::new(None),
            next_after: f64::NEG_INFINITY,
            closest: (f32::INFINITY, 0.0),
            at_door: false,
            door: None,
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

    /// Shows and sounds what the room said, and keeps your progress.
    fn heard(&mut self, events: Vec<Event>, now: f64) {
        for e in events {
            if let Some(cue) = sound::event(&e) {
                self.audio.play(cue);
            }
            match e {
                Event::Arrived(place) => {
                    self.toast(t(place.arrival()).into(), now);
                    self.answered.set(None);
                    self.next_after = now + NEXT_LOOK_MS;
                }
                Event::Trained { stat, gain } => self.toast(trained(stat, gain), now),
                Event::Answered(o) => self.opened = Some(Card::Told(o)),
                Event::Expressed { who, what } => {
                    self.said.retain(|(w, ..)| *w != who);
                    self.said.push((who, what, now + BUBBLE_MS));
                    self.gaits.express(who, what, now);
                }
                // Only other players bring these, and you play alone.
                Event::AtHome(_) | Event::RoomFull | Event::Befriended(_) => {}
            }
        }
        let kept = self.session.replica().progress().cloned();
        if let Some(p) = kept
            && p != self.session.progress
        {
            crate::store::set_progress(&p);
            self.session.progress = p;
        }
    }

    /// Opens a townsperson's problem, which ends Next's walk.
    fn ask(&mut self, npc: ActorId, scenario: &'static Scenario, now: f64) {
        self.closest = (f32::INFINITY, now);
        self.opened = Some(Card::Ask { npc, scenario });
        self.ui.next.set(false);
    }

    /// Nothing open over the game that reaching someone would cover.
    fn free(&self) -> bool {
        !self.ui.busy() && !self.ui.warp.get_untracked() && self.opened.is_none()
    }

    /// Opens the problem of whoever you walked up to, or the places when
    /// you first step up to your bedroom door.
    fn reach(&mut self, now: f64) {
        let view = self.session.replica().view(now);
        let Some(me) = view.me else { return };
        let talk = match view.nearby() {
            Some(Nearby::Talk { npc, scenario }) if self.answered.get() != Some(npc) => {
                Some((npc, scenario))
            }
            _ => None,
        };
        let site = me.at.site();
        let at_door = self.session.replica().trip().is_none()
            && door(&site).is_some_and(|d| d.distance(me.body.pos) < DOOR_REACH);
        drop(view);
        if let Some((npc, scenario)) = talk
            && self.free()
        {
            self.ask(npc, scenario, now);
        }
        if at_door && !self.at_door && self.free() {
            self.audio.play(Cue::Tap);
            self.ui.warp.set(true);
        }
        self.at_door = at_door;
    }

    /// What Next does now: opens a card, sets out, or returns where to
    /// walk, as the controls' move and yaw.
    fn autopilot(&mut self, now: f64) -> Option<(Vec2, f32)> {
        let ui = self.ui;
        if !ui.next.get_untracked()
            || !self.free()
            || ui.say.get_untracked()
            || now < self.next_after
            // Your own steering wins.
            || self.controls.intent().0 != Vec2::ZERO
        {
            return None;
        }
        let r = self.session.replica();
        if r.trip().is_some() {
            return None;
        }
        match auto::next(&r.view(now), self.answered.get()) {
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
                self.ask(npc, scenario, now);
                None
            }
            auto::Step::Go(place) => {
                self.act(Action::Warp(place));
                self.next_after = now + NEXT_LOOK_MS;
                None
            }
            auto::Step::Done => {
                ui.next.set(false);
                self.toast(
                    t("No one has a problem for you right now. Train your stats to meet more.")
                        .into(),
                    now,
                );
                None
            }
        }
    }

    /// Runs every tick that is due: your input in, the room on a step, and
    /// what it said back out.
    pub fn pump(&mut self, now: f64) {
        let due = self.ticker.due(now);
        let steer = if due > 0 { self.autopilot(now) } else { None };
        if let Some((_, yaw)) = steer {
            self.controls.set_yaw(yaw);
        }
        for _ in 0..due {
            let r = self.session.replica_mut();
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
            let events = self.session.tick(now);
            self.heard(events, now);
            self.reach(now);
        }
        let r = self.session.replica();
        if let Some(at) = r.view(now).at() {
            self.audio.music(Mood::of(at.place, r.trip().is_some()));
        }
    }

    /// Draws one animation frame.
    fn frame(&mut self, now: f64) {
        self.controls.spin(now);
        self.pump(now);
        self.fit_canvas();
        let Some(gpu) = &mut self.gpu else { return };
        let aspect = gpu.aspect();
        let view = self.session.replica().view(now);
        let Some(me) = view.me else { return };
        let trip = self.session.replica().trip();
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
        // Projected onto a 1 by 1 screen: fractions of the width and height.
        let on_screen = |p: glam::Vec3| camera.project(p, [1, 1]);
        self.door = door(&site)
            .filter(|_| trip.is_none())
            .and_then(|d| on_screen(glam::Vec3::new(d.x, 1.0, d.y)));
        self.said.retain(|(.., until)| *until > now);
        self.bubbles = self
            .said
            .iter()
            .filter(|_| trip.is_none())
            .filter_map(|(who, what, _)| {
                let a = view.actor(*who)?;
                let [x, y] = on_screen(draw::over_head(draw::feet(a.body)))?;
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
        self.triangles = gpu.triangles();
        self.frames.push_back(now);
        while self.frames.front().is_some_and(|t| now - t > 1000.0) {
            self.frames.pop_front();
        }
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
        match self.session.replica().view(now_ms()).nearby()? {
            Nearby::Talk { npc, scenario } => Some(Card::Ask { npc, scenario }),
            Nearby::Use { prop, .. } => {
                self.act(Action::Use(prop));
                None
            }
        }
    }

    /// Whether a click at `x`, `y`, as fractions of the screen, is on the
    /// door.
    pub fn on_door(&self, x: f32, y: f32) -> bool {
        self.door
            .is_some_and(|[dx, dy]| (dx - x).hypot(dy - y) < DOOR_CLICK)
    }

    /// Wears `look`'s hair and clothes from now on, here and on later
    /// visits. Who you are underneath stays as you made yourself.
    pub fn dress(&mut self, look: Look) {
        let me = self.session.look;
        let look = Look {
            female: me.female,
            skin: me.skin,
            build: me.build,
            ..look
        };
        self.session.look = look;
        crate::store::set_look(&look);
        self.act(Action::Dress(look));
    }

    pub fn set_sound(&mut self, on: bool) {
        self.audio.set_sound(on);
        self.ui.sound.set(on);
    }

    pub fn set_music(&mut self, on: bool) {
        self.audio.set_music(on);
        self.ui.music.set(on);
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
    Some(Hud {
        score: progress.score(),
        level: progress.level(),
        to_next_level: progress.to_next_level(),
        look: me.look,
        stats: progress.stats,
        setbacks: progress.setbacks.clone(),
        nearby: view.nearby().map(|n| match n {
            Nearby::Talk { scenario, .. } => tf("Talk · {who}", &[("who", &t(scenario.who))]),
            Nearby::Use { verb, .. } => t(verb).to_owned(),
        }),
        place: me.at.place,
    })
}

/// `fps` frames a second, drawing `triangles` each, as the corner shows it.
fn perf_line(fps: usize, triangles: u64) -> String {
    let tris = match triangles {
        0..1_000 => triangles.to_string(),
        1_000..1_000_000 => format!("{:.1}k", triangles as f64 / 1e3),
        _ => format!("{:.2}M", triangles as f64 / 1e6),
    };
    format!("{fps} fps · {tris} triangles")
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
    let r = p.session.replica();
    let progress = r.progress().cloned();
    let trip = r.trip().map(|t| TripView {
        to: t.to,
        by: t.by,
        left: t.left(now),
        next: game::Way::next(progress.as_ref().map_or(0, Progress::score)),
    });
    let due = now - p.hud_at >= HUD_EVERY_MS;
    let h = due.then(|| hud(&r.view(now)));
    let perf = due.then(|| perf_line(p.frames.len(), p.triangles));
    if due {
        p.hud_at = now;
    }
    drop(guard);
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
    if let Some(perf) = perf {
        set(ui.perf, perf);
    }
}

/// Ticks and draws every animation frame for the life of the page, and
/// ticks every 50 ms besides, since a background tab gets few frames.
pub fn run(sh: Shared) {
    let timer = sh.clone();
    let _ = set_interval_with_handle(
        move || {
            timer.borrow_mut().pump(now_ms());
            sync(&timer);
        },
        Duration::from_millis(TICK_MS as u64),
    );
    fn frame(sh: Shared) {
        request_animation_frame(move || {
            sh.borrow_mut().frame(now_ms());
            sync(&sh);
            frame(sh);
        });
    }
    frame(sh);
}
