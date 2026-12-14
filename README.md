# LifeSim: Choices

A third-person life simulator for kids. You start in your bedroom and head out to the library, gym, school, mall, park, or a party. The townspeople there bring you problems, and the choices you make shape who you become.

The game is built the same way as `../lightandexplore`. It's a Rust workspace with a wgpu renderer (lightrender) and a Leptos client compiled to wasm. The game is single player: the client runs the authoritative `game::Room` in the tab, with no socket. The room server, which runs natively and on Cloudflare Durable Objects, is kept for multiplayer later; for now it serves the client.

## Crates

| Crate | What it does |
|---|---|
| `crates/game` | Rules, places, and the sync protocol. It has no I/O, so whole sessions run headless in tests. |
| `crates/art` | The people and animals it installs into [lightrender](https://github.com/andrewyao/lightrender), the renderer it shares with lightandseek and lightandexplore, and the bake that makes the people. |
| `crates/client` | The browser app. Its pure modules in `lib.rs` are also tested on the host. |
| `crates/server` | An axum and tokio server: it serves the client, and still hosts rooms over WebSockets. |
| `crates/cloudflare` | The Worker plus `Room` and `Directory` Durable Objects, used in production. |

## Play locally

```bash
just serve        # release client build + server on http://localhost:8080
```

Say your name and press Play. A saved name gets a "Hi" and a Play button.

Controls:
- W and S, or the up and down arrows, walk. A and D, or the left and right arrows, turn. Q and E strafe. Space jumps.
- Drag with the mouse to look.
- Walk up to someone with a yellow ! and their problem opens.
- N or Enter presses Next: it walks you to the next person with a problem, going to another place first if no one here has one.
- F uses the prop you stand at, such as the desk or the treadmill.
- In your bedroom, Dress up changes your look. Click the door, or walk up to it, to choose where to go. G, or the "Go to…" button, does the same anywhere.
- On a phone, the stick bottom left walks, dragging elsewhere turns, and the round button bottom right is Next.
- The speaker and note buttons in the top bar switch sound and music.

## Checks

```bash
just check        # cargo test, clippy (host + wasm), wasm check, trunk build
cargo run --release -p client --example places -- places.png   # every place, rendered
```

The page exposes `window.__lifesim` (`state`, `input`, `act`, `jump`, `release`) for automated browser checks.
