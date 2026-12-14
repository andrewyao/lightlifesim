//! The room, in this tab: a `game::Room` with you its only player, and your
//! `Replica` of it, talking in the same bytes a server would carry.

use std::cell::RefCell;
use std::collections::VecDeque;

use game::{ConnId, Event, Frame, Hello, Look, PlayerId, Progress, Replica, Room, Step};

/// Your one connection to the room.
const YOU: ConnId = ConnId(1);

#[derive(Debug)]
pub struct Session {
    pub look: Look,
    /// What the room last said of your progress, or what this browser kept.
    pub progress: Progress,
    room: RefCell<Room>,
    replica: Replica,
    /// What the room said and the replica has yet to hear.
    inbox: RefCell<VecDeque<Frame>>,
}

impl Session {
    pub fn new(seed: u64, name: &str, look: Look, player: PlayerId, progress: Progress) -> Session {
        let mut room = Room::new(seed);
        let hello = Replica::hello(&Hello {
            name,
            look,
            player,
            progress: &progress,
            resume: None,
        });
        let mut frames = room
            .join(YOU, hello.as_bytes())
            .expect("the room takes its own hello")
            .send
            .into_iter()
            .map(|(_, f)| f);
        let welcome = frames.next().expect("the room welcomes you first");
        let replica = Replica::new(welcome.as_bytes()).expect("a welcome");
        Session {
            look,
            progress,
            room: RefCell::new(room),
            replica,
            inbox: RefCell::new(frames.collect()),
        }
    }

    pub fn replica(&self) -> &Replica {
        &self.replica
    }

    pub fn replica_mut(&mut self) -> &mut Replica {
        &mut self.replica
    }

    pub fn send(&self, f: &Frame) {
        let step = self
            .room
            .borrow_mut()
            .frame(YOU, f.as_bytes())
            .expect("the room reads its own frames");
        self.post(step);
    }

    /// Runs the room one tick, gives the replica everything the room said
    /// since the last, and returns what it heard.
    pub fn tick(&mut self, now_ms: f64) -> Vec<Event> {
        let step = self.room.get_mut().tick();
        self.post(step);
        for f in self.inbox.get_mut().drain(..) {
            self.replica
                .receive(f.as_bytes(), now_ms)
                .expect("the replica reads its room's frames");
        }
        self.replica.take_events()
    }

    fn post(&self, step: Step) {
        self.inbox
            .borrow_mut()
            .extend(step.send.into_iter().map(|(_, f)| f));
    }
}
