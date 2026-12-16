/// Counts `name` with a best-effort beacon; a failure never reaches the game.
pub fn track(name: &'static str) {
    let body = format!(r#"{{"app":"life","name":"{name}"}}"#);
    if let Some(w) = web_sys::window() {
        w.navigator().send_beacon_with_opt_str("/api/e", Some(&body)).ok();
    }
}
