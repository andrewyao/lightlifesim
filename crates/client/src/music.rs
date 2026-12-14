//! Calm, cheerful background music: a bar at a time, its notes drawn
//! deterministically from the bar's index, softer at home than out.

use game::Place;
use lightaudio::music::{BEATS_PER_BAR, MAJOR, Note, Voice};

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum Mood {
    /// In your bedroom.
    Home,
    /// Out in town, or on the way.
    Out,
}

impl Mood {
    pub fn of(place: Place, travelling: bool) -> Mood {
        if place == Place::Bedroom && !travelling {
            Mood::Home
        } else {
            Mood::Out
        }
    }

    fn style(self) -> &'static Style {
        match self {
            Mood::Home => &HOME,
            Mood::Out => &OUT,
        }
    }

    pub fn bpm(self) -> f32 {
        self.style().bpm
    }
}

/// How one mood plays: a major five-note scale over `root`, a chord per bar
/// cycling through `chords` (scale degrees), a melody that plays each
/// eighth with probability `density`, and bass on `bass_beats`.
#[derive(Debug)]
struct Style {
    bpm: f32,
    root: u8,
    chords: [u8; 4],
    density: f32,
    bass_beats: &'static [f32],
}

const HOME: Style = Style {
    bpm: 76.0,
    root: 60,
    chords: [0, 3, 4, 0],
    density: 0.25,
    bass_beats: &[0.0],
};
const OUT: Style = Style {
    bpm: 96.0,
    root: 62,
    chords: [0, 4, 3, 1],
    density: 0.4,
    bass_beats: &[0.0, 2.0],
};

const PAD_GAIN: f32 = 0.04;
const PLUCK_GAIN: f32 = 0.05;
const BASS_GAIN: f32 = 0.06;

/// A small integer hash, so a bar's notes follow from its index alone.
fn hash(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^ (x >> 16)
}

impl Style {
    /// The midi note `degree` steps up the scale from the root.
    fn degree(&self, degree: u8) -> u8 {
        self.root + MAJOR[usize::from(degree % 5)] + 12 * (degree / 5)
    }
}

/// The notes of bar `index` in `mood`, each starting within the bar.
pub fn bar(mood: Mood, index: u32) -> Vec<Note> {
    let s = mood.style();
    let chord = s.chords[index as usize % s.chords.len()];
    let mut notes: Vec<Note> = [0, 2, 4]
        .into_iter()
        .map(|step| Note {
            at_beat: 0.0,
            beats: BEATS_PER_BAR,
            midi: s.degree(chord + step),
            voice: Voice::Pad,
            gain: PAD_GAIN,
        })
        .collect();
    notes.extend(s.bass_beats.iter().map(|&at_beat| Note {
        at_beat,
        beats: 0.5,
        midi: s.degree(chord) - 12,
        voice: Voice::Bass,
        gain: BASS_GAIN,
    }));
    let seed = hash(index.wrapping_mul(31).wrapping_add(mood as u32));
    for eighth in 0..8u8 {
        let h = hash(seed ^ u32::from(eighth));
        if (h % 1000) as f32 / 1000.0 < s.density {
            notes.push(Note {
                at_beat: f32::from(eighth) * 0.5,
                beats: 0.5,
                midi: s.degree(chord + 5 + ((h >> 10) % 5) as u8),
                voice: Voice::Pluck,
                gain: PLUCK_GAIN,
            });
        }
    }
    notes
}

#[cfg(test)]
mod tests {
    use super::*;

    const ALL: [Mood; 2] = [Mood::Home, Mood::Out];

    #[test]
    fn home_is_your_bedroom_and_everywhere_else_or_the_street_is_out() {
        assert_eq!(Mood::of(Place::Bedroom, false), Mood::Home);
        assert_eq!(Mood::of(Place::Bedroom, true), Mood::Out);
        assert_eq!(Mood::of(Place::Park, false), Mood::Out);
        assert!(Mood::Home.bpm() < Mood::Out.bpm());
    }

    #[test]
    fn a_bar_is_the_same_every_time_and_the_melody_moves() {
        for mood in ALL {
            for i in 0..16 {
                assert_eq!(bar(mood, i), bar(mood, i));
            }
            let melody = |i| {
                bar(mood, i)
                    .into_iter()
                    .filter(|n| n.voice == Voice::Pluck)
                    .collect::<Vec<_>>()
            };
            assert!((0..8).any(|i| melody(i) != melody(i + 1)), "{mood:?}");
        }
    }

    #[test]
    fn every_note_starts_in_its_bar_quietly_in_a_playable_range() {
        for mood in ALL {
            for i in 0..64 {
                for n in bar(mood, i) {
                    assert!((0.0..BEATS_PER_BAR).contains(&n.at_beat));
                    assert!(n.at_beat + n.beats <= BEATS_PER_BAR);
                    assert!((28..=96).contains(&n.midi));
                    assert!(n.gain > 0.0 && n.gain <= 0.1, "quiet under the cues");
                }
            }
        }
    }
}
