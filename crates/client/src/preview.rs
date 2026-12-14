//! The avatar maker's live preview: your look in your bedroom, turning
//! slowly, or as far as you drag it.

use std::cell::RefCell;
use std::rc::Rc;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use client::draw::{self, Shot};
use client::gait::Gaits;
use game::Look;
use leptos::html;
use leptos::prelude::*;
use leptos::task::spawn_local;
use web_sys::PointerEvent;

use crate::play::now_ms;

/// Radians a second the figure turns on its own, and per pixel dragged.
const SPIN: f32 = 0.5;
const DRAG: f32 = 0.012;

#[derive(Default)]
struct State {
    gpu: Option<lightrender::Gpu>,
    gaits: Gaits,
    yaw: f32,
    last: Option<f64>,
    drag: Option<i32>,
}

#[component]
pub fn Preview(#[prop(into)] look: Signal<Look>, shot: Shot) -> impl IntoView {
    let canvas = NodeRef::<html::Canvas>::new();
    let state: Rc<RefCell<State>> = Rc::default();
    let alive = Arc::new(AtomicBool::new(true));
    let st = StoredValue::new_local(state.clone());

    let (s, a) = (state.clone(), alive.clone());
    Effect::new(move |_| {
        let Some(el) = canvas.get() else { return };
        if s.borrow().gpu.is_some() {
            return;
        }
        let dpr = web_sys::window().map_or(1.0, |w| w.device_pixel_ratio().min(2.0));
        el.set_width((f64::from(el.client_width()) * dpr).round().max(1.0) as u32);
        el.set_height((f64::from(el.client_height()) * dpr).round().max(1.0) as u32);
        let (s, a) = (s.clone(), a.clone());
        spawn_local(async move {
            let Ok(installed) = art::ready().await else {
                return;
            };
            let Ok(gpu) = lightrender::Gpu::from_canvas(el, installed).await else {
                return;
            };
            s.borrow_mut().gpu = Some(gpu);
            draw_loop(s, a, look, shot);
        });
    });
    on_cleanup(move || alive.store(false, Ordering::Relaxed));

    let down = move |e: PointerEvent| {
        if shot == Shot::Head {
            return;
        }
        st.with_value(|s| s.borrow_mut().drag = Some(e.client_x()));
    };
    let moved = move |e: PointerEvent| {
        st.with_value(|s| {
            let mut s = s.borrow_mut();
            if let Some(x) = s.drag {
                s.yaw += (e.client_x() - x) as f32 * DRAG;
                s.drag = Some(e.client_x());
            }
        });
    };
    let up = move |_: PointerEvent| st.with_value(|s| s.borrow_mut().drag = None);

    view! {
        <canvas
            class=match shot { Shot::Full => "preview", Shot::Head => "head" }
            data-testid=match shot { Shot::Full => "preview", Shot::Head => "head" }
            node_ref=canvas
            on:pointerdown=down on:pointermove=moved on:pointerup=up on:pointerleave=up
        ></canvas>
    }
}

/// Draws a frame each animation frame until the preview goes away.
fn draw_loop(state: Rc<RefCell<State>>, alive: Arc<AtomicBool>, look: Signal<Look>, shot: Shot) {
    if !alive.load(Ordering::Relaxed) {
        // Dropping the GPU frees the canvas's surface.
        state.borrow_mut().gpu = None;
        return;
    }
    request_animation_frame(move || {
        {
            let now = now_ms();
            let mut guard = state.borrow_mut();
            let s = &mut *guard;
            let dt = s.last.map_or(0.0, |l| ((now - l) / 1000.0) as f32);
            s.last = Some(now);
            if s.drag.is_none() && shot == Shot::Full {
                s.yaw += SPIN * dt;
            }
            if let (Some(gpu), Some(look)) = (&mut s.gpu, look.try_get_untracked()) {
                let (camera, frame) = draw::portrait(look, shot, s.yaw, &mut s.gaits, now, gpu.aspect());
                gpu.draw(&camera, &frame.scene((now / 1000.0) as f32));
            }
        }
        draw_loop(state, alive, look, shot);
    });
}
