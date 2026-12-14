//! Whole sessions, headless: `Room` and `Replica` talking in bytes.

use super::*;
use crate::model::{Emote, Expression, Phrase, PlayerId, SKIN_TONES};
use crate::progress::{POINTS_PER_STAT, Stats};
use crate::replica::{Event, Hello, Replica};
use crate::scenario::{Stat, Verdict};

fn hello(name: &str) -> Frame {
    hello_with(name, &Progress::default())
}

fn hello_with(name: &str, progress: &Progress) -> Frame {
    Replica::hello(&Hello {
        progress,
        ..hello_parts(name)
    })
}

fn rejoin(name: &str, you: ActorId) -> Frame {
    Replica::hello(&Hello {
        resume: Some(you),
        ..hello_parts(name)
    })
}

fn hello_parts(name: &str) -> Hello<'_> {
    static FRESH: std::sync::LazyLock<Progress> = std::sync::LazyLock::new(Progress::default);
    Hello {
        name,
        look: Look::default(),
        // Names stand in for browsers: the same name, the same browser.
        player: PlayerId(name.bytes().fold(1, |h, b| h * 31 + u64::from(b))),
        progress: &FRESH,
        resume: None,
    }
}

/// A room with players joined on sockets 1, 2, ...; and their replicas.
fn room_with(names: &[&str]) -> (Room, Vec<Replica>) {
    room_with_progress(
        &names
            .iter()
            .map(|n| (*n, Progress::default()))
            .collect::<Vec<_>>(),
    )
}

fn room_with_progress(players: &[(&str, Progress)]) -> (Room, Vec<Replica>) {
    let mut room = Room::new(7);
    let mut reps = Vec::new();
    for (i, (name, progress)) in players.iter().enumerate() {
        let conn = ConnId(i as u64 + 1);
        let step = room
            .join(conn, hello_with(name, progress).as_bytes())
            .expect("join");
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
    room.frame(ConnId(who as u64 + 1), Replica::act(a).as_bytes())
        .expect("act");
}

/// Sends player `who` to `place` and skips the walk, for tests about
/// what happens there rather than on the way.
fn go(room: &mut Room, who: usize, place: Place) {
    act(room, who, Action::Warp(place));
    let id = room.conns[&ConnId(who as u64 + 1)];
    let now = room.now;
    if let Some((.., at)) = room.humans.get_mut(&id).and_then(|h| h.trip.as_mut()) {
        *at = now;
    }
    room.arrive_all();
}

/// The players a replica sees, leaving out the townspeople.
fn players_seen(r: &Replica) -> Vec<ActorId> {
    r.view(200.0)
        .others
        .iter()
        .filter(|a| a.kind == Kind::Player)
        .map(|a| a.id)
        .collect()
}

/// Puts player `who` right beside `spot`, as if they had walked there.
fn stand_at(room: &mut Room, reps: &mut [Replica], who: usize, spot: Vec2) {
    let id = reps[who].you();
    room.actors.get_mut(&id).expect("in the room").body.pos = spot;
    run(room, reps, 1);
}

/// Warps player `who` in and out of `place` until a townsperson there
/// brings them a problem that `want` accepts.
fn meet(
    room: &mut Room,
    reps: &mut [Replica],
    who: usize,
    place: Place,
    want: impl Fn(&Scenario) -> bool,
) -> Offer {
    for _ in 0..60 {
        go(room, who, Place::Bedroom);
        go(room, who, place);
        run(room, reps, 1);
        let found = reps[who]
            .view(0.0)
            .offers
            .iter()
            .find(|o| crate::scenario::by_id(&o.scenario).is_some_and(&want))
            .cloned();
        if let Some(o) = found {
            return o;
        }
    }
    panic!("nobody in {place:?} brought that kind of problem");
}

fn events(r: &mut Replica) -> Vec<Event> {
    r.take_events()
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
    go(&mut room, 0, Place::Gym);
    go(&mut room, 1, Place::Gym);
    go(&mut room, 2, Place::Library);
    run(&mut room, &mut reps, 3);
    let seen = players_seen;
    assert_eq!(seen(&reps[0]), vec![reps[1].you()]);
    assert_eq!(seen(&reps[1]), vec![reps[0].you()]);
    assert!(seen(&reps[2]).is_empty());
    go(&mut room, 1, Place::Bedroom);
    run(&mut room, &mut reps, 2);
    assert!(seen(&reps[0]).is_empty(), "Ben went home");
    assert_eq!(
        reps[1].view(300.0).at().map(|w| w.place),
        Some(Place::Bedroom)
    );
}

#[test]
fn a_warp_lands_inside_the_site_and_says_where() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    for place in Place::ALL {
        go(&mut room, 0, place);
        run(&mut room, &mut reps, 1);
        let v = reps[0].view(0.0);
        let me = v.me.expect("placed");
        assert_eq!(me.at.place, place);
        let site = me.at.site();
        assert!(site.contains(me.body.pos), "{place:?}");
        assert!(
            site.solids
                .iter()
                .all(|s| s.distance(me.body.pos) > crate::physics::BODY_RADIUS),
            "{place:?}: landed in furniture at {:?}",
            me.body.pos
        );
    }
    let notices = events(&mut reps[0]);
    assert!(notices.contains(&Event::Arrived(Place::Gym)), "{notices:?}");
}

#[test]
fn furniture_stops_you_like_a_wall() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    go(&mut room, 0, Place::Library);
    run(&mut room, &mut reps, 1);
    // Straight north from the door, toward the shelves along the far wall.
    for _ in 0..100 {
        let f = reps[0]
            .input(Vec2::new(1.0, 0.0), 0.0, false)
            .expect("placed");
        room.frame(ConnId(1), f.as_bytes()).expect("input");
        run(&mut room, &mut reps, 1);
    }
    let me = room.actors[&reps[0].you()].body.pos;
    let site = Where::public(Place::Library).site();
    let shelf = site
        .props
        .iter()
        .filter(|q| q.prop == crate::Prop::Bookshelf)
        .map(|q| (site.center + q.at, q.half()))
        .filter(|(at, half)| (me.x - at.x).abs() < half.x)
        .map(|(at, half)| at.y - half.y)
        .fold(f32::MAX, f32::min);
    assert!(
        me.y < shelf,
        "walked to {} past a shelf whose front is {shelf}",
        me.y
    );
    assert!(me.y > shelf - 1.0, "stopped short, at {} of {shelf}", me.y);
}

#[test]
fn walking_moves_you_and_the_prediction_agrees_with_the_room() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    go(&mut room, 0, Place::Park);
    run(&mut room, &mut reps, 1);
    let start = reps[0].view(0.0).me.expect("placed").body.pos;
    for _ in 0..20 {
        let f = reps[0]
            .input(Vec2::new(1.0, 0.0), 0.0, false)
            .expect("placed");
        room.frame(ConnId(1), f.as_bytes()).expect("input");
        run(&mut room, &mut reps, 1);
    }
    run(&mut room, &mut reps, 2);
    let end = reps[0].view(0.0).me.expect("placed").body.pos;
    let walked = end.distance(start);
    assert!(walked > 3.0, "walked {walked} m");
    let server = room.actors[&reps[0].you()].body.pos;
    assert!(
        server.distance(end) < 1e-3,
        "prediction caught up with the room"
    );
}

#[test]
fn a_reload_resumes_the_same_player_and_the_old_socket_is_replaced() {
    let (mut room, reps) = room_with(&["Ann"]);
    let you = reps[0].you();
    go(&mut room, 0, Place::Mall);
    let step = room
        .join(ConnId(9), rejoin("Ann", you).as_bytes())
        .expect("rejoin");
    assert!(step.close.contains(&ConnId(1)));
    let rep = Replica::new(&to(ConnId(9), &step)[0]).expect("welcome");
    assert_eq!(rep.you(), you);
    assert_eq!(room.humans.len(), 1);
    assert_eq!(
        room.actors[&you].at.place,
        Place::Mall,
        "still where they were"
    );
}

#[test]
fn a_full_room_refuses_and_a_dropped_player_goes_after_the_grace() {
    let names: Vec<String> = (0..MAX_PLAYERS).map(|i| format!("P{i}")).collect();
    let names: Vec<&str> = names.iter().map(String::as_str).collect();
    let (mut room, _) = room_with(&names);
    let step = room
        .join(ConnId(99), hello("Late").as_bytes())
        .expect("join");
    assert_eq!(step.close, vec![ConnId(99)]);
    room.leave(ConnId(1));
    for _ in 0..GRACE_TICKS {
        room.tick();
    }
    assert_eq!(room.humans.len(), MAX_PLAYERS - 1);
    let step = room
        .join(ConnId(100), hello("Late").as_bytes())
        .expect("join");
    assert!(step.close.is_empty(), "a place freed up");
}

#[test]
fn townspeople_fill_every_public_place_and_keep_out_of_bedrooms() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    run(&mut room, &mut reps, 2);
    let townsfolk = |r: &Replica| {
        r.view(0.0)
            .others
            .iter()
            .filter(|a| a.kind == Kind::Townsperson)
            .count()
    };
    assert_eq!(townsfolk(&reps[0]), 0, "nobody else in your bedroom");
    for place in &Place::ALL[1..] {
        go(&mut room, 0, *place);
        run(&mut room, &mut reps, 2);
        assert_eq!(townsfolk(&reps[0]), npc::crowd(*place), "{place:?}");
    }
}

#[test]
fn a_problem_comes_from_a_townsperson_in_your_own_place_and_only_to_you() {
    let (mut room, mut reps) = room_with(&["Ann", "Ben"]);
    let offer = meet(&mut room, &mut reps, 0, Place::Gym, |_| true);
    let npc = &room.actors[&offer.npc];
    assert_eq!(
        (npc.kind, npc.at),
        (Kind::Townsperson, Where::public(Place::Gym))
    );
    assert!(
        reps[1].view(0.0).offers.is_empty(),
        "Ben, still at home, was offered nothing"
    );
    go(&mut room, 0, Place::Bedroom);
    run(&mut room, &mut reps, 1);
    assert!(
        reps[0].view(0.0).offers.is_empty(),
        "problems stay in their place"
    );
}

#[test]
fn an_important_wrong_answer_costs_its_full_penalty_once_and_the_card_says_why() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    let offer = meet(&mut room, &mut reps, 0, Place::Gym, |s| s.important);
    let s = crate::scenario::by_id(&offer.scenario).expect("known");
    let wrong = s
        .choices
        .iter()
        .position(|c| c.verdict == Verdict::Wrong)
        .expect("a wrong answer") as u8;
    let answer = Action::Answer {
        npc: offer.npc,
        choice: wrong,
    };

    // From across the room, nothing happens.
    let far = room.actors[&offer.npc].body.pos + Vec2::new(TALK_REACH + 1.0, 0.0);
    stand_at(&mut room, &mut reps, 0, far);
    act(&mut room, 0, answer);
    run(&mut room, &mut reps, 1);
    assert_eq!(reps[0].progress().expect("sent").journal.len(), 0);

    let before = reps[0].progress().expect("sent").score();
    let near = room.actors[&offer.npc].body.pos + Vec2::new(1.0, 0.0);
    stand_at(&mut room, &mut reps, 0, near);
    assert!(
        matches!(reps[0].view(0.0).nearby(), Some(crate::replica::Nearby::Talk { npc, .. }) if npc == offer.npc),
        "the button talks to them"
    );
    events(&mut reps[0]);
    act(&mut room, 0, answer);
    run(&mut room, &mut reps, 1);
    let got = events(&mut reps[0]);
    let Some(Event::Answered(out)) = got.iter().find(|e| matches!(e, Event::Answered(_))) else {
        panic!("no card: {got:?}");
    };
    assert_eq!(
        (out.scenario.as_str(), out.choice, out.points),
        (s.id, wrong, -300)
    );
    let p = reps[0].progress().expect("sent").clone();
    let stat_change: i32 = out.stats.iter().map(|(_, d)| d).sum();
    assert_eq!(p.score(), before - 300 + stat_change * POINTS_PER_STAT);
    let setback = s.choices[usize::from(wrong)].setback.expect("a setback");
    assert!(p.set_back(setback.stat), "the setback lasts");
    assert!(
        reps[0].view(0.0).offers.iter().all(|o| o.npc != offer.npc),
        "the offer is gone"
    );

    // Asking again changes nothing.
    act(&mut room, 0, answer);
    run(&mut room, &mut reps, 1);
    assert_eq!(reps[0].progress().expect("sent").score(), p.score());
}

#[test]
fn stats_decide_which_problems_show_up() {
    let later = |s: &Scenario| s.needs.iter().any(|(_, min)| *min > crate::progress::START);
    let place = crate::scenario::ALL
        .iter()
        .find(|s| later(s))
        .expect("a scenario that waits on stats")
        .place;
    let grown = Progress {
        stats: Stats {
            body: 100,
            iq: 100,
            eq: 100,
        },
        ..Progress::default()
    };
    let (mut room, mut reps) = room_with_progress(&[("Ann", Progress::default()), ("Ben", grown)]);
    let mut met = [false, false];
    for _ in 0..40 {
        for who in 0..2 {
            go(&mut room, who, Place::Bedroom);
            go(&mut room, who, place);
        }
        run(&mut room, &mut reps, 1);
        for who in 0..2 {
            met[who] |= reps[who]
                .view(0.0)
                .offers
                .iter()
                .any(|o| crate::scenario::by_id(&o.scenario).is_some_and(later));
        }
    }
    assert_eq!(
        met,
        [false, true],
        "only the grown player meets the harder problems"
    );
}

#[test]
fn a_prop_trains_its_stat_once_a_visit() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    go(&mut room, 0, Place::Gym);
    run(&mut room, &mut reps, 1);
    let site = Where::public(Place::Gym).site();
    let (i, treadmill) = site
        .props
        .iter()
        .enumerate()
        .find(|(_, q)| q.prop == crate::Prop::Treadmill)
        .expect("a treadmill");
    let at = treadmill.reach(site.center).closest(site.spawn) + Vec2::new(0.0, -0.4);
    stand_at(&mut room, &mut reps, 0, at);
    let found = reps[0].view(0.0).nearby();
    assert!(
        matches!(found, Some(crate::replica::Nearby::Use { prop, stat: Stat::Body, .. }) if usize::from(prop) == i),
        "{found:?}"
    );

    let body = |r: &Replica| r.progress().expect("sent").stats.body;
    let before = body(&reps[0]);
    act(&mut room, 0, Action::Use(i as u8));
    run(&mut room, &mut reps, 1);
    let once = body(&reps[0]);
    assert!(once > before, "trained");
    assert_eq!(reps[0].view(0.0).used, &[i as u8]);
    act(&mut room, 0, Action::Use(i as u8));
    run(&mut room, &mut reps, 1);
    assert_eq!(body(&reps[0]), once, "once a visit");

    go(&mut room, 0, Place::Bedroom);
    go(&mut room, 0, Place::Gym);
    run(&mut room, &mut reps, 1);
    stand_at(&mut room, &mut reps, 0, at);
    assert!(reps[0].view(0.0).used.is_empty(), "a new visit");
    act(&mut room, 0, Action::Use(i as u8));
    run(&mut room, &mut reps, 1);
    assert!(body(&reps[0]) > once, "trained again on the next visit");

    // A prop across the room can't be used.
    let far = site
        .props
        .iter()
        .position(|q| q.prop == crate::Prop::PunchBag)
        .expect("a punch bag");
    act(&mut room, 0, Action::Use(far as u8));
    run(&mut room, &mut reps, 1);
    assert!(!reps[0].view(0.0).used.contains(&(far as u8)));
}

#[test]
fn progress_from_the_browser_is_checked_and_kept_through_a_reload() {
    let hostile = Progress {
        stats: Stats {
            body: 250,
            iq: 30,
            eq: 40,
        },
        ..Progress::default()
    };
    let (mut room, mut reps) = room_with_progress(&[("Ann", hostile)]);
    run(&mut room, &mut reps, 1);
    assert_eq!(
        reps[0].progress().expect("sent").stats.body,
        crate::progress::MAX_STAT
    );
    // A resumed socket keeps what the room holds, not what the hello says.
    let you = reps[0].you();
    let step = room
        .join(ConnId(9), rejoin("Ann", you).as_bytes())
        .expect("rejoin");
    let frames = to(ConnId(9), &step);
    let mut rep = Replica::new(&frames[0]).expect("welcome");
    for f in &frames[1..] {
        rep.receive(f, 0.0).expect("frame");
    }
    assert_eq!(rep.progress().expect("sent").stats.iq, 30);
}

fn say(room: &mut Room, who: usize, what: Expression) {
    act(room, who, Action::Express(what));
}

fn friendship(r: &Replica, with: &Replica) -> u8 {
    let them = r
        .view(0.0)
        .roster
        .iter()
        .find(|m| m.id == with.you())
        .expect("in the roster")
        .player;
    r.progress()
        .and_then(|p| p.friend(them))
        .map_or(0, |f| f.points)
}

/// Ann and Ben in the gym, a step apart.
fn pair_in_the_gym() -> (Room, Vec<Replica>) {
    let (mut room, mut reps) = room_with(&["Ann", "Ben"]);
    go(&mut room, 0, Place::Gym);
    go(&mut room, 1, Place::Gym);
    run(&mut room, &mut reps, 1);
    let spot = Where::public(Place::Gym).site().spawn;
    stand_at(&mut room, &mut reps, 0, spot);
    stand_at(&mut room, &mut reps, 1, spot + Vec2::new(1.0, 0.0));
    (room, reps)
}

#[test]
fn a_phrase_is_heard_in_your_place_and_nowhere_else() {
    let (mut room, mut reps) = room_with(&["Ann", "Ben", "Cat"]);
    go(&mut room, 0, Place::Park);
    go(&mut room, 1, Place::Park);
    run(&mut room, &mut reps, 1);
    for r in reps.iter_mut() {
        events(r);
    }
    let hi = Expression::Say(Phrase::Hi);
    say(&mut room, 0, hi);
    run(&mut room, &mut reps, 1);
    let ann = reps[0].you();
    let heard = |r: &mut Replica| events(r).contains(&Event::Expressed { who: ann, what: hi });
    assert!(heard(&mut reps[0]), "Ann sees her own bubble");
    assert!(heard(&mut reps[1]), "Ben, in the park too, hears her");
    assert!(!heard(&mut reps[2]), "Cat, at home, does not");

    // Saying things again at once is ignored.
    say(&mut room, 0, hi);
    run(&mut room, &mut reps, 1);
    assert!(!heard(&mut reps[1]), "one thing a second");
}

#[test]
fn a_returned_high_five_brings_two_players_closer_and_a_lone_one_does_not() {
    let (mut room, mut reps) = pair_in_the_gym();
    let five = Expression::Emote(Emote::HighFive);
    say(&mut room, 0, five);
    run(&mut room, &mut reps, 1);
    assert_eq!(friendship(&reps[0], &reps[1]), 0, "left hanging");
    say(&mut room, 1, five);
    run(&mut room, &mut reps, 1);
    assert_eq!(friendship(&reps[0], &reps[1]), HIGH_FIVE);
    assert_eq!(friendship(&reps[1], &reps[0]), HIGH_FIVE, "both sides");

    // Again at once earns nothing more: no farming friendship.
    run(&mut room, &mut reps, TICK_HZ);
    say(&mut room, 0, five);
    run(&mut room, &mut reps, 1);
    say(&mut room, 1, five);
    run(&mut room, &mut reps, 1);
    assert_eq!(friendship(&reps[0], &reps[1]), HIGH_FIVE);
}

#[test]
fn answering_each_other_counts_but_only_within_earshot() {
    let (mut room, mut reps) = pair_in_the_gym();
    say(&mut room, 0, Expression::Say(Phrase::Hi));
    run(&mut room, &mut reps, 1);
    say(&mut room, 1, Expression::Say(Phrase::Hi));
    run(&mut room, &mut reps, 1);
    assert_eq!(friendship(&reps[0], &reps[1]), EXCHANGE);

    let (mut room, mut reps) = pair_in_the_gym();
    let far = room.actors[&reps[0].you()].body.pos + Vec2::new(HEAR + 2.0, 0.0);
    stand_at(&mut room, &mut reps, 1, far);
    say(&mut room, 0, Expression::Say(Phrase::Hi));
    run(&mut room, &mut reps, 1);
    say(&mut room, 1, Expression::Say(Phrase::Hi));
    run(&mut room, &mut reps, 1);
    assert_eq!(friendship(&reps[0], &reps[1]), 0, "too far to hear");
}

#[test]
fn time_together_makes_friends_and_both_hear_it() {
    let (mut room, mut reps) = pair_in_the_gym();
    for r in reps.iter_mut() {
        events(r);
    }
    let minutes = u32::from(crate::progress::FRIENDS_AT.div_ceil(TOGETHER));
    let mut told = [false, false];
    for _ in 0..minutes {
        run(&mut room, &mut reps, TOGETHER_EVERY);
        for (i, r) in reps.iter_mut().enumerate() {
            told[i] |= events(r).iter().any(|e| matches!(e, Event::Befriended(_)));
        }
    }
    assert!(friendship(&reps[0], &reps[1]) >= crate::progress::FRIENDS_AT);
    assert_eq!(told, [true, true]);
    let ben = reps[0].progress().expect("sent").friends[0].clone();
    assert_eq!(ben.name, "Ben");
}

#[test]
fn getting_the_same_problem_right_brings_two_players_closer() {
    let (mut room, mut reps) = room_with(&["Ann", "Ben"]);
    let offer = meet(&mut room, &mut reps, 0, Place::Gym, |_| true);
    let s = crate::scenario::by_id(&offer.scenario).expect("known");
    let good = s
        .choices
        .iter()
        .position(|c| c.verdict == Verdict::Good)
        .expect("a good answer") as u8;
    let near = room.actors[&offer.npc].body.pos + Vec2::new(1.0, 0.0);
    stand_at(&mut room, &mut reps, 0, near);
    act(
        &mut room,
        0,
        Action::Answer {
            npc: offer.npc,
            choice: good,
        },
    );
    run(&mut room, &mut reps, 1);
    assert_eq!(friendship(&reps[0], &reps[1]), 0, "Ben hasn't met it yet");
    let id = offer.scenario.clone();
    let offer = meet(&mut room, &mut reps, 1, Place::Gym, |t| t.id == id);
    let near = room.actors[&offer.npc].body.pos + Vec2::new(1.0, 0.0);
    stand_at(&mut room, &mut reps, 1, near);
    act(
        &mut room,
        1,
        Action::Answer {
            npc: offer.npc,
            choice: good,
        },
    );
    run(&mut room, &mut reps, 1);
    assert_eq!(friendship(&reps[0], &reps[1]), BOTH_RIGHT);
}

#[test]
fn joining_a_player_takes_you_to_their_place_but_never_into_their_bedroom() {
    let (mut room, mut reps) = room_with(&["Ann", "Ben"]);
    let ben = reps[1].you();
    act(&mut room, 0, Action::Join(ben));
    run(&mut room, &mut reps, 1);
    let at = |r: &Replica| r.view(0.0).at().expect("placed");
    assert_ne!(at(&reps[0]), at(&reps[1]), "Ann stays in her own bedroom");
    assert!(events(&mut reps[0]).contains(&Event::AtHome("Ben".into())));
    go(&mut room, 1, Place::Mall);
    act(&mut room, 0, Action::Join(ben));
    run(&mut room, &mut reps, Way::Walk.ticks());
    assert_eq!(at(&reps[0]), Where::public(Place::Mall));
    assert_eq!(players_seen(&reps[0]), vec![ben]);
}

#[test]
fn walking_somewhere_takes_seven_seconds_standing_still() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    let at = |r: &Replica| r.view(0.0).at().expect("placed");
    run(&mut room, &mut reps, 1);
    let home = at(&reps[0]);
    let start = reps[0].view(0.0).me.expect("placed").body.pos;
    act(&mut room, 0, Action::Warp(Place::Gym));
    run(&mut room, &mut reps, 1);
    let trip = reps[0].trip().expect("on the way");
    assert_eq!((trip.to, trip.by), (Place::Gym, Way::Walk));
    assert!((trip.until_ms - trip.from_ms - 7_000.0).abs() < 100.0);
    // Pushing forward the whole way gets you nowhere: you wait.
    for _ in 0..Way::Walk.ticks() - 2 {
        let f = reps[0]
            .input(Vec2::new(0.0, 1.0), 0.0, false)
            .expect("an input");
        room.frame(ConnId(1), f.as_bytes()).expect("input");
        run(&mut room, &mut reps, 1);
    }
    assert_eq!(at(&reps[0]), home, "still at home a tick early");
    let id = reps[0].you();
    assert_eq!(room.actors[&id].body.pos, start);
    run(&mut room, &mut reps, 1);
    assert_eq!(at(&reps[0]), Where::public(Place::Gym));
    assert_eq!(reps[0].trip(), None);
    assert!(events(&mut reps[0]).contains(&Event::Arrived(Place::Gym)));
}

#[test]
fn a_high_enough_score_makes_the_trip_faster_and_a_rejoin_keeps_the_way() {
    let fast = Progress {
        stats: Stats {
            body: 60,
            iq: 60,
            eq: 60,
        },
        ..Progress::default()
    };
    assert!(fast.score() >= Way::Scooter.needs());
    let by = Way::best(fast.score());
    assert!(by.ticks() < Way::Walk.ticks());
    let (mut room, mut reps) = room_with_progress(&[("Ann", fast)]);
    run(&mut room, &mut reps, 1);
    act(&mut room, 0, Action::Warp(Place::Gym));
    run(&mut room, &mut reps, 1);
    let trip = reps[0].trip().expect("on the way");
    assert_eq!(trip.by, by);
    let you = reps[0].you();
    room.leave(ConnId(1));
    let step = room
        .join(ConnId(9), rejoin("Ann", you).as_bytes())
        .expect("rejoin");
    let mut frames = to(ConnId(9), &step);
    let mut rep = Replica::new(&frames.remove(0)).expect("welcome first");
    for f in frames {
        rep.receive(&f, 0.0).expect("frame");
    }
    assert_eq!(rep.trip().map(|t| t.by), Some(by), "a reload keeps the way");
    for _ in 0..by.ticks() {
        room.tick();
    }
    assert_eq!(
        room.actors[&you].at,
        Where::public(Place::Gym),
        "there in {} s, not {}",
        by.seconds(),
        Way::Walk.seconds()
    );
}

#[test]
fn staying_or_heading_back_home_calls_the_trip_off() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    let at = |r: &Replica| r.view(0.0).at().expect("placed");
    run(&mut room, &mut reps, 1);
    let home = at(&reps[0]);
    for back in [Action::Stay, Action::Warp(Place::Bedroom)] {
        act(&mut room, 0, Action::Warp(Place::Park));
        run(&mut room, &mut reps, 10);
        assert!(reps[0].trip().is_some());
        act(&mut room, 0, back);
        run(&mut room, &mut reps, Way::Walk.ticks());
        assert_eq!(reps[0].trip(), None, "{back:?}");
        assert_eq!(at(&reps[0]), home, "{back:?}");
    }
}

#[test]
fn asking_again_on_the_way_does_not_restart_the_walk() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    act(&mut room, 0, Action::Warp(Place::Mall));
    run(&mut room, &mut reps, Way::Walk.ticks() / 2);
    act(&mut room, 0, Action::Warp(Place::Mall));
    run(&mut room, &mut reps, Way::Walk.ticks() / 2);
    let at = reps[0].view(0.0).at().expect("placed");
    assert_eq!(at, Where::public(Place::Mall));
}

#[test]
fn a_reloaded_tab_still_knows_where_you_are_headed() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    let you = reps[0].you();
    act(&mut room, 0, Action::Warp(Place::Library));
    run(&mut room, &mut reps, 100);
    room.leave(ConnId(1));
    let step = room
        .join(ConnId(9), rejoin("Ann", you).as_bytes())
        .expect("rejoin");
    let mut frames = to(ConnId(9), &step);
    let mut rep = Replica::new(&frames.remove(0)).expect("welcome first");
    for f in frames {
        rep.receive(&f, 0.0).expect("frame");
    }
    let trip = rep.trip().expect("still on the way");
    assert_eq!(trip.to, Place::Library);
    let left = Way::Walk.ticks() - 100;
    assert!((trip.until_ms - f64::from(left) * 50.0).abs() < 100.0);
}

#[test]
fn a_reload_halfway_there_picks_the_walk_up_halfway() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    let you = reps[0].you();
    act(&mut room, 0, Action::Warp(Place::Mall));
    run(&mut room, &mut reps, Way::Walk.ticks() / 2);
    let step = room
        .join(ConnId(9), rejoin("Ann", you).as_bytes())
        .expect("rejoin");
    let mut frames = to(ConnId(9), &step);
    let mut rep = Replica::new(&frames.remove(0)).expect("welcome");
    let now = 5000.0;
    for f in frames {
        rep.receive(&f, now).expect("frame");
    }
    let trip = rep.trip().expect("still on the way");
    assert_eq!(trip.to, Place::Mall);
    assert!((trip.done(now) - 0.5).abs() < 0.01, "{}", trip.done(now));
    assert_eq!(trip.left(now), (Way::Walk.seconds() / 2.0).ceil() as u32);
}

#[test]
fn you_dress_up_in_your_bedroom_and_nowhere_else() {
    let (mut room, mut reps) = room_with(&["Ann"]);
    let look = |r: &Replica| r.view(0.0).me.expect("placed").look;
    let red = Look {
        female: true,
        top: 3,
        skin: SKIN_TONES + 2,
        ..Look::default()
    };
    act(&mut room, 0, Action::Dress(red));
    run(&mut room, &mut reps, 1);
    assert_eq!(look(&reps[0]), red.sanitized());
    assert_eq!(look(&reps[0]).skin, 2, "held to the palette");
    go(&mut room, 0, Place::Gym);
    act(&mut room, 0, Action::Dress(Look::default()));
    run(&mut room, &mut reps, 1);
    assert_eq!(look(&reps[0]), red.sanitized(), "not in the gym");
}
