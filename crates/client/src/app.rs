//! The Leptos chrome around the engine's canvas: the start screen, where
//! you say your name, and the game's HUD, panels, and touch controls.

use std::cell::RefCell;
use std::collections::BTreeMap;
use std::rc::Rc;

use client::draw::{CLOTH, HAIR, SKIN, Shot};
use client::i18n::{self, Locale, t, tf};
use client::input::Key;
use client::sound::Cue;
use game::scenario::{Stat, Verdict};
use game::{Action, Build, Emote, Expression, Look, Phrase, Place, Progress, Style, Vec2};
use leptos::ev;
use leptos::html;
use leptos::prelude::*;
use leptos::task::spawn_local;
use wasm_bindgen::JsCast;
use web_sys::{Element, KeyboardEvent, MouseEvent, PointerEvent};

use crate::collab::Session;
use crate::debug;
use crate::play::{self, Card, Play, Shared, Ui};
use crate::preview::Preview;
use crate::store;
use crate::usage;

type Sv = StoredValue<Shared, LocalStorage>;

/// What fills the page.
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
enum Screen {
    /// Say your name, filled in with the last one played.
    Name,
    /// Someone new: boy or girl, skin, and build, set once for good.
    Make,
    Game,
}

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

fn tap(sv: Sv) {
    sv.with_value(|sh| sh.borrow().audio.play(Cue::Tap));
}

fn open_warp(ui: Ui, open: bool) {
    // No leaving in the middle of a problem.
    if open && matches!(ui.card.get_untracked(), Some(Card::Ask { .. })) {
        return;
    }
    ui.warp.set(open);
}

/// Talks to whoever has a problem for you nearby, or uses the prop at hand.
fn interact(sv: Sv, ui: Ui) {
    if ui.busy() {
        return;
    }
    if let Some(card) = sv.with_value(|sh| sh.borrow().interact()) {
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

/// Next: off to the next townsperson with a problem.
fn press_next(sv: Sv, ui: Ui) {
    if ui.card.with_untracked(Option::is_some) {
        return;
    }
    tap(sv);
    ui.warp.set(false);
    ui.next.set(true);
}

/// Closes what your answer did and heads straight to the next problem.
fn told_next(sv: Sv, ui: Ui) {
    ui.card.set(None);
    press_next(sv, ui);
}

fn open_dress(ui: Ui) {
    ui.warp.set(false);
    ui.say.set(false);
    ui.dress.set(true);
}

/// Audio may only start from a gesture, so every key and press wakes it.
fn wake(sv: Sv) {
    sv.with_value(|sh| sh.borrow_mut().audio.wake());
}

fn on_key(sv: Sv, ui: Ui, e: &KeyboardEvent, down: bool) {
    if typing_into(e) {
        return;
    }
    if down {
        wake(sv);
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
    if ui.dress.get_untracked() {
        if code == "Escape" {
            ui.dress.set(false);
        }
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
            match code.as_str() {
                "Enter" | "Space" | "KeyN" => {
                    e.prevent_default();
                    told_next(sv, ui);
                }
                "Escape" | "KeyF" | "KeyE" => ui.card.set(None),
                _ => {}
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
        "KeyN" | "Enter" => {
            e.prevent_default();
            press_next(sv, ui);
        }
        "KeyJ" => ui.journal.set(!ui.journal.get_untracked()),
        "KeyT" => open_say(ui, !ui.say.get_untracked()),
        "KeyH" => express(sv, ui, Expression::Emote(Emote::HighFive)),
        "Slash" => ui.help.set(!ui.help.get_untracked()),
        "Escape" => {
            if ui.help.get_untracked() {
                ui.help.set(false);
                return;
            }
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

fn stay(sv: Sv) {
    sv.with_value(|sh| sh.borrow().act(Action::Stay));
}

/// A mouse dragged with any button held turns the camera.
fn on_mouse(sv: Sv, e: &MouseEvent) {
    if e.buttons() == 0 {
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

/// A press that moves further than this many CSS pixels is a drag to look,
/// not a click.
const CLICK_SLOP: i32 = 8;

#[component]
pub fn App() -> impl IntoView {
    store::adopt_old_save();
    let screen = RwSignal::new(Screen::Name);
    // Only going in to play swaps the page: the start screens share one.
    let playing = Memo::new(move |_| screen.get() == Screen::Game);
    move || {
        if playing.get() {
            view! { <Game/> }.into_any()
        } else {
            view! { <Start screen/> }.into_any()
        }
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

/// Asks your name, then has someone new make themselves, then plays.
#[component]
fn Start(screen: RwSignal<Screen>) -> impl IntoView {
    let name = RwSignal::new(store::name());
    let look = RwSignal::new(Look::default());
    let ready = move || !name.get().trim().is_empty();
    let next = move || {
        let n = name.get_untracked().trim().to_owned();
        if n.is_empty() {
            return;
        }
        if store::known(&n) {
            store::sign_in(&n);
            usage::track("game_started");
            screen.set(Screen::Game);
        } else {
            screen.set(Screen::Make);
        }
    };
    view! {
        <main class="app home">
            <section class="lobby" data-testid="home">
                <div class="row languages" data-testid="languages">
                    {Locale::ALL.into_iter().map(|l| view! {
                        <button class="small" class:on=i18n::current() == l
                            on:click=move |_| {
                                store::remember(&name.get_untracked());
                                store::set_locale(l);
                                if let Some(w) = web_sys::window() {
                                    w.location().reload().ok();
                                }
                            }
                        >{l.label()}</button>
                    }).collect_view()}
                </div>
                <h1>"LifeSim"</h1>
                {move || match screen.get() {
                    Screen::Make => view! {
                        <h2 class="greet" data-testid="greet">{tf("Hi, {name}!", &[("name", &name.get_untracked().trim().to_owned())])}</h2>
                        <p class="note">{t("Make yourself. You can change your hair and clothes later in your bedroom, but not these.")}</p>
                        <Maker look parts=Parts::Body/>
                        <div class="row steps">
                            <button data-testid="back" on:click=move |_| screen.set(Screen::Name)>{t("Back")}</button>
                            <button class="start" data-testid="next" on:click=move |_| {
                                store::create(&name.get_untracked(), look.get_untracked());
                                usage::track("game_started");
                                screen.set(Screen::Game);
                            }>{t("Next")}</button>
                        </div>
                    }.into_any(),
                    _ => view! {
                        <p class="note">{t("Go to school, the gym, the library, the mall, the park, or a party. What you do there, and the choices you make, shape who you become.")}</p>
                        <form on:submit=move |e: ev::SubmitEvent| { e.prevent_default(); next(); }>
                            <label class="row">
                                <span class="label">{t("Your name")}</span>
                                <input
                                    data-testid="name"
                                    maxlength="24"
                                    autofocus
                                    prop:value=move || name.get()
                                    on:input=move |e| name.set(event_target_value(&e))
                                />
                            </label>
                            {
                                let others = store::names();
                                (others.len() > 1).then(|| view! {
                                    <div class="row" data-testid="names">
                                        {others.into_iter().map(|n| {
                                            let (pick, set) = (n.clone(), n.clone());
                                            view! {
                                                <button type="button" class="small"
                                                    class:on=move || name.get().trim().eq_ignore_ascii_case(&pick)
                                                    on:click=move |_| name.set(set.clone())
                                                >{n}</button>
                                            }
                                        }).collect_view()}
                                    </div>
                                })
                            }
                            <button type="submit" class="start" data-testid="play" disabled=move || !ready()>{t("Next")}</button>
                        </form>
                    }.into_any(),
                }}
            </section>
        </main>
    }
}

/// Which parts of a look a maker offers.
#[derive(Copy, Clone, PartialEq, Eq)]
enum Parts {
    /// Boy or girl, skin, and build: chosen once, when you start.
    Body,
    /// Hair and clothes: changed in your bedroom whenever you like.
    Wardrobe,
}

/// Picks for some parts of a look, beside a live preview of it.
#[component]
fn Maker(look: RwSignal<Look>, parts: Parts) -> impl IntoView {
    let picks = match parts {
        Parts::Body => view! {
            <div class="row">
                <span class="label">{t("You are")}</span>
                <button data-testid="boy" class:on=move || !look.get().female on:click=move |_| look.update(|l| l.female = false)>{t("A boy")}</button>
                <button data-testid="girl" class:on=move || look.get().female on:click=move |_| look.update(|l| l.female = true)>{t("A girl")}</button>
            </div>
            <Swatches label=t("Skin") colors=&SKIN look field=|l| &mut l.skin/>
            <Choices label=t("Build") look
                options=Signal::derive(|| Build::ALL.into_iter().zip([t("Slim"), t("Average"), t("Athletic"), t("Heavy")]).collect())
                get=|l| l.build set=|l, v| l.build = v/>
        }.into_any(),
        Parts::Wardrobe => view! {
            <Swatches label=t("Hair") colors=&HAIR look field=|l| &mut l.hair/>
            <Choices label=t("Hairstyle") look
                options=Signal::derive(move || hairdos(look.get().female))
                get=|l| l.hairdo set=|l, v| l.hairdo = v/>
            <Choices label=t("Clothes") look
                options=Signal::derive(|| Style::ALL.into_iter().zip([t("Casual"), t("Sporty"), t("Hoodie"), t("Preppy")]).collect())
                get=|l| l.style set=|l, v| l.style = v/>
            <Swatches label=t("Top") colors=&CLOTH look field=|l| &mut l.top/>
            <Swatches label=t("Bottoms") colors=&CLOTH look field=|l| &mut l.bottom/>
        }.into_any(),
    };
    view! {
        <div class="maker">
            <Preview look shot=Shot::Full/>
            <div class="picks">{picks}</div>
        </div>
    }
}

/// The avatar maker over your bedroom. Saving wears the look at once.
#[component]
fn Dresser(sv: Sv, ui: Ui) -> impl IntoView {
    let look = RwSignal::new(sv.with_value(|sh| sh.borrow().session.look));
    view! {
        <section class="dresser" data-testid="dresser">
            <h2>{t("Dress up")}</h2>
            <Maker look parts=Parts::Wardrobe/>
            <div class="row end">
                <button class="small" on:click=move |_| ui.dress.set(false)>{t("Cancel")}</button>
                <button class="go" data-testid="dress-save" on:click=move |_| {
                    sv.with_value(|sh| sh.borrow_mut().dress(look.get_untracked()));
                    ui.dress.set(false);
                }>{t("Save")}</button>
            </div>
        </section>
    }
}

/// The stick bottom left on a touch screen: its knob follows your thumb,
/// held to the ring, and walks you as far as it is pushed.
#[component]
fn Joystick(sv: Sv) -> impl IntoView {
    let ring = NodeRef::<html::Div>::new();
    let knob = RwSignal::new((0.0_f64, 0.0_f64));
    let held = StoredValue::new(None::<i32>);
    let push = move |e: &PointerEvent| {
        let Some(el) = ring.get_untracked() else {
            return;
        };
        let r = el.get_bounding_client_rect();
        let reach = r.width() / 2.0;
        let dx = f64::from(e.client_x()) - (r.left() + reach);
        let dy = f64::from(e.client_y()) - (r.top() + reach);
        let k = (reach / dx.hypot(dy).max(1.0)).min(1.0);
        let (dx, dy) = (dx * k, dy * k);
        knob.set((dx, dy));
        let mv = Vec2::new((-dy / reach) as f32, (dx / reach) as f32);
        sv.with_value(|sh| sh.borrow_mut().controls.stick(Some(mv)));
    };
    let down = move |e: PointerEvent| {
        e.prevent_default();
        if let Some(el) = ring.get_untracked() {
            el.set_pointer_capture(e.pointer_id()).ok();
        }
        held.set_value(Some(e.pointer_id()));
        push(&e);
    };
    let moved = move |e: PointerEvent| {
        if held.get_value() == Some(e.pointer_id()) {
            push(&e);
        }
    };
    let up = move |e: PointerEvent| {
        if held.get_value() == Some(e.pointer_id()) {
            held.set_value(None);
            knob.set((0.0, 0.0));
            sv.with_value(|sh| sh.borrow_mut().controls.stick(None));
        }
    };
    view! {
        <div class="joystick" data-testid="joystick" node_ref=ring
            on:pointerdown=down on:pointermove=moved on:pointerup=up on:pointercancel=up>
            <div class="knob" style=move || {
                let (x, y) = knob.get();
                format!("transform: translate({x:.0}px, {y:.0}px)")
            }></div>
        </div>
    }
}

/// The game: the canvas, the room in this tab, and the HUD.
#[component]
fn Game() -> impl IntoView {
    let ui = Ui::new();
    let seed = (js_sys::Math::random() * f64::from(u32::MAX)) as u64;
    let session = Session::new(
        seed,
        &store::name(),
        store::look(),
        store::player(),
        store::progress(),
    );
    let sh: Shared = Rc::new(RefCell::new(Play::new(ui, session)));
    let sv: Sv = StoredValue::new_local(sh);
    // The Play press that brought you here is the gesture audio needs.
    wake(sv);
    let canvas = NodeRef::<html::Canvas>::new();
    let started = StoredValue::new(false);
    // Each finger turning the camera, and where it was last.
    let fingers: StoredValue<BTreeMap<i32, (f64, f64)>, LocalStorage> =
        StoredValue::new_local(BTreeMap::new());
    let pressed = StoredValue::new((0, 0));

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
            let status = match art::ready().await {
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
        debug::install(&sh);
        play::run(sh);
    });

    let keys = window_event_listener(ev::keydown, move |e| on_key(sv, ui, &e, true));
    let keys_up = window_event_listener(ev::keyup, move |e| on_key(sv, ui, &e, false));
    let press = window_event_listener(ev::pointerdown, move |_| wake(sv));
    let blur = window_event_listener(ev::blur, move |_| {
        sv.with_value(|sh| sh.borrow_mut().controls.release_keys());
    });
    on_cleanup(move || {
        keys.remove();
        keys_up.remove();
        press.remove();
        blur.remove();
    });

    let down = move |e: PointerEvent| {
        pressed.set_value((e.client_x(), e.client_y()));
        if e.pointer_type() == "touch" {
            let at = (f64::from(e.client_x()), f64::from(e.client_y()));
            fingers.update_value(|f| {
                f.insert(e.pointer_id(), at);
            });
        }
    };
    let moved = move |e: PointerEvent| {
        let at = (f64::from(e.client_x()), f64::from(e.client_y()));
        let Some(last) = fingers.with_value(|f| f.get(&e.pointer_id()).copied()) else {
            return;
        };
        sv.with_value(|sh| sh.borrow_mut().controls.turn(at.0 - last.0, at.1 - last.1));
        fingers.update_value(|f| {
            f.insert(e.pointer_id(), at);
        });
    };
    let up = move |e: PointerEvent| {
        fingers.update_value(|f| {
            f.remove(&e.pointer_id());
        });
    };
    let click = move |e: MouseEvent| {
        let (x, y) = pressed.get_value();
        if (e.client_x() - x).abs() + (e.client_y() - y).abs() > CLICK_SLOP || ui.busy() {
            return;
        }
        let Some(c) = canvas.get_untracked() else {
            return;
        };
        let fx = e.client_x() as f32 / c.client_width().max(1) as f32;
        let fy = e.client_y() as f32 / c.client_height().max(1) as f32;
        if sv.with_value(|sh| sh.borrow().on_door(fx, fy)) {
            tap(sv);
            open_warp(ui, true);
        }
    };

    view! {
        <main class="app">
            <canvas
                node_ref=canvas
                class="stage"
                data-testid="stage"
                on:click=click
                on:mousemove=move |e: MouseEvent| on_mouse(sv, &e)
                on:contextmenu=move |e: MouseEvent| e.prevent_default()
                on:pointerdown=down
                on:pointermove=moved
                on:pointerup=up
                on:pointercancel=up
            ></canvas>
            <Hud sv ui/>
            <ul class="toasts" data-testid="toasts">
                {move || ui.toasts.get().into_iter().map(|t| view! { <li>{t.text}</li> }).collect_view()}
            </ul>
            <footer class="status" data-testid="gpu-status">
                <div class="perf" data-testid="perf">{move || ui.perf.get()}</div>
                {move || format!("GPU {}", ui.gpu.get())}
            </footer>
        </main>
    }
}

/// Where you are, your stats, the panels, and the buttons that move you on.
#[component]
fn Hud(sv: Sv, ui: Ui) -> impl IntoView {
    let place = move || ui.hud.get().map(|h| h.place);
    let hud = move || ui.hud.get();
    let toggle_sound = move |_| {
        sv.with_value(|sh| {
            let mut p = sh.borrow_mut();
            let on = !p.audio.sound_on();
            p.set_sound(on);
        });
    };
    let toggle_music = move |_| {
        sv.with_value(|sh| {
            let mut p = sh.borrow_mut();
            let on = !p.audio.music_on();
            p.set_music(on);
        });
    };
    view! {
        <header class="topbar">
            <span class="place" data-testid="place">{move || place().map(|p| t(p.name()))}</span>
            <span class="score" data-testid="score" title=t("Your score")>
                {move || hud().map(|h| format!("★ {}", h.score))}
            </span>
            {move || (place() == Some(Place::Bedroom)).then(|| view! {
                <button class="small" data-testid="dress" on:click=move |_| open_dress(ui)>"👕 "{t("Dress up")}</button>
            })}
            <button class="small" data-testid="say-open" on:click=move |_| open_say(ui, !ui.say.get_untracked())>{t("💬 Say")}</button>
            <button class="small" data-testid="journal-open" on:click=move |_| ui.journal.set(true)>{t("Journal")}</button>
            <button class="go" data-testid="go" on:click=move |_| open_warp(ui, !ui.warp.get_untracked())>
                {t("Go to…")}
            </button>
            <button class="small help" data-testid="help" aria-pressed=move || ui.help.get().to_string()
                on:click=move |_| ui.help.set(!ui.help.get_untracked())>{t("Help")}</button>
            <span class="icons">
            <button class="icon" class:off=move || !ui.sound.get() data-testid="sound" title=t("Sound")
                aria-pressed=move || ui.sound.get().to_string() on:click=toggle_sound>
                {move || if ui.sound.get() { "🔊" } else { "🔇" }}
            </button>
            <button class="icon" class:off=move || !ui.music.get() data-testid="music" title=t("Music")
                aria-pressed=move || ui.music.get().to_string() on:click=toggle_music>
                "🎵"
            </button>
            </span>
        </header>
        <ul class="stats" data-testid="stats">
            <li class="me">
                <Preview look=Signal::derive(move || hud().map(|h| h.look).unwrap_or_default()) shot=Shot::Head/>
                <span class="level" data-testid="level"
                    title=move || hud().map(|h| tf("{n} more problems to the next level", &[("n", &h.to_next_level)]))>
                    {move || hud().map(|h| tf("Level {n}", &[("n", &h.level)]))}
                </span>
            </li>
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
        {move || hud().and_then(|h| h.nearby).filter(|_| ui.card.get().is_none() && !ui.journal.get() && !ui.dress.get() && ui.trip.get().is_none()).map(|label| view! {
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
                        </button>
                    }).collect_view()}
                </div>
            </section>
        </Show>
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
                <button class="small" data-testid="stay" on:click=move |_| stay(sv)>{t("Stay here")}</button>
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
        <Show when=move || ui.dress.get()>
            <Dresser sv ui/>
        </Show>
        <Joystick sv/>
        <button class="next" class:on=move || ui.next.get() data-testid="next"
            title=t("Takes you to the next person with a problem. You answer it yourself.")
            disabled=move || ui.card.with(Option::is_some)
            on:click=move |_| press_next(sv, ui)>
            <span class="arrow">"➜"</span>
            <span>{t("Next")}</span>
        </button>
        <Show when=move || ui.help.get()>
            <Help ui/>
        </Show>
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
                    <button class="go" data-testid="card-close" on:click=move |_| told_next(sv, ui)>{t("Next")}" ➜"</button>
                </section>
            }.into_any())
        }
    }
    }
}

/// The keyboard keys, for players with one.
#[component]
fn Help(ui: Ui) -> impl IntoView {
    let keys: [(&str, &str); 13] = [
        ("WASD / ↑ ↓ ← →", t("Walk")),
        ("Space", t("Jump")),
        ("N / Enter", t("Next person with a problem")),
        ("F / E", t("Talk or use")),
        ("1 – 9", t("Pick an answer, a place, or a phrase")),
        ("T", t("Say something")),
        ("H", t("High five")),
        ("J", t("Journal")),
        ("G / Tab", t("Go somewhere")),
        ("Esc", t("Close, or stay here")),
        ("?", t("Show or hide these keys")),
        ("", t("Drag to look around")),
        ("", t("Click the door to go out")),
    ];
    view! {
        <section class="help-panel" data-testid="help-panel">
            <h2>{t("Keys")}</h2>
            <dl>
                {keys.into_iter().map(|(k, what)| view! {
                    <dt>{(!k.is_empty()).then(|| view! { <kbd>{k}</kbd> })}</dt>
                    <dd>{what}</dd>
                }).collect_view()}
            </dl>
            <button class="small" on:click=move |_| ui.help.set(false)>{t("Close")}</button>
        </section>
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
            <button class="small" on:click=move |_| ui.journal.set(false)>{t("Close")}</button>
        </section>
    }
}
