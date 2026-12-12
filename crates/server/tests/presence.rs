//! A real server on 127.0.0.1:0 and native `Replica` clients over WebSocket.

use std::net::SocketAddr;
use std::time::{Duration, Instant};

use futures_util::{FutureExt, SinkExt, StreamExt};
use game::{Action, Frame, Look, Place, Replica, Vec2};
use server::{Config, Server};
use tokio::net::{TcpListener, TcpStream};
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, connect_async};

type Ws = WebSocketStream<MaybeTlsStream<TcpStream>>;

async fn start() -> Server {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    Server::start(listener, Config::new("no-dist".into()))
        .await
        .unwrap()
}

struct Client {
    rep: Replica,
    ws: Ws,
    epoch: Instant,
    events: Vec<game::Event>,
}

impl Client {
    async fn connect(addr: SocketAddr, name: &str) -> Client {
        let mut ws = connect_async(format!("ws://{addr}/ws/gym-room"))
            .await
            .unwrap()
            .0;
        let hello = Replica::hello(&game::Hello {
            name,
            look: Look::default(),
            player: game::PlayerId(name.len() as u64),
            progress: &game::Progress::default(),
            resume: None,
        });
        ws.send(binary(&hello)).await.unwrap();
        let welcome = loop {
            match ws.next().await {
                Some(Ok(Message::Binary(b))) => break b,
                Some(Ok(_)) => continue,
                other => panic!("expected a welcome, got {other:?}"),
            }
        };
        Client {
            rep: Replica::new(&welcome).unwrap(),
            ws,
            epoch: Instant::now(),
            events: Vec::new(),
        }
    }

    fn now(&self) -> f64 {
        self.epoch.elapsed().as_secs_f64() * 1000.0
    }

    async fn send(&mut self, f: &Frame) {
        self.ws.send(binary(f)).await.unwrap();
    }

    async fn drain(&mut self) {
        while let Some(msg) = self.ws.next().now_or_never() {
            match msg {
                Some(Ok(Message::Binary(b))) => {
                    let now = self.now();
                    self.rep.receive(&b, now).unwrap();
                    self.events.extend(self.rep.take_events());
                }
                Some(Ok(_)) => {}
                other => panic!("socket ended: {other:?}"),
            }
        }
    }
}

fn binary(f: &Frame) -> Message {
    Message::Binary(f.as_bytes().to_vec().into())
}

/// Every 50 ms: apply what arrived, then check `done`.
async fn until(clients: &mut [&mut Client], secs: u64, done: impl Fn(&[&mut Client]) -> bool) {
    let deadline = Instant::now() + Duration::from_secs(secs);
    loop {
        tokio::time::sleep(Duration::from_millis(50)).await;
        for c in clients.iter_mut() {
            c.drain().await;
            if let Some(f) = c.rep.input(Vec2::ZERO, 0.0, false) {
                c.send(&f).await;
            }
        }
        if done(clients) {
            return;
        }
        assert!(Instant::now() < deadline, "timed out after {secs} s");
    }
}

#[tokio::test]
async fn two_players_meet_at_the_gym_over_real_sockets() {
    let server = start().await;
    let mut ann = Client::connect(server.addr(), "Ann").await;
    let mut ben = Client::connect(server.addr(), "Ben").await;
    let (a, b) = (ann.rep.you(), ben.rep.you());
    until(&mut [&mut ann, &mut ben], 10, |c| {
        c.iter().all(|c| {
            let v = c.rep.view(c.now());
            v.me.is_some() && v.roster.len() == 2 && v.others.is_empty()
        })
    })
    .await;

    ann.send(&Replica::act(Action::Warp(Place::Gym))).await;
    ben.send(&Replica::act(Action::Warp(Place::Gym))).await;
    until(&mut [&mut ann, &mut ben], 5, |c| {
        c.iter().all(|c| c.rep.trip().is_some())
    })
    .await;
    // The walk there takes 30 seconds.
    until(&mut [&mut ann, &mut ben], 40, |c| {
        c[0].rep.view(c[0].now()).actor(b).is_some() && c[1].rep.view(c[1].now()).actor(a).is_some()
    })
    .await;
    assert!(ann.events.contains(&game::Event::Arrived(game::Place::Gym)));
    server.shutdown().await.unwrap();
}
