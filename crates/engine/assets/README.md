# Assets

The build embeds `figures.bin` (`crates/engine/build.rs` decides; it would
take an `elves.bin` first, which LifeSim never has).
`crates/engine/src/figure.rs` describes the byte layout.

## figures.bin

The people: a man and a woman, all of it the work of Quaternius
(<https://quaternius.com>), released under CC0 1.0 (public domain), so it
is committed. It is format version 2, one mesh per body.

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
`target/quaternius`, and runs the bake:

```sh
cargo run --release -p engine --example bake_figures -- \
    "Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb" \
    "Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard_RM.glb" \
    "Universal Base Characters[Standard]" \
    crates/engine/assets/figures.bin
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

## props.bin

The scenery models. A bush with and without flowers, three rocks, and a
mushroom, a fern, clover, and a plant for the forest floor are from
Quaternius's Stylized Nature MegaKit
(<https://poly.pizza/bundle/Stylized-Nature-MegaKit-T34GZFA0fm>), released
under CC0 1.0 (public domain), so it is committed. Each model keeps its own
mesh in metres; every base colour texture becomes one 512 x 512 layer of a
shared texture array, its alpha cutting the leaves out. The models' grey
vertex colours, baked shade, are kept per vertex. `crates/engine/src/model.rs`
describes the byte layout.

The trees, the clump of grass, the stump, and the fallen log are not from
the kit: the bake grows them, and paints their layers itself (bark, birch
bark, a cluster of leaves, a spray of needles, grass blades, and end
grain; `examples/bake_props/`), so they are ours, under the repository's
licence. Each tree is three variants of a birch, a broadleaf, and a spruce,
grown from a seed: wood as tapered tubes, and leaves as cards, three
crossed through one another to a cluster or laid along a spruce's boughs.
`cargo run --release -p engine --example trees -- out.png` shows them.

Drawn by the hundred underfoot, the kit's models are dense for their size,
so the bake simplifies the bushes, the mushroom, the fern, and the clover
to a triangle budget each (`~N` in the script), each texture layer to its
share so the bush keeps its flowers. Each tree also has a far twin, grown
from the same seed with only the trunk and first boughs as wood and one
bigger cluster of leaves where three would be, a quarter of the
triangles: the renderer draws it past 35 m and in the wider shadow maps.

`scripts/fetch-nature.sh` downloads the GLBs from poly.pizza, checks them
against pinned hashes, and bakes them again (`examples/bake_props/`).

## packs/

Each leg of the road can bring creatures of its own. Their bodies come in
packs, not in the build: the client fetches a leg's pack as the leg comes
near and drops it again once the leg has been left behind a while
(`crates/client/src/packs.rs`). Trunk copies this directory into `dist/packs`.

A pack is "LSPK", a u8 count, then per body its `engine::figure::Character`
name (u8 length, then the bytes), a u32 length, and an LSFG file of its own
skeleton, clips, and body, as in `beasts.bin`.

- **spider-cave.bin**: `Spider`, Quaternius's Spider
  (<https://poly.pizza/m/yRYJiAJyiM>), released under CC0 1.0 (public
  domain), so it is committed. Its front and back leg tips stand for feet,
  and its walk serves for the gallop too. Baked 1.1 m tall; the game
  scales it for spiderlings and the brood mother.

lightandexplore's `scripts/fetch-packs.sh` downloads the models, checks them against pinned
hashes, and bakes the packs again. Neither script nor the animals' bake
modes came across from lightandexplore: these files are kept as they were
baked there.
