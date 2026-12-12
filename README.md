# LifeSim: Choices

A multiplayer, third-person life simulator for kids and teens. You start in your bedroom and warp to the library, gym, school, mall, park, or a party. What you do there shapes who you become. Friends can play together in the same room.

The game is built the same way as `../lightandexplore`. It's a Rust workspace with a wgpu renderer (lightrender) and a Leptos client compiled to wasm. An authoritative room server runs natively and on Cloudflare Durable Objects.

## Crates

| Crate | What it does |
|---|---|
| `crates/game` | Rules, places, and the sync protocol. It has no I/O, so whole sessions run headless in tests. |
| `crates/art` | The people and animals it installs into [lightrender](https://github.com/andrewyao/lightrender), the renderer it shares with lightandseek and lightandexplore, and the bake that makes the people. |
| `crates/client` | The browser app. Its pure modules in `lib.rs` are also tested on the host. |
| `crates/server` | An axum and tokio room server, used for development. |
| `crates/cloudflare` | The Worker plus `Room` and `Directory` Durable Objects, used in production. |

## Play locally

```bash
just serve        # release client build + server on http://localhost:8080
```

Create a room, then open the same room in another tab to see two players.

Controls:
- WASD walks.
- Click the view to look with the mouse.
- Space jumps.
- G opens "Go to…" (warp).
- On a phone, the left half of the screen is a stick and the right half turns.

## Checks

```bash
just check        # cargo test, clippy (host + wasm), wasm check, trunk build
cargo run --release -p client --example places -- places.png   # every place, rendered
```

The page exposes `window.__lifesim` (`state`, `input`, `act`, `jump`, `release`, `leave`) for automated browser checks.
