//! Whole sessions, headless: `Room` and `Replica` talking in bytes.

use super::*;
use crate::geom::Vec2;
use crate::replica::Replica;

fn hello(name: &str) -> Frame {
    Replica::hello(name, Look::default(), None)
}

/// A room with players joined on sockets 1, 2, ...; and their replicas.
fn room_with(names: &[&str]) -> (Room, Vec<Replica>) {
    let mut room = Room::new(7);
    let mut reps = Vec::new();
    for (i, name) in names.iter().enumerate() {
        let conn = ConnId(i as u64 + 1);
        let step = room.join(conn, hello(name).as_bytes()).expect("join");
        let mut frames = to(conn, &step);
        let mut rep = Replica::new(&frames.remove(0)).expect("welcome first");
        for f in frames {
            rep.receive(&f, 0.0).expect("frame");
        }
        reps.push(rep);
    }
    (room, reps)
}

/// The frames `step` sends to `conn`.
fn to(conn: ConnId, step: &Step) -> Vec<Vec<u8>> {
    step.send
        .iter()
        .filter(|(t, _)| *t == To::All || *t == To::One(conn))
        .map(|(_, f)| f.as_bytes().to_vec())
        .collect()
}

/// Runs `n` ticks, feeding every replica what the room sends it.
fn run(room: &mut Room, reps: &mut [Replica], n: u32) {
    for _ in 0..n {
        let step = room.tick();
        let now = f64::from(room.now) * 50.0;
        for (i, rep) in reps.iter_mut().enumerate() {
            for f in to(ConnId(i as u64 + 1), &step) {
                rep.receive(&f, now).expect("frame");
            }
        }
    }
}

fn act(room: &mut Room, who: usize, a: Action) {
    room.frame(ConnId(who as u64 + 1), Replica::act(a).as_bytes()).expect("act");
}

#[test]
fn everyone_starts_alone_in_their_own_bedroom() {
    let (mut room, mut reps) = room_with(&["Ann", "Ben"]);
    run(&mut room, &mut reps, 2);
    let a = reps[0].view(100.0);
    let b = reps[1].view(100.0);
    let (wa, wb) = (a.at().expect("placed"), b.at().expect("placed"));
    assert_eq!((wa.place, wb.place), (Place::Bedroom, Place::Bedroom));
    assert_ne!(wa.slot, wb.slot, "each has a bedroom of their own");
    assert!(a.others.is_empty() && b.others.is_empty());
    assert_eq!(a.roster.len(), 2, "both are in the roster all the same");
}

#[test]
fn players_in_the_same_place_see_each_other_and_only_them() {
    let (mut room, mut reps) = room_with(&["Ann", "Ben", "Cat"]);
    act(&mut room, 0, Action::Warp(Place::Gym));
    act(&mut room, 1, Action::Warp(Place::Gym));
    act(&mut room, 2, Action::Warp(Place::Library));
    run(&mut room, &mut reps, 3);
    let seen = |r: &Replica| -> Vec<ActorId> { r.view(200.0).others.iter().map(|a| a.id).collect() };
    assert_eq!(seen(&reps[0]), vec![reps[1].you()]);
    assert_eq!(seen(&reps[1]), vec![reps[0].you()]);
    assert!(seen(&reps[2]).is_empty());
    act(&mut room, 1, Action::Warp(Place::Bedroom));
    run(&mut room, &mut reps, 2);
    assert!(seen(&reps[0]).is_empty(), "Ben went home");
    assert_eq!(reps[1].view(300.0).at().map(|w| w.place), Some(Place::Bedroom));
}

#[test]
fn a_warp_lands_inside_the_site_and_says_where() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    for place in Place::ALL {
        act(&mut room, 0, Action::Warp(place));
        run(&mut room, &mut reps, 1);
        let v = reps[0].view(0.0);
        let me = v.me.expect("placed");
        assert_eq!(me.at.place, place);
        let site = me.at.site();
        assert!(site.contains(me.body.pos), "{place:?}");
        assert!(
            site.solids.iter().all(|s| s.distance(me.body.pos) > crate::physics::BODY_RADIUS),
            "{place:?}: landed in furniture at {:?}",
            me.body.pos
        );
    }
    let notices = reps[0].take_notices();
    assert!(notices.iter().any(|n| n == "You arrive at the gym."), "{notices:?}");
}

#[test]
fn furniture_stops_you_like_a_wall() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    act(&mut room, 0, Action::Warp(Place::Library));
    run(&mut room, &mut reps, 1);
    // Straight north from the door, toward the shelves along the far wall.
    for _ in 0..100 {
        let f = reps[0].input(Vec2::new(1.0, 0.0), 0.0, false).expect("placed");
        room.frame(ConnId(1), f.as_bytes()).expect("input");
        run(&mut room, &mut reps, 1);
    }
    let me = room.actors.values().next().expect("one").body.pos;
    let site = Where::public(Place::Library).site();
    let shelf = site
        .props
        .iter()
        .filter(|q| q.prop == crate::Prop::Bookshelf)
        .map(|q| (site.center + q.at, q.half()))
        .filter(|(at, half)| (me.x - at.x).abs() < half.x)
        .map(|(at, half)| at.y - half.y)
        .fold(f32::MAX, f32::min);
    assert!(me.y < shelf, "walked to {} past a shelf whose front is {shelf}", me.y);
    assert!(me.y > shelf - 1.0, "stopped short, at {} of {shelf}", me.y);
}

#[test]
fn walking_moves_you_and_the_prediction_agrees_with_the_room() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    act(&mut room, 0, Action::Warp(Place::Park));
    run(&mut room, &mut reps, 1);
    let start = reps[0].view(0.0).me.expect("placed").body.pos;
    for _ in 0..20 {
        let f = reps[0].input(Vec2::new(1.0, 0.0), 0.0, false).expect("placed");
        room.frame(ConnId(1), f.as_bytes()).expect("input");
        run(&mut room, &mut reps, 1);
    }
    run(&mut room, &mut reps, 2);
    let end = reps[0].view(0.0).me.expect("placed").body.pos;
    let walked = end.distance(start);
    assert!(walked > 3.0, "walked {walked} m");
    let server = room.actors.values().next().expect("one").body.pos;
    assert!(server.distance(end) < 1e-3, "prediction caught up with the room");
}

#[test]
fn a_reload_resumes_the_same_player_and_the_old_socket_is_replaced() {
    let (mut room, _) = room_with(&["Ann"]);
    let you = ActorId(1);
    act(&mut room, 0, Action::Warp(Place::Mall));
    let step = room
        .join(ConnId(9), Replica::hello("Ann", Look::default(), Some(you)).as_bytes())
        .expect("rejoin");
    assert!(step.close.contains(&ConnId(1)));
    let rep = Replica::new(&to(ConnId(9), &step)[0]).expect("welcome");
    assert_eq!(rep.you(), you);
    assert_eq!(room.humans.len(), 1);
    assert_eq!(room.actors[&you].at.place, Place::Mall, "still where they were");
}

#[test]
fn a_full_room_refuses_and_a_dropped_player_goes_after_the_grace() {
    let names: Vec<String> = (0..MAX_PLAYERS).map(|i| format!("P{i}")).collect();
    let names: Vec<&str> = names.iter().map(String::as_str).collect();
    let (mut room, _) = room_with(&names);
    let step = room.join(ConnId(99), hello("Late").as_bytes()).expect("join");
    assert_eq!(step.close, vec![ConnId(99)]);
    room.leave(ConnId(1));
    for _ in 0..GRACE_TICKS {
        room.tick();
    }
    assert_eq!(room.humans.len(), MAX_PLAYERS - 1);
    let step = room.join(ConnId(100), hello("Late").as_bytes()).expect("join");
    assert!(step.close.is_empty(), "a place freed up");
}
