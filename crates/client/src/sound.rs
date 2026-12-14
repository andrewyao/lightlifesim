//! What the player hears: a cue for each moment worth a sound, and each
//! cue's sound as a table of tones lightaudio synthesizes.

use game::Event;
use game::scenario::{self, Verdict};
use lightaudio::{Tone, Wave, tone};

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum Cue {
    /// You answered a problem well.
    Good,
    Okay,
    Wrong,
    /// You got somewhere.
    Arrive,
    /// A stat went up.
    Trained,
    /// A button pressed: Next, or a door opening.
    Tap,
}

use Wave::{Noise, Sine, Square, Triangle};

const GOOD: &[Tone] = &[
    tone(Triangle, 523.0, 523.0, 0.0, 0.14, 0.18),
    tone(Triangle, 659.0, 659.0, 0.1, 0.14, 0.18),
    tone(Triangle, 784.0, 784.0, 0.2, 0.14, 0.18),
    tone(Triangle, 1047.0, 1047.0, 0.3, 0.5, 0.2),
    tone(Sine, 262.0, 262.0, 0.3, 0.6, 0.16),
];
const OKAY: &[Tone] = &[
    tone(Triangle, 523.0, 523.0, 0.0, 0.18, 0.16),
    tone(Triangle, 587.0, 587.0, 0.14, 0.35, 0.16),
];
const WRONG: &[Tone] = &[
    tone(Triangle, 392.0, 370.0, 0.0, 0.22, 0.18).lowpass(1800.0),
    tone(Triangle, 311.0, 294.0, 0.2, 0.45, 0.18).lowpass(1400.0),
];
const ARRIVE: &[Tone] = &[
    tone(Sine, 659.0, 659.0, 0.0, 0.3, 0.12),
    tone(Sine, 988.0, 988.0, 0.12, 0.5, 0.1),
];
const TRAINED: &[Tone] = &[
    tone(Square, 660.0, 990.0, 0.0, 0.12, 0.06).lowpass(2400.0),
    tone(Sine, 1320.0, 1320.0, 0.08, 0.25, 0.1),
];
const TAP: &[Tone] = &[
    tone(Noise, 0.0, 0.0, 0.0, 0.03, 0.08).lowpass(3000.0),
    tone(Sine, 880.0, 660.0, 0.0, 0.08, 0.1),
];

impl Cue {
    pub const ALL: [Cue; 6] = [
        Cue::Good,
        Cue::Okay,
        Cue::Wrong,
        Cue::Arrive,
        Cue::Trained,
        Cue::Tap,
    ];

    pub fn patch(self) -> &'static [Tone] {
        match self {
            Cue::Good => GOOD,
            Cue::Okay => OKAY,
            Cue::Wrong => WRONG,
            Cue::Arrive => ARRIVE,
            Cue::Trained => TRAINED,
            Cue::Tap => TAP,
        }
    }
}

/// The cue for something the room said, if it makes a sound.
pub fn event(e: &Event) -> Option<Cue> {
    match e {
        Event::Answered(o) => {
            let choice = scenario::by_id(&o.scenario)?
                .choices
                .get(usize::from(o.choice))?;
            Some(match choice.verdict {
                Verdict::Good => Cue::Good,
                Verdict::Okay => Cue::Okay,
                Verdict::Wrong => Cue::Wrong,
            })
        }
        Event::Arrived(_) => Some(Cue::Arrive),
        Event::Trained { gain, .. } if *gain > 0 => Some(Cue::Trained),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use game::{Outcome, Place, Stat};

    use super::*;

    #[test]
    fn an_answer_sounds_like_its_verdict() {
        for s in scenario::ALL {
            for (i, c) in s.choices.iter().enumerate() {
                let heard = event(&Event::Answered(Outcome {
                    scenario: s.id.into(),
                    choice: i as u8,
                    points: 0,
                    stats: Vec::new(),
                }));
                let want = match c.verdict {
                    Verdict::Good => Cue::Good,
                    Verdict::Okay => Cue::Okay,
                    Verdict::Wrong => Cue::Wrong,
                };
                assert_eq!(heard, Some(want), "{} {i}", s.id);
            }
        }
    }

    #[test]
    fn arriving_and_gaining_sound_and_gaining_nothing_does_not() {
        assert_eq!(event(&Event::Arrived(Place::Gym)), Some(Cue::Arrive));
        let trained = |gain| Event::Trained {
            stat: Stat::Body,
            gain,
        };
        assert_eq!(event(&trained(2)), Some(Cue::Trained));
        assert_eq!(event(&trained(0)), None);
    }

    #[test]
    fn every_patch_makes_a_sound() {
        for c in Cue::ALL {
            assert!(!c.patch().is_empty(), "{c:?}");
            for t in c.patch() {
                assert!(
                    t.gain > 0.0 && t.gain <= 0.5 && t.dur_s > t.attack_s,
                    "{c:?}"
                );
                assert!(t.wave == Wave::Noise || t.from_hz > 0.0 && t.to_hz > 0.0);
            }
        }
    }
}
