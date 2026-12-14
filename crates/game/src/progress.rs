//! What a player has made of themselves: stats, setbacks, and the journal
//! of every problem they answered. The browser keeps it and sends it with
//! its hello; the room checks it, changes it, and sends it back.
//!
//! The score is not kept: it follows from the stats and the journal, so it
//! can't drift from them.

use serde::{Deserialize, Serialize};

use crate::geom::Vec2;
use crate::model::PlayerId;
use crate::place::{Place, Site};
use crate::prop::Prop;
use crate::rng::Rng;
use crate::scenario::{self, Scenario, Setback, Stat};

/// Where every stat starts.
pub const START: u8 = 20;
pub const MAX_STAT: u8 = 100;
/// Problems answered to go up a level.
pub const PER_LEVEL: usize = 3;
/// Score per stat point grown.
pub const POINTS_PER_STAT: i32 = 10;
/// A stat's gain from one activity, before diminishing.
const ACTIVITY: u32 = 3;
const MAX_SETBACKS: usize = 8;
/// Friendship points that make two players friends.
pub const FRIENDS_AT: u8 = 30;
pub const MAX_FRIENDSHIP: u8 = 100;
/// The most people a save keeps a friendship with.
const MAX_FRIENDS: usize = 64;
/// At most this many people in a place bring you a problem each visit.
pub const OFFERS: usize = 3;
/// How close you stand to a prop to use it, from its edge.
pub const USE_REACH: f32 = 1.0;

#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Stats {
    pub body: u8,
    pub iq: u8,
    pub eq: u8,
}

impl Default for Stats {
    fn default() -> Stats {
        Stats {
            body: START,
            iq: START,
            eq: START,
        }
    }
}

impl Stats {
    pub fn get(&self, s: Stat) -> u8 {
        match s {
            Stat::Body => self.body,
            Stat::Iq => self.iq,
            Stat::Eq => self.eq,
        }
    }

    fn slot(&mut self, s: Stat) -> &mut u8 {
        match s {
            Stat::Body => &mut self.body,
            Stat::Iq => &mut self.iq,
            Stat::Eq => &mut self.eq,
        }
    }

    /// Adds `by`, held to 0..=MAX_STAT. Returns the change made.
    fn add(&mut self, s: Stat, by: i32) -> i32 {
        let v = self.slot(s);
        let new = (i32::from(*v) + by).clamp(0, i32::from(MAX_STAT));
        let change = new - i32::from(*v);
        *v = new as u8;
        change
    }

    fn total(&self) -> i32 {
        i32::from(self.body) + i32::from(self.iq) + i32::from(self.eq)
    }
}

/// Someone you have spent time with, and how much.
#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Friend {
    pub player: PlayerId,
    /// Their name when you last met.
    pub name: String,
    pub points: u8,
}

impl Friend {
    pub fn friends(&self) -> bool {
        self.points >= FRIENDS_AT
    }
}

/// One answered problem.
#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Entry {
    pub scenario: String,
    pub choice: u8,
}

impl Entry {
    pub fn scenario(&self) -> Option<&'static Scenario> {
        scenario::by_id(&self.scenario)
    }

    pub fn choice(&self) -> Option<&'static scenario::Choice> {
        self.scenario()?.choices.get(usize::from(self.choice))
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Progress {
    pub stats: Stats,
    /// Each live setback and the trainings it has left.
    pub setbacks: Vec<Setback>,
    /// Oldest first.
    pub journal: Vec<Entry>,
    /// Everyone you've spent time with, closest first.
    pub friends: Vec<Friend>,
}

/// What answering one problem did.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Outcome {
    pub scenario: String,
    pub choice: u8,
    pub points: i32,
    pub stats: Vec<(Stat, i32)>,
}

impl Progress {
    pub fn score(&self) -> i32 {
        let grown = self.stats.total() - 3 * i32::from(START);
        let answered: i32 = self
            .journal
            .iter()
            .filter_map(|e| Some(e.choice()?.verdict.points(e.scenario()?.important)))
            .sum();
        grown * POINTS_PER_STAT + answered
    }

    /// How much you have lived through: one level for every
    /// [`PER_LEVEL`] problems answered, however well.
    pub fn level(&self) -> usize {
        1 + self.journal.len() / PER_LEVEL
    }

    /// Problems still to answer to reach the next level.
    pub fn to_next_level(&self) -> usize {
        PER_LEVEL - self.journal.len() % PER_LEVEL
    }

    pub fn answered(&self, id: &str) -> bool {
        self.journal.iter().any(|e| e.scenario == id)
    }

    pub fn friend(&self, player: PlayerId) -> Option<&Friend> {
        self.friends.iter().find(|f| f.player == player)
    }

    /// Adds `by` to your friendship with `player`, known as `name`. True if
    /// that just made you friends.
    pub fn befriend(&mut self, player: PlayerId, name: &str, by: u8) -> bool {
        let i = match self.friends.iter().position(|f| f.player == player) {
            Some(i) => i,
            None => {
                if self.friends.len() >= MAX_FRIENDS {
                    self.friends.pop();
                }
                self.friends.push(Friend {
                    player,
                    name: String::new(),
                    points: 0,
                });
                self.friends.len() - 1
            }
        };
        let f = &mut self.friends[i];
        let was = f.friends();
        f.name = name.to_owned();
        f.points = f.points.saturating_add(by).min(MAX_FRIENDSHIP);
        let now = f.friends();
        self.friends.sort_by_key(|f| std::cmp::Reverse(f.points));
        now && !was
    }

    /// Whether `s` may show up for this player now.
    pub fn eligible(&self, s: &Scenario) -> bool {
        !self.answered(s.id)
            && s.needs
                .iter()
                .all(|(stat, min)| self.stats.get(*stat) >= *min)
    }

    /// Up to `OFFERS` problems for a visit to `place`, chosen at random
    /// from those this player may meet there now.
    pub(crate) fn offers(&self, place: Place, rng: &mut Rng) -> Vec<&'static Scenario> {
        let mut pool: Vec<&'static Scenario> = scenario::ALL
            .iter()
            .filter(|s| s.place == place && self.eligible(s))
            .collect();
        let n = pool.len().min(OFFERS);
        for i in 0..n {
            let j = i + rng.below(pool.len() - i);
            pool.swap(i, j);
        }
        pool.truncate(n);
        pool
    }

    /// Whether gains of `stat` are halved now.
    pub fn set_back(&self, stat: Stat) -> bool {
        self.setbacks.iter().any(|b| b.stat == stat)
    }

    /// One activity's worth of `stat`: less the higher it already is, and
    /// half under a setback. Returns the gain made.
    pub fn train(&mut self, stat: Stat) -> i32 {
        let have = u32::from(self.stats.get(stat));
        let mut gain = (ACTIVITY * (125u32.saturating_sub(have)) + 50) / 100;
        if have >= u32::from(MAX_STAT) {
            gain = 0;
        }
        if let Some(b) = self.setbacks.iter_mut().find(|b| b.stat == stat) {
            gain /= 2;
            b.times -= 1;
        }
        self.setbacks.retain(|b| b.times > 0);
        self.stats.add(stat, gain as i32)
    }

    /// Answers `s` with its choice `choice`. `None` if it was answered
    /// before or there is no such choice.
    pub fn answer(&mut self, s: &Scenario, choice: u8) -> Option<Outcome> {
        let c = s.choices.get(usize::from(choice))?;
        if self.answered(s.id) {
            return None;
        }
        let stats = c
            .stats
            .iter()
            .map(|(stat, by)| (*stat, self.stats.add(*stat, i32::from(*by))))
            .collect();
        if let Some(b) = c.setback {
            self.setbacks.retain(|old| old.stat != b.stat);
            self.setbacks.push(b);
            self.setbacks.truncate(MAX_SETBACKS);
        }
        self.journal.push(Entry {
            scenario: s.id.to_owned(),
            choice,
        });
        Some(Outcome {
            scenario: s.id.to_owned(),
            choice,
            points: c.verdict.points(s.important),
            stats,
        })
    }

    /// What a browser sent, made safe: stats in range, setbacks short, and
    /// the journal holding known answers once each.
    pub fn sanitized(self) -> Progress {
        let cap = |v: u8| v.min(MAX_STAT);
        let mut journal: Vec<Entry> = Vec::new();
        for e in self.journal {
            if e.choice().is_some() && !journal.iter().any(|j| j.scenario == e.scenario) {
                journal.push(e);
            }
        }
        let mut setbacks: Vec<Setback> = Vec::new();
        for b in self.setbacks {
            if b.times > 0 && !setbacks.iter().any(|s| s.stat == b.stat) {
                setbacks.push(Setback {
                    times: b.times.min(scenario::MAX_SETBACK),
                    ..b
                });
            }
        }
        let mut friends: Vec<Friend> = Vec::new();
        for f in self.friends {
            if !friends.iter().any(|g| g.player == f.player) {
                friends.push(Friend {
                    name: crate::save::clean_name(&f.name),
                    points: f.points.min(MAX_FRIENDSHIP),
                    ..f
                });
            }
        }
        friends.sort_by_key(|f| std::cmp::Reverse(f.points));
        friends.truncate(MAX_FRIENDS);
        Progress {
            stats: Stats {
                body: cap(self.stats.body),
                iq: cap(self.stats.iq),
                eq: cap(self.stats.eq),
            },
            setbacks,
            journal,
            friends,
        }
    }
}

/// What each prop trains and the words for doing it. A place makes a row
/// apply only there.
pub const ACTIVITIES: &[(Prop, Option<Place>, Stat, &str)] = &[
    (Prop::Treadmill, None, Stat::Body, "Run on the treadmill"),
    (Prop::WeightBench, None, Stat::Body, "Lift weights"),
    (Prop::DumbbellRack, None, Stat::Body, "Curl dumbbells"),
    (Prop::PunchBag, None, Stat::Body, "Hit the punch bag"),
    (Prop::Mat, None, Stat::Body, "Stretch"),
    (Prop::Rug, Some(Place::Bedroom), Stat::Body, "Do push-ups"),
    (Prop::Path, None, Stat::Body, "Jog the path"),
    (Prop::Bookshelf, None, Stat::Iq, "Read a book"),
    (Prop::ReadingTable, None, Stat::Iq, "Study"),
    (Prop::Desk, Some(Place::Bedroom), Stat::Iq, "Do homework"),
    (Prop::SchoolDesk, None, Stat::Iq, "Do classwork"),
    (
        Prop::Whiteboard,
        None,
        Stat::Iq,
        "Solve a problem at the board",
    ),
    (Prop::Lockers, None, Stat::Eq, "Chat at the lockers"),
    (Prop::DanceFloor, None, Stat::Eq, "Dance"),
    (Prop::Sofa, None, Stat::Eq, "Chat with people"),
    (Prop::SnackTable, None, Stat::Eq, "Share snacks"),
    (Prop::DjBooth, None, Stat::Eq, "Pick a song"),
    (Prop::ClothesRack, None, Stat::Eq, "Shop with friends"),
    (Prop::Fountain, None, Stat::Eq, "Hang out by the fountain"),
    (
        Prop::Bench,
        Some(Place::Park),
        Stat::Eq,
        "Talk with someone",
    ),
    (Prop::Pond, None, Stat::Eq, "Feed the ducks"),
];

/// What using `prop` in `place` trains, and the words for it.
pub fn activity(prop: Prop, place: Place) -> Option<(Stat, &'static str)> {
    ACTIVITIES
        .iter()
        .find(|(p, at, ..)| *p == prop && at.is_none_or(|at| at == place))
        .map(|&(_, _, stat, verb)| (stat, verb))
}

/// The nearest prop of `site` within reach of `pos` that trains a stat,
/// skipping those in `used`: its index, the stat, and what you'd do.
pub fn activity_near(site: &Site, pos: Vec2, used: &[u8]) -> Option<(u8, Stat, &'static str)> {
    site.props
        .iter()
        .enumerate()
        .filter(|(i, _)| *i < 256 && !used.contains(&(*i as u8)))
        .filter_map(|(i, q)| {
            let (stat, verb) = activity(q.prop, site.at.place)?;
            let d = q.reach(site.center).distance(pos);
            (d <= USE_REACH).then_some((d, (i as u8, stat, verb)))
        })
        .min_by(|a, b| a.0.total_cmp(&b.0))
        .map(|(_, found)| found)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scenario::{ALL, Verdict};

    #[test]
    fn level_counts_problems_answered_not_how_well() {
        let answer_all = |verdict| {
            let mut p = Progress::default();
            for s in ALL.iter().take(2 * PER_LEVEL) {
                let i = s.choices.iter().position(|c| c.verdict == verdict).unwrap_or(0);
                p.answer(s, i as u8);
            }
            p
        };
        assert_eq!(Progress::default().level(), 1);
        assert_eq!(Progress::default().to_next_level(), PER_LEVEL);
        let (good, wrong) = (answer_all(Verdict::Good), answer_all(Verdict::Wrong));
        assert_eq!(good.level(), 3);
        assert_eq!(wrong.level(), 3);
        assert!(good.score() > wrong.score());
    }

    fn important_with_wrong() -> (&'static Scenario, u8) {
        let s = ALL
            .iter()
            .find(|s| s.important)
            .expect("an important scenario");
        let i = s
            .choices
            .iter()
            .position(|c| c.verdict == Verdict::Wrong)
            .expect("a wrong answer");
        (s, i as u8)
    }

    #[test]
    fn an_important_wrong_answer_always_costs_its_full_penalty_and_sets_back_a_stat() {
        let (s, wrong) = important_with_wrong();
        let mut p = Progress::default();
        let before = p.score();
        let out = p.answer(s, wrong).expect("answers");
        let stat_change: i32 = out.stats.iter().map(|(_, d)| d).sum();
        assert_eq!(out.points, -300);
        assert_eq!(p.score() - before, -300 + stat_change * POINTS_PER_STAT);
        let b = s.choices[usize::from(wrong)].setback.expect("a setback");
        assert!(p.set_back(b.stat));
        // The same answer from any starting point costs the same.
        let mut strong = Progress {
            stats: Stats {
                body: 90,
                iq: 90,
                eq: 90,
            },
            ..Progress::default()
        };
        assert_eq!(strong.answer(s, wrong).expect("answers").points, -300);
        // And never twice.
        assert_eq!(p.answer(s, wrong), None);
        assert_eq!(p.journal.len(), 1);
    }

    #[test]
    fn training_slows_as_a_stat_grows_halves_under_a_setback_and_stops_at_the_top() {
        let mut p = Progress::default();
        let first = p.train(Stat::Body);
        p.stats.body = 90;
        let late = p.train(Stat::Body);
        assert!(first > late && late >= 1, "{first} then {late}");
        p.stats.body = 20;
        p.setbacks.push(Setback {
            stat: Stat::Body,
            times: 2,
        });
        assert_eq!(
            p.train(Stat::Iq),
            first,
            "a setback holds back only its stat"
        );
        assert_eq!(p.train(Stat::Body), first / 2);
        assert!(p.set_back(Stat::Body));
        p.stats.body = 20;
        assert_eq!(p.train(Stat::Body), first / 2);
        assert!(!p.set_back(Stat::Body), "a setback runs out");
        p.stats.body = 20;
        assert_eq!(p.train(Stat::Body), first);
        p.stats.body = MAX_STAT;
        assert_eq!(p.train(Stat::Body), 0);
        assert_eq!(p.stats.body, MAX_STAT);
    }

    #[test]
    fn friendship_grows_to_friends_once_and_tops_out() {
        let mut p = Progress::default();
        let ben = PlayerId(7);
        assert!(!p.befriend(ben, "Ben", FRIENDS_AT - 1));
        assert!(p.befriend(ben, "Ben", 1), "crossing the line makes friends");
        assert!(!p.befriend(ben, "Benny", 200), "only once");
        let f = p.friend(ben).expect("kept");
        assert_eq!((f.name.as_str(), f.points), ("Benny", MAX_FRIENDSHIP));
        p.befriend(PlayerId(8), "Cat", 50);
        assert_eq!(p.friends[0].player, ben, "closest first");
    }

    #[test]
    fn the_score_counts_growth_and_answers() {
        let mut p = Progress::default();
        assert_eq!(p.score(), 0);
        let gain = p.train(Stat::Iq);
        assert_eq!(p.score(), gain * POINTS_PER_STAT);
    }

    #[test]
    fn a_hostile_save_comes_back_sane() {
        let (s, wrong) = important_with_wrong();
        let entry = |scenario: &str, choice| Entry {
            scenario: scenario.into(),
            choice,
        };
        let p = Progress {
            stats: Stats {
                body: 255,
                iq: 3,
                eq: 100,
            },
            setbacks: vec![
                Setback {
                    stat: Stat::Iq,
                    times: 200,
                },
                Setback {
                    stat: Stat::Iq,
                    times: 1,
                },
                Setback {
                    stat: Stat::Eq,
                    times: 0,
                },
            ],
            journal: vec![
                entry(s.id, wrong),
                entry(s.id, 0),
                entry("made_up", 0),
                entry(s.id, 99),
            ],
            friends: (0..100)
                .map(|i| Friend {
                    player: PlayerId(i % 70),
                    name: if i == 0 {
                        "\n".repeat(50)
                    } else {
                        format!("P{i}")
                    },
                    points: if i == 0 { 255 } else { 1 },
                })
                .collect(),
        }
        .sanitized();
        assert_eq!(p.friends.len(), 64);
        assert_eq!(
            (p.friends[0].name.as_str(), p.friends[0].points),
            ("Player", MAX_FRIENDSHIP)
        );
        let ids: std::collections::BTreeSet<_> = p.friends.iter().map(|f| f.player).collect();
        assert_eq!(ids.len(), 64, "each friend once");
        assert_eq!(
            p.stats,
            Stats {
                body: 100,
                iq: 3,
                eq: 100
            }
        );
        assert_eq!(
            p.setbacks,
            vec![Setback {
                stat: Stat::Iq,
                times: scenario::MAX_SETBACK
            }]
        );
        assert_eq!(p.journal, vec![entry(s.id, wrong)]);
    }

    #[test]
    fn stats_decide_what_shows_up() {
        let later = ALL
            .iter()
            .find(|s| s.needs.iter().any(|(_, min)| *min > START))
            .expect("a scenario waiting on stats");
        let beginner = Progress::default();
        let grown = Progress {
            stats: Stats {
                body: 100,
                iq: 100,
                eq: 100,
            },
            ..Progress::default()
        };
        assert!(!beginner.eligible(later));
        assert!(grown.eligible(later));
    }
}
