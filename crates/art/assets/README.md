# Assets

The people and animals LifeSim installs into lightrender (`crates/art`).
Native builds embed them; the web client fetches them. `build.rs` picks
the people: an `elves.bin` first, which LifeSim never has, else
`figures.bin`. lightrender's `figure` module describes the byte layout.

## figures.bin

The people: a man and a woman, all of it the work of Quaternius
(<https://quaternius.com>), released under CC0 1.0 (public domain), so it
is committed. It is format version 4: one mesh per body, each vertex
carrying its part.

- **Clips.** Universal Animation Library (Standard): Idle_Loop, Walk_Loop,
  Jog_Fwd_Loop, Sprint_Loop, Jump_Loop, Swim_Idle_Loop, and Swim_Fwd_Loop,
  sampled at 30 Hz. The root-motion (`_RM`) file gives how far each loop
  travels.
- **Bodies.** Universal Base Characters (Standard): Superhero_Male and
  Superhero_Female, each with its eyes and brows, and three hairstyles from
  the kit's "Rigged to Head Bone" set moved onto the body's bind pose.
  The man has SimpleParted, Buzzed, and Long; the woman Long, Buns, and
  BuzzedFemale.

The kit has no clothes. The shader paints them over the body instead,
from each vertex's part code (`figure::part`) and the figure's `Paint`:
top, bottoms, and shoes end at lines measured along the bind pose's
joints, so one mesh serves every style and build. Build thickens the torso
and limbs across their bones when the skeleton is posed.

The kit's bodies are grown superheroes. The bake smooths the skin of the
trunk and limbs (not the face, hands, or feet) so the sculpted muscle is
gone and a teenager's body is left (`lean` in the bake). The client then
gives everyone a slightly bigger head and narrower shoulders
(`Paint::head`, `Paint::shoulders`).

Each body has one 2048 x 2048 atlas: its light skin texture (1536 x 1536),
then the two hair textures and the eyes, each 512 x 512 and laid 2 x 2,
because their meshes' coordinates run past 1. Skin and hair are made grey
there, scaled so their mean linear brightness is `DYE_LUMA`, for the
shader to tint. The skin is scaled per channel, so lips and cheeks keep
their warmth under every tone.

`scripts/fetch-figures.sh` downloads the two packs from itch.io (the free
Standard tiers), checks them against pinned hashes, caches them in
`~/lightglts/quaternius`, and runs the bake:

```sh
cargo run --release -p art --example bake_figures -- \
    "Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb" \
    "Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard_RM.glb" \
    "Universal Base Characters[Standard]" \
    crates/art/assets/figures.bin
```

To check the figures, render the avatar maker's contact sheet, from the
front and, with a second argument of 3.14, from behind:

```sh
cargo run --release -p client --example avatars -- target/avatars.png
```

## beasts.bin

The animals hiders become in the forest: a deer, a stag, a fox, and a
wolf, from Quaternius's Ultimate Animated Animal Pack
(<https://quaternius.com/packs/ultimateanimatedanimals.html>), released
under CC0 1.0 (public domain), so it is committed. Each animal keeps its
own skeleton and plays its own Idle, Walk, Gallop, and Gallop_Jump clips.
Each material's flat colour becomes one cell of a small palette texture,
with no dye mask. The bake turns each to face +Z with its feet on the
ground and scales it to a set height. It measures how far each loop
travels by how fast a planted hoof slides back.

They were baked in lightandexplore, whose `scripts/fetch-animals.sh`
downloads the four GLBs from poly.pizza and bakes them again.
