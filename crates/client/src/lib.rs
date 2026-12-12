//! The browser app's pure parts, built for the host too so `cargo test`
//! covers them. The wasm shell in `main.rs` drives them.

pub mod auto;
pub mod draw;
pub mod furniture;
pub mod gait;
pub mod i18n;
pub mod input;
pub mod probe;
pub mod rooms;
pub mod street;
