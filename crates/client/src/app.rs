//! The Leptos chrome around the engine's canvas: the home page, where you
//! pick a name, a look, and a room, and the room's HUD and warp menu.

use std::cell::RefCell;
use std::collections::BTreeMap;
use std::rc::Rc;
use std::time::Duration;

use client::draw::{CLOTH, HAIR, SKIN};
use client::i18n::{self, Locale, t, tf};
use client::input::Key;
use client::rooms;
use game::rooms::Listing;
use game::scenario::{Stat, Verdict};
use game::{Action, Build, Emote, Expression, Look, Phrase, Place, Progress, Style, Vec2};
use leptos::ev;
use leptos::html;
use leptos::prelude::*;
use leptos::task::spawn_local;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::JsFuture;
use web_sys::{Element, KeyboardEvent, MouseEvent, PointerEvent};

use crate::collab::{self, Session};
use crate::debug;
use crate::play::{self, Card, Play, Screen, Shared, Ui};
use crate::preview::Preview;
use crate::store;

type Sv = StoredValue<Shared, LocalStorage>;

fn css(c: [f32; 3]) -> String {
    format!(
        "rgb({}, {}, {})",
        (c[0] * 255.0) as u8,
        (c[1] * 255.0) as u8,
        (c[2] * 255.0) as u8
    )
}

fn typing_into(e: &KeyboardEvent) -> bool {
    e.target()
        .and_then(|t| t.dyn_into::<Element>().ok())
        .is_some_and(|el| matches!(el.tag_name().as_str(), "INPUT" | "TEXTAREA" | "SELECT"))
}

fn pointer_locked() -> bool {
    web_sys::window()
        .and_then(|w| w.document())
        .and_then(|d| d.pointer_lock_element())
        .is_some()
}

fn unlock() {
    if let Some(d) = web_sys::window().and_then(|w| w.document()) {
        d.exit_pointer_lock();
    }
}

fn open_warp(ui: Ui, open: bool) {
    // No leaving in the middle of a problem.
    if open && matches!(ui.card.get_untracked(), Some(Card::Ask { .. })) {
        return;
    }
    if open {
        unlock();
    }
    ui.warp.set(open);
}

/// Talks to whoever has a problem for you nearby, or uses the prop at hand.
fn interact(sv: Sv, ui: Ui) {
    if ui.busy() {
        return;
    }
    if let Some(card) = sv.with_value(|sh| sh.borrow().interact()) {
        unlock();
        ui.warp.set(false);
        ui.card.set(Some(card));
    }
}

fn answer(sv: Sv, ui: Ui, choice: usize) {
    let Some(Card::Ask { npc, scenario }) = ui.card.get_untracked() else {
        return;
    };
    if choice >= scenario.choices.len() {
        return;
    }
    sv.with_value(|sh| {
        sh.borrow().act(Action::Answer {
            npc,
            choice: choice as u8,
        })
    });
    ui.card.set(None);
}

fn open_journal(ui: Ui, open: bool) {
    if open {
        unlock();
    }
    ui.journal.set(open);
}

fn on_key(sv: Sv, ui: Ui, e: &KeyboardEvent, down: bool) {
    if typing_into(e) {
        return;
    }
    let code = e.code();
    if let Some(k) = Key::of_code(&code) {
        e.prevent_default();
        sv.with_value(|sh| sh.borrow_mut().controls.key(k, down));
        return;
    }
    if code == "Space" {
        e.prevent_default();
        if down && !e.repeat() {
            sv.with_value(|sh| sh.borrow_mut().controls.jump());
        }
        return;
    }
    if !down || e.repeat() {
        return;
    }
    let digit = code
        .strip_prefix("Digit")
        .and_then(|d| d.parse::<usize>().ok());
    match ui.card.get_untracked() {
        Some(Card::Ask { .. }) => {
            if let Some(n) = digit {
                answer(sv, ui, n.wrapping_sub(1));
            }
            return;
        }
        Some(Card::Told(_)) => {
            if matches!(
                code.as_str(),
                "Enter" | "Escape" | "Space" | "KeyF" | "KeyE"
            ) {
                ui.card.set(None);
            }
            return;
        }
        None => {}
    }
    match code.as_str() {
        "KeyG" | "Tab" => {
            e.prevent_default();
            open_warp(ui, !ui.warp.get_untracked());
        }
        "KeyF" | "KeyE" => interact(sv, ui),
        "KeyJ" => open_journal(ui, !ui.journal.get_untracked()),
        "KeyO" => toggle_auto(ui),
        "KeyT" => open_say(ui, !ui.say.get_untracked()),
        "KeyH" => express(sv, ui, Expression::Emote(Emote::HighFive)),
        "Escape" => {
            if !ui.warp.get_untracked()
                && !ui.journal.get_untracked()
                && !ui.say.get_untracked()
                && ui.trip.with_untracked(Option::is_some)
            {
                stay(sv);
            }
            ui.warp.set(false);
            ui.journal.set(false);
            ui.say.set(false);
        }
        _ => {
            let n = digit.map(|n| n.wrapping_sub(1));
            // 1 to 7 warp straight there while the menu is open; 1 to 9
            // say a phrase while the phrases are.
            if ui.warp.get_untracked()
                && let Some(place) = n.and_then(|n| Place::ALL.get(n))
            {
                warp(sv, ui, *place);
            } else if ui.say.get_untracked()
                && let Some(p) = n.and_then(|n| Phrase::ALL.get(n))
            {
                express(sv, ui, Expression::Say(*p));
            }
        }
    }
}

fn open_say(ui: Ui, open: bool) {
    if open {
        unlock();
        ui.warp.set(false);
    }
    ui.say.set(open);
}

fn express(sv: Sv, ui: Ui, what: Expression) {
    sv.with_value(|sh| sh.borrow().act(Action::Express(what)));
    ui.say.set(false);
}

fn warp(sv: Sv, ui: Ui, place: Place) {
    sv.with_value(|sh| sh.borrow().act(Action::Warp(place)));
    ui.warp.set(false);
}

fn toggle_auto(ui: Ui) {
    ui.auto.update(|on| *on = !*on);
}

fn stay(sv: Sv) {
    sv.with_value(|sh| sh.borrow().act(Action::Stay));
}

fn on_mouse(sv: Sv, e: &MouseEvent) {
    if !pointer_locked() && e.buttons() & 2 == 0 {
        return;
    }
    let (dx, dy) = (f64::from(e.movement_x()), f64::from(e.movement_y()));
    sv.with_value(|sh| {
        let mut p = sh.borrow_mut();
        if !p.controls.scripted() {
            p.controls.turn(dx, dy);
        }
    });
}

/// A finger on the screen: the left half is a stick that walks, the right
/// half turns the camera as it drags.
#[derive(Copy, Clone, Debug)]
enum Finger {
    Stick { from: (f64, f64) },
    Turn { last: (f64, f64) },
}

/// How far, in CSS pixels, a stick pushes to full pace.
const STICK_REACH: f64 = 60.0;

#[component]
pub fn App() -> impl IntoView {
    let hash = web_sys::window()
        .and_then(|w| w.location().hash().ok())
        .unwrap_or_default();
    let hash_change = window_event_listener(ev::hashchange, move |_| {
        if let Some(w) = web_sys::window() {
            let _ = w.location().reload();
        }
    });
    on_cleanup(move || hash_change.remove());
    match rooms::room_from_hash(&hash) {
        Some(room) if !store::name().is_empty() => view! { <RoomView room/> }.into_any(),
        Some(room) => view! { <Home pending=Some(room)/> }.into_any(),
        None => view! { <Home pending=None/> }.into_any(),
    }
}

const LIST_EVERY: Duration = Duration::from_secs(3);

async fn fetch_listing() -> Option<Listing> {
    let window = web_sys::window()?;
    let resp = JsFuture::from(window.fetch_with_str(&collab::rooms_url()))
        .await
        .ok()?
        .dyn_into::<web_sys::Response>()
        .ok()?;
    if !resp.ok() {
        return None;
    }
    let text = JsFuture::from(resp.text().ok()?).await.ok()?.as_string()?;
    serde_json::from_str(&text).ok()
}

fn go_to(room: &str) {
    if let Some(w) = web_sys::window() {
        let _ = w.location().set_hash(room);
        let _ = w.location().reload();
    }
}

/// A row of colour swatches setting one field of the look.
#[component]
fn Swatches(
    label: &'static str,
    colors: &'static [[f32; 3]],
    look: RwSignal<Look>,
    field: fn(&mut Look) -> &mut u8,
) -> impl IntoView {
    view! {
        <div class="row">
            <span class="label">{label}</span>
            {colors.iter().enumerate().map(|(i, c)| {
                let i = i as u8;
                view! {
                    <button
                        class="swatch"
                        class:on=move || *field(&mut look.get()) == i
                        style=format!("background: {}", css(*c))
                        on:click=move |_| look.update(|l| *field(l) = i)
                    ></button>
                }
            }).collect_view()}
        </div>
    }
}

/// A row of named choices for one part of a look.
#[component]
fn Choices<T: Copy + PartialEq + Send + Sync + 'static>(
    label: &'static str,
    look: RwSignal<Look>,
    options: Signal<Vec<(T, &'static str)>>,
    get: fn(&Look) -> T,
    set: fn(&mut Look, T),
) -> impl IntoView {
    view! {
        <div class="row">
            <span class="label">{label}</span>
            {move || options.get().into_iter().map(|(v, name)| view! {
                <button class:on=move || get(&look.get()) == v on:click=move |_| look.update(|l| set(l, v))>
                    {name}
                </button>
            }).collect_view()}
        </div>
    }
}

/// Each hairstyle's name, in `Paint::hairdo` order (see `bake_figures`).
fn hairdos(female: bool) -> Vec<(u8, &'static str)> {
    let names = if female {
        [t("Long"), t("Buns"), t("Buzz cut")]
    } else {
        [t("Side part"), t("Buzz cut"), t("Long")]
    };
    names
        .into_iter()
        .enumerate()
        .map(|(i, n)| (i as u8, n))
        .collect()
}

/// Pick a name and a look, then a room.
#[component]
fn Home(pending: Option<String>) -> impl IntoView {
    let name = RwSignal::new(store::name());
    let look = RwSignal::new(store::look());
    let listing = RwSignal::new(None::<Listing>);
    let unreachable = RwSignal::new(false);
    let draft = RwSignal::new(String::new());
    let refused = RwSignal::new(collab::take_notice());
    let refresh = move || {
        spawn_local(async move {
            let got = fetch_listing().await;
            unreachable.set(got.is_none());
            if got.is_some() {
                listing.set(got);
            }
        });
    };
    refresh();
    if let Ok(poll) = set_interval_with_handle(refresh, LIST_EVERY) {
        on_cleanup(move || poll.clear());
    }
    let ready = move || !name.get().trim().is_empty();
    let enter = move |room: String| {
        let n = name.get_untracked().trim().to_owned();
        if n.is_empty() {
            refused.set(Some(t("Pick a name first.").into()));
            return;
        }
        store::set_name(&n);
        store::set_look(&look.get_untracked());
        go_to(&room);
    };
    let create = move || {
        let typed = rooms::clean_room(&draft.get_untracked());
        let room = if typed.is_empty() {
            rooms::random_room((js_sys::Math::random() * 10_000.0) as u32)
        } else {
            typed
        };
        match listing
            .get_untracked()
            .and_then(|l| rooms::create_blocked(&l, &room))
        {
            Some(why) => refused.set(Some(why)),
            None => enter(room),
        }
    };

    view! {
        <main class="app home">
            <section class="lobby" data-testid="home">
                <div class="row languages" data-testid="languages">
                    {Locale::ALL.into_iter().map(|l| view! {
                        <button class="small" class:on=i18n::current() == l
                            on:click=move |_| {
                                store::set_name(name.get_untracked().trim());
                                store::set_look(&look.get_untracked());
                                store::set_locale(l);
                                if let Some(w) = web_sys::window() {
                                    w.location().reload().ok();
                                }
                            }
                        >{l.label()}</button>
                    }).collect_view()}
                </div>
                <h1>"LifeSim"</h1>
                <p class="note">{t("Go to school, the gym, the library, the mall, the park, or a party. What you do there, and the choices you make, shape who you become.")}</p>
                <label class="row">
                    <span class="label">{t("Your name")}</span>
                    <input
                        data-testid="name"
                        maxlength="24"
                        prop:value=move || name.get()
                        on:input=move |e| name.set(event_target_value(&e))
                    />
                </label>
                <div class="row">
                    <span class="label">{t("You are")}</span>
                    <button class:on=move || !look.get().female on:click=move |_| look.update(|l| l.female = false)>{t("A boy")}</button>
                    <button class:on=move || look.get().female on:click=move |_| look.update(|l| l.female = true)>{t("A girl")}</button>
                </div>
                <div class="maker">
                    <Preview look/>
                    <div class="picks">
                        <Swatches label=t("Skin") colors=&SKIN look field=|l| &mut l.skin/>
                        <Swatches label=t("Hair") colors=&HAIR look field=|l| &mut l.hair/>
                        <Choices label=t("Hairstyle") look
                            options=Signal::derive(move || hairdos(look.get().female))
                            get=|l| l.hairdo set=|l, v| l.hairdo = v/>
                        <Choices label=t("Build") look
                            options=Signal::derive(|| Build::ALL.into_iter().zip([t("Slim"), t("Average"), t("Athletic"), t("Heavy")]).collect())
                            get=|l| l.build set=|l, v| l.build = v/>
                        <Choices label=t("Clothes") look
                            options=Signal::derive(|| Style::ALL.into_iter().zip([t("Casual"), t("Sporty"), t("Hoodie"), t("Preppy")]).collect())
                            get=|l| l.style set=|l, v| l.style = v/>
                        <Swatches label=t("Top") colors=&CLOTH look field=|l| &mut l.top/>
                        <Swatches label=t("Bottoms") colors=&CLOTH look field=|l| &mut l.bottom/>
                    </div>
                </div>
                {pending.map(|room| {
                    let r = room.clone();
                    view! {
                        <button class="start" data-testid="enter" disabled=move || !ready()
                            on:click=move |_| enter(r.clone())>
                            {tf("Enter #{room}", &[("room", &room)])}
                        </button>
                    }
                })}
                <h2>{t("New room")}</h2>
                <form class="row" on:submit=move |e: ev::SubmitEvent| { e.prevent_default(); create(); }>
                    <input
                        data-testid="new-room"
                        maxlength="64"
                        placeholder=t("room name (optional)")
                        prop:value=move || draft.get()
                        on:input=move |e| draft.set(event_target_value(&e))
                    />
                    <button type="submit" data-testid="create" disabled=move || !ready()>{t("Create")}</button>
                </form>
                <p class="refused" data-testid="home-refused">{move || refused.get()}</p>
                <h2 data-testid="room-count">
                    {move || listing.get().map_or_else(|| t("Rooms").into(), |l| rooms::count_line(&l))}
                </h2>
                <ul class="rooms" data-testid="rooms">
                    {move || {
                        let rooms = listing.get().map(|l| l.rooms).unwrap_or_default();
                        if rooms.is_empty() {
                            let text = if unreachable.get() { t("Can't reach the server.") } else { t("No rooms yet. Create one.") };
                            return view! { <li class="note">{text}</li> }.into_any();
                        }
                        rooms.into_iter().map(|r| {
                            let line = rooms::room_line(&r);
                            let n = r.name.clone();
                            view! {
                                <li>
                                    <span class="room-name">{format!("#{}", r.name)}</span>
                                    <span class="note">{line}</span>
                                    <button class="join" data-testid="join" disabled=move || !ready()
                                        on:click=move |_| enter(n.clone())>{t("Join")}</button>
                                </li>
                            }
                        }).collect_view().into_any()
                    }}
                </ul>
            </section>
        </main>
    }
}

/// One room: the canvas, the socket, and the HUD.
#[component]
fn RoomView(room: String) -> impl IntoView {
    let ui = Ui::new();
    let session = Session::new(
        room.clone(),
        store::name(),
        store::look(),
        store::player(),
        store::progress(),
    );
    let sh: Shared = Rc::new(RefCell::new(Play::new(ui, session)));
    let sv: Sv = StoredValue::new_local(sh);
    let canvas = NodeRef::<html::Canvas>::new();
    let started = StoredValue::new(false);
    let fingers: StoredValue<BTreeMap<i32, Finger>, LocalStorage> =
        StoredValue::new_local(BTreeMap::new());

    Effect::new(move |_| {
        let Some(el) = canvas.get() else { return };
        if started.get_value() {
            return;
        }
        started.set_value(true);
        let sh = sv.get_value();
        sh.borrow_mut().canvas = Some(el.clone());
        let gpu_sh = sh.clone();
        spawn_local(async move {
            gpu_sh.borrow_mut().gpu_status = "loading models".into();
            play::sync(&gpu_sh);
            let status = match crate::assets::ready().await {
                Err(e) => format!("models unavailable: {e}"),
                Ok(installed) => match lightrender::Gpu::from_canvas(el, installed).await {
                    Ok(gpu) => {
                        gpu_sh.borrow_mut().gpu = Some(gpu);
                        "ready".to_string()
                    }
                    Err(e) => format!("unavailable: {e}"),
                },
            };
            gpu_sh.borrow_mut().gpu_status = status;
            play::sync(&gpu_sh);
        });
        play::connect(&sh);
        debug::install(&sh);
        play::animate(sh);
    });

    let keys = window_event_listener(ev::keydown, move |e| on_key(sv, ui, &e, true));
    let keys_up = window_event_listener(ev::keyup, move |e| on_key(sv, ui, &e, false));
    let blur = window_event_listener(ev::blur, move |_| {
        sv.with_value(|sh| sh.borrow_mut().controls.release_keys());
    });
    on_cleanup(move || {
        keys.remove();
        keys_up.remove();
        blur.remove();
    });

    let lock = move |_: MouseEvent| {
        if ui.screen.get_untracked() == Screen::Game
            && !ui.warp.get_untracked()
            && !ui.busy()
            && let Some(c) = canvas.get_untracked()
        {
            c.request_pointer_lock();
        }
    };
    let touch_down = move |e: PointerEvent| {
        if e.pointer_type() != "touch" {
            return;
        }
        let at = (f64::from(e.client_x()), f64::from(e.client_y()));
        let width = web_sys::window()
            .and_then(|w| w.inner_width().ok())
            .and_then(|v| v.as_f64())
            .unwrap_or(1000.0);
        let finger = if at.0 < width / 2.0 {
            Finger::Stick { from: at }
        } else {
            Finger::Turn { last: at }
        };
        fingers.update_value(|f| {
            f.insert(e.pointer_id(), finger);
        });
    };
    let touch_move = move |e: PointerEvent| {
        let at = (f64::from(e.client_x()), f64::from(e.client_y()));
        let Some(finger) = fingers.with_value(|f| f.get(&e.pointer_id()).copied()) else {
            return;
        };
        sv.with_value(|sh| {
            let mut p = sh.borrow_mut();
            match finger {
                Finger::Stick { from } => {
                    let dx = ((at.0 - from.0) / STICK_REACH).clamp(-1.0, 1.0) as f32;
                    let dy = ((at.1 - from.1) / STICK_REACH).clamp(-1.0, 1.0) as f32;
                    p.controls.stick(Some(Vec2::new(-dy, dx)));
                }
                Finger::Turn { last } => {
                    p.controls.turn(at.0 - last.0, at.1 - last.1);
                    fingers.update_value(|f| {
                        f.insert(e.pointer_id(), Finger::Turn { last: at });
                    });
                }
            }
        });
    };
    let touch_up = move |e: PointerEvent| {
        if let Some(Finger::Stick { .. }) = fingers.with_value(|f| f.get(&e.pointer_id()).copied())
        {
            sv.with_value(|sh| sh.borrow_mut().controls.stick(None));
        }
        fingers.update_value(|f| {
            f.remove(&e.pointer_id());
        });
    };

    let room_label = room.clone();
    view! {
        <main class="app">
            <canvas
                node_ref=canvas
                class="stage"
                data-testid="stage"
                on:click=lock
                on:mousemove=move |e: MouseEvent| on_mouse(sv, &e)
                on:contextmenu=move |e: MouseEvent| e.prevent_default()
                on:pointerdown=touch_down
                on:pointermove=touch_move
                on:pointerup=touch_up
                on:pointercancel=touch_up
            ></canvas>
            {move || match ui.screen.get() {
                Screen::Connecting => view! {
                    <section class="center" data-testid="connecting">
                        {tf("Connecting to #{room}…", &[("room", &room_label)])}
                    </section>
                }.into_any(),
                Screen::Game => view! { <Hud sv ui/> }.into_any(),
            }}
            <ul class="toasts" data-testid="toasts">
                {move || ui.toasts.get().into_iter().map(|t| view! { <li>{t.text}</li> }).collect_view()}
            </ul>
            <footer class="status" data-testid="gpu-status">
                {move || format!("#{room} · GPU {}", ui.gpu.get())}
            </footer>
        </main>
    }
}

/// Where you are, who else is in the room, and the way to go elsewhere.
#[component]
fn Hud(sv: Sv, ui: Ui) -> impl IntoView {
    let place = move || ui.hud.get().map(|h| h.place);
    let hud = move || ui.hud.get();
    // Auto mode opens cards too: free the pointer to click an answer.
    Effect::new(move |_| {
        if ui.card.with(Option::is_some) {
            unlock();
        }
    });
    view! {
        <header class="topbar">
            <span class="place" data-testid="place">{move || place().map(|p| t(p.name()))}</span>
            <span class="score" data-testid="score" title=t("Your score")>
                {move || hud().map(|h| format!("★ {}", h.score))}
            </span>
            <button class="small" data-testid="say-open" on:click=move |_| open_say(ui, !ui.say.get_untracked())>{t("💬 Say (T)")}</button>
            <button class="small" data-testid="journal-open" on:click=move |_| open_journal(ui, true)>{t("Journal (J)")}</button>
            <button class="small auto" class:on=move || ui.auto.get() data-testid="auto" aria-pressed=move || ui.auto.get().to_string()
                title=t("Auto takes you from problem to problem. You still answer each one.")
                on:click=move |_| toggle_auto(ui)>
                {move || if ui.auto.get() { t("Auto: on (O)") } else { t("Auto: off (O)") }}
            </button>
            <button class="go" data-testid="go" on:click=move |_| open_warp(ui, !ui.warp.get_untracked())>
                {t("Go to… (G)")}
            </button>
            <button class="small" on:click=move |_| sv.with_value(play::leave_room)>{t("Leave")}</button>
        </header>
        <ul class="stats" data-testid="stats">
            {move || hud().map(|h| Stat::ALL.into_iter().map(|s| {
                let v = h.stats.get(s);
                let held = h.setbacks.iter().find(|b| b.stat == s).map(|b| b.times);
                view! {
                    <li class:held=held.is_some() title=held.map(|n| tf("Setback: gains halved the next {n} times", &[("n", &n)]))>
                        <b>{t(s.name())}</b>
                        <span class="bar"><i style=format!("width: {v}%")></i></span>
                        <span>{v}</span>
                        {held.map(|t| view! { <em>{format!("⬇{t}")}</em> })}
                    </li>
                }
            }).collect_view())}
        </ul>
        {move || hud().and_then(|h| h.nearby).filter(|_| ui.card.get().is_none() && !ui.journal.get() && ui.trip.get().is_none()).map(|label| view! {
            <button class="nearby" data-testid="nearby" on:click=move |_| interact(sv, ui)>
                <kbd>"F"</kbd>
                {label}
            </button>
        })}
        <CardView sv ui/>
        <Show when=move || ui.journal.get()>
            <Journal ui/>
        </Show>
        <div class="bubbles" data-testid="bubbles">
            {move || ui.bubbles.get().into_iter().map(|b| view! {
                <p
                    class="bubble"
                    class:mine=b.mine
                    style=format!("left: {:.2}%; top: {:.2}%", b.x * 100.0, b.y * 100.0)
                >{b.text}</p>
            }).collect_view()}
        </div>
        <Show when=move || ui.say.get()>
            <section class="say" data-testid="say">
                <div class="phrases">
                    {Phrase::ALL.into_iter().enumerate().map(|(i, p)| view! {
                        <button on:click=move |_| express(sv, ui, Expression::Say(p))>
                            <b>{i + 1}</b>
                            {t(p.text())}
                        </button>
                    }).collect_view()}
                </div>
                <div class="emotes">
                    {Emote::ALL.into_iter().map(|e| view! {
                        <button
                            data-testid=format!("emote-{e:?}").to_lowercase()
                            on:click=move |_| express(sv, ui, Expression::Emote(e))
                        >
                            <span class="icon">{e.icon()}</span>
                            {t(e.name())}
                            {(e == Emote::HighFive).then_some(" (H)")}
                        </button>
                    }).collect_view()}
                </div>
            </section>
        </Show>
        <ul class="players" data-testid="players">
            {move || ui.hud.get().map(|h| h.players).unwrap_or_default().into_iter().map(|p| {
                let id = p.id;
                let meter = (u32::from(p.points) * 100 / u32::from(game::progress::FRIENDS_AT)).min(100);
                view! {
                    <li class:here=p.here class:away=!p.online class:friend=p.friends>
                        <span class="who">
                            {p.friends.then_some("💛 ")}
                            {format!("{} · {}", p.name, if p.place == Place::Bedroom { t("at home") } else { t(p.place.name()) })}
                        </span>
                        {(!p.friends && p.points > 0).then(|| view! {
                            <span class="meter" title=t("Friendship")><i style=format!("width: {meter}%")></i></span>
                        })}
                        {p.joinable.then(|| view! {
                            <button class="small join" on:click=move |_| {
                                sv.with_value(|sh| sh.borrow().act(Action::Join(id)));
                            }>{t("Join")}</button>
                        })}
                    </li>
                }
            }).collect_view()}
        </ul>
        {move || ui.trip.get().map(|trip| view! {
            <section class="trip" data-testid="trip">
                <div>
                    <p>{tf(trip.by.going(), &[("place", &t(trip.to.name()))])}" "<span class="left">{tf("{n} s", &[("n", &trip.left)])}</span></p>
                    {trip.next.map(|w| view! {
                        <p class="faster" data-testid="faster">
                            {tf("Trips get faster as your score grows. At ★ {n}: {way}, {s} s.", &[("n", &w.needs()), ("way", &t(w.name())), ("s", &w.seconds())])}
                        </p>
                    })}
                </div>
                <button class="small" data-testid="stay" on:click=move |_| stay(sv)>{t("Stay here (Esc)")}</button>
            </section>
        })}
        <Show when=move || ui.warp.get()>
            <section class="warp" data-testid="warp">
                <h2>{t("Where to?")}</h2>
                <div class="places">
                    {Place::ALL.into_iter().enumerate().map(|(i, p)| view! {
                        <button
                            data-testid=format!("warp-{}", format!("{p:?}").to_lowercase())
                            class:on=move || place() == Some(p)
                            on:click=move |_| warp(sv, ui, p)
                        >
                            <b>{format!("{}", i + 1)}</b>
                            {t(p.name())}
                        </button>
                    }).collect_view()}
                </div>
                <button class="small" on:click=move |_| ui.warp.set(false)>{t("Close")}</button>
            </section>
        </Show>
        <p class="hint">{t("WASD walk · mouse turns (click to look) · F talk or use · T say · H high five · J journal · G go somewhere")}</p>
    }
}

fn verdict_title(v: Verdict, important: bool) -> &'static str {
    match (v, important) {
        (Verdict::Good, _) => t("Good call!"),
        (Verdict::Okay, _) => t("Okay, but not the best"),
        (Verdict::Wrong, false) => t("Not a good choice"),
        (Verdict::Wrong, true) => t("Big mistake"),
    }
}

fn verdict_class(v: Verdict) -> &'static str {
    match v {
        Verdict::Good => "good",
        Verdict::Okay => "okay",
        Verdict::Wrong => "wrong",
    }
}

fn signed(n: i32) -> String {
    if n > 0 {
        format!("+{n}")
    } else {
        n.to_string()
    }
}

/// A townsperson's problem and your choices, or what your answer did.
#[component]
fn CardView(sv: Sv, ui: Ui) -> impl IntoView {
    move || {
        match ui.card.get()? {
        Card::Ask { scenario, .. } => Some(view! {
            <section class="card ask" data-testid="card-ask">
                <p class="who">{t(scenario.who)}</p>
                {scenario.important.then(|| view! { <p class="flag">{t("Important")}</p> })}
                <p class="prompt">{t(scenario.prompt)}</p>
                <div class="choices">
                    {scenario.choices.iter().enumerate().map(|(i, c)| view! {
                        <button data-testid=format!("choice-{i}") on:click=move |_| answer(sv, ui, i)>
                            <b>{i + 1}</b>
                            {t(c.text)}
                        </button>
                    }).collect_view()}
                </div>
            </section>
        }.into_any()),
        Card::Told(o) => {
            let scenario = game::scenario::by_id(&o.scenario)?;
            let choice = scenario.choices.get(usize::from(o.choice))?;
            let stat_points: i32 = o.stats.iter().map(|(_, d)| d).sum();
            let total = o.points + stat_points * game::progress::POINTS_PER_STAT;
            Some(view! {
                <section class=format!("card told {}", verdict_class(choice.verdict)) data-testid="card-told">
                    <h2>{verdict_title(choice.verdict, scenario.important)}</h2>
                    <p class="delta" data-testid="delta">{tf("{n} points", &[("n", &signed(total))])}</p>
                    <p class="you">{tf("You: {choice}", &[("choice", &t(choice.text))])}</p>
                    <p class="why">{t(choice.explain)}</p>
                    <ul class="changes">
                        {o.stats.iter().filter(|(_, d)| *d != 0).map(|(s, d)| view! {
                            <li>{format!("{} {}", t(s.name()), signed(*d))}</li>
                        }).collect_view()}
                        {choice.setback.map(|b| view! {
                            <li class="setback">
                                {tf("Setback: {stat} gains halved the next {n} times you train it", &[("stat", &t(b.stat.name())), ("n", &b.times)])}
                            </li>
                        })}
                    </ul>
                    <button class="go" data-testid="card-close" on:click=move |_| ui.card.set(None)>{t("Got it")}</button>
                </section>
            }.into_any())
        }
    }
    }
}

/// Every problem you answered, newest first, and what it taught.
#[component]
fn Journal(ui: Ui) -> impl IntoView {
    let entries = move || {
        ui.progress
            .get()
            .map(|p: Progress| p.journal)
            .unwrap_or_default()
    };
    view! {
        <section class="journal" data-testid="journal">
            <h2>{t("Journal")}</h2>
            {move || entries().is_empty().then(|| view! {
                <p class="empty">{t("Nothing yet. Look for people with a yellow ! over their head.")}</p>
            })}
            <ol>
                {move || entries().into_iter().rev().filter_map(|e| {
                    let scenario = e.scenario()?;
                    let choice = e.choice()?;
                    let points = choice.verdict.points(scenario.important);
                    Some(view! {
                        <li class=verdict_class(choice.verdict)>
                            <p class="head">
                                <b>{verdict_title(choice.verdict, scenario.important)}</b>
                                <span>{signed(points)}</span>
                            </p>
                            <p class="prompt">{t(scenario.prompt)}</p>
                            <p class="you">{tf("You: {choice}", &[("choice", &t(choice.text))])}</p>
                            <p class="why">{t(choice.explain)}</p>
                        </li>
                    })
                }).collect_view()}
            </ol>
            <button class="small" on:click=move |_| ui.journal.set(false)>{t("Close (J)")}</button>
        </section>
    }
}
