//! The game's speakers: `client::sound` cues and `client::music` bars,
//! played through lightaudio's mixer, with sound and music switched apart.

use client::music::{self, Mood};
use client::sound::Cue;
use lightaudio::web::Mixer;

#[derive(Debug)]
pub struct Audio {
    mixer: Mixer,
}

impl Audio {
    pub fn new() -> Audio {
        Audio {
            mixer: Mixer::new("lifesim"),
        }
    }

    /// Starts or resumes the context. Call from a user gesture.
    pub fn wake(&mut self) {
        self.mixer.wake();
    }

    pub fn sound_on(&self) -> bool {
        self.mixer.sound_on()
    }

    pub fn music_on(&self) -> bool {
        self.mixer.music_on()
    }

    pub fn set_sound(&mut self, on: bool) {
        self.mixer.set_sound(on);
    }

    pub fn set_music(&mut self, on: bool) {
        self.mixer.set_music(on);
    }

    pub fn play(&self, cue: Cue) {
        self.mixer.play(cue.patch(), 1.0);
    }

    /// Keeps the music scheduled ahead in `mood`; call every tick.
    pub fn music(&mut self, mood: Mood) {
        self.mixer.music(mood.bpm(), |bar| music::bar(mood, bar));
    }
}
