//! Ids, bodies, inputs, looks, and everything a snapshot carries.

use serde::{Deserialize, Serialize};

use crate::geom::{Vec2, finite};
use crate::place::Where;

pub const TICK_HZ: u32 = 20;

/// One socket. The shell numbers them.
#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct ConnId(pub u64);

/// Anyone in the room who moves: a player or a townsperson.
#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct ActorId(pub u32);

#[derive(
    Copy, Clone, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize,
)]
pub struct Tick(pub u32);

/// A person across rooms and visits: the browser picks it once, at random,
/// and keeps it. Friendships are kept by it. It is not a secret and proves
/// nothing: everyone in a room sees everyone's.
#[derive(
    Copy, Clone, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize,
)]
pub struct PlayerId(pub u64);

/// Something said in a few words, from a fixed list.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Phrase {
    Hi,
    FollowMe,
    WaitForMe,
    GoodCall,
    Nice,
    Thanks,
    Yes,
    No,
    Bye,
}

impl Phrase {
    pub const ALL: [Phrase; 9] = [
        Phrase::Hi,
        Phrase::FollowMe,
        Phrase::WaitForMe,
        Phrase::GoodCall,
        Phrase::Nice,
        Phrase::Thanks,
        Phrase::Yes,
        Phrase::No,
        Phrase::Bye,
    ];

    pub fn text(self) -> &'static str {
        match self {
            Phrase::Hi => "Hi!",
            Phrase::FollowMe => "Follow me!",
            Phrase::WaitForMe => "Wait for me!",
            Phrase::GoodCall => "Good call!",
            Phrase::Nice => "Nice!",
            Phrase::Thanks => "Thanks!",
            Phrase::Yes => "Yes",
            Phrase::No => "No",
            Phrase::Bye => "Bye!",
        }
    }
}

/// Something done with the whole body.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Emote {
    Wave,
    HighFive,
    Dance,
    Cheer,
}

impl Emote {
    pub const ALL: [Emote; 4] = [Emote::Wave, Emote::HighFive, Emote::Dance, Emote::Cheer];

    pub fn name(self) -> &'static str {
        match self {
            Emote::Wave => "Wave",
            Emote::HighFive => "High five",
            Emote::Dance => "Dance",
            Emote::Cheer => "Cheer",
        }
    }

    pub fn icon(self) -> &'static str {
        match self {
            Emote::Wave => "👋",
            Emote::HighFive => "🙌",
            Emote::Dance => "💃",
            Emote::Cheer => "🎉",
        }
    }
}

/// A phrase or an emote: all anyone can say to anyone.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Expression {
    Say(Phrase),
    Emote(Emote),
}

/// Where an actor stands and the way it faces.
#[derive(Copy, Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Body {
    pub pos: Vec2,
    #[serde(deserialize_with = "finite")]
    pub yaw: f32,
    /// Height of the feet over the floor.
    #[serde(deserialize_with = "finite")]
    pub z: f32,
    /// Rising speed, metres per second; 0 on the floor.
    #[serde(deserialize_with = "finite")]
    pub vz: f32,
}

/// One tick of a player's intent.
#[derive(Copy, Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Input {
    pub tick: Tick,
    /// `x` forward, `y` strafe right, each in [-1, 1].
    pub mv: Vec2,
    #[serde(deserialize_with = "finite")]
    pub yaw: f32,
    /// Jump, if standing.
    pub jump: bool,
}

impl Input {
    /// Movement no longer than 1 and a yaw in [0, 2π).
    pub fn clamped(self) -> Input {
        let len = self.mv.length();
        let mv = if len > 1.0 {
            self.mv * (1.0 / len)
        } else {
            self.mv
        };
        Input {
            mv,
            yaw: self.yaw.rem_euclid(std::f32::consts::TAU),
            ..self
        }
    }
}

/// How someone is built.
#[derive(Copy, Clone, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Build {
    Slim,
    #[default]
    Average,
    Athletic,
    Heavy,
}

impl Build {
    pub const ALL: [Build; 4] = [Build::Slim, Build::Average, Build::Athletic, Build::Heavy];
}

/// The kind of clothes someone wears.
#[derive(Copy, Clone, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Style {
    #[default]
    Casual,
    Sporty,
    Street,
    Preppy,
}

impl Style {
    pub const ALL: [Style; 4] = [Style::Casual, Style::Sporty, Style::Street, Style::Preppy];
}

/// How many skin tones, hair colours, and clothes colours a look picks
/// from. The client holds the colours themselves.
pub const SKIN_TONES: u8 = 8;
pub const HAIR_COLORS: u8 = 8;
pub const CLOTH_COLORS: u8 = 10;
/// How many hairstyles each of a boy and a girl picks from.
pub const HAIRDOS: u8 = 3;

/// What a person looks like: a player's, from the avatar maker, or a
/// townsperson's.
#[derive(Copy, Clone, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(default)]
pub struct Look {
    pub female: bool,
    pub skin: u8,
    pub hair: u8,
    pub hairdo: u8,
    pub build: Build,
    pub style: Style,
    pub top: u8,
    pub bottom: u8,
}

impl Look {
    /// Every index held to its palette.
    pub fn sanitized(self) -> Look {
        Look {
            skin: self.skin % SKIN_TONES,
            hair: self.hair % HAIR_COLORS,
            hairdo: self.hairdo % HAIRDOS,
            top: self.top % CLOTH_COLORS,
            bottom: self.bottom % CLOTH_COLORS,
            ..self
        }
    }
}

/// Whether an actor is a person someone plays.
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Kind {
    Player,
    Townsperson,
}

/// One actor as a snapshot shows it.
#[derive(Copy, Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ActorState {
    pub id: ActorId,
    pub kind: Kind,
    pub look: Look,
    pub at: Where,
    pub body: Body,
}

/// One player in the room's roster.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Member {
    pub id: ActorId,
    pub player: PlayerId,
    pub name: String,
    pub at: Where,
    pub online: bool,
}
