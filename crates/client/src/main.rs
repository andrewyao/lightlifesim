//! The browser app: Leptos chrome around the engine's canvas.

#[cfg(target_arch = "wasm32")]
mod app;
#[cfg(target_arch = "wasm32")]
mod audio;
#[cfg(target_arch = "wasm32")]
mod collab;
#[cfg(target_arch = "wasm32")]
mod debug;
#[cfg(target_arch = "wasm32")]
mod play;
#[cfg(target_arch = "wasm32")]
mod preview;
#[cfg(target_arch = "wasm32")]
mod store;
#[cfg(target_arch = "wasm32")]
mod usage;

#[cfg(target_arch = "wasm32")]
fn main() {
    console_error_panic_hook::set_once();
    let locale = store::locale();
    client::i18n::set(locale);
    if let Some(html) = web_sys::window()
        .and_then(|w| w.document())
        .and_then(|d| d.document_element())
    {
        html.set_attribute("lang", locale.code()).ok();
    }
    art::fetch();
    leptos::mount::mount_to_body(app::App);
}

// The client only runs in a browser. The host build exists so workspace-wide
// `cargo test` and `cargo clippy` cover the pure modules in `lib.rs`.
#[cfg(not(target_arch = "wasm32"))]
fn main() {}
