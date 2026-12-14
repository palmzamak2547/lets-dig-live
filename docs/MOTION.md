# Character motion

Run `npm run motion` from the project root after `npm ci` with Node 24. It works offline and uses the two team exports in [assets/mascots](../assets/mascots/) and the small licensed [motion subset](../assets/motion/). Development, stage, build and test scripts run the same check automatically. The older `npm run mascots` command forwards to it.

The baker writes three files to `public/models/`. The two full, skinned GLBs contain 27 named clips each. `echo-motion.glb` keeps the same armature and tracks as `echo.glb` while omitting the mesh and textures. In game, Echo’s arms, feet and shell fur follow that skeleton. Its lenses remain independent so they can react to sound. Kubit uses the skinned mesh with the original emblem, a programmable face and a lamp.

## Review one action

Open `/turntable.html` on the running local server. Choose either performer or both. Drag the stage or press the left and right arrows to rotate. Use Space to play or pause, comma and full stop for steps of one sixtieth of a second, and **Contact** to jump to the marked event. The action list works with the up and down arrows. A non-looping action stops on the last pose. Reduced motion starts paused.

**Baked rig** shows the embedded animation before the game adds costumes, screens, tools and live contact constraints. The team’s original Echo is a single welded surface. Its discs flex with the upper body. The separate glass discs in the game stay rigid.

To share a precise view, use a path such as `/turntable.html?lang=en&actor=kubit&clip=strikeHammer&time=0.54&angle=90`. Time is a fraction of the action. A time in the URL pauses playback. Add `&view=rig` for the embedded animation.

## Replace a take

1. Clear the rights for the new motion. Export a self-contained GLB with a standing humanoid, +Y up, +Z forward. Keep node scales uniform and constant. Use a pelvis with two legs and a central spine. The chest branches into two arms and a neck or head. Each leg descends through thigh, knee and ankle. Each arm has an optional clavicle, then upper arm, elbow and wrist. Avoid extra twist or helper joints along these chains.
2. Create `assets/motion/inbox/` and name the file after an existing state, for example `walk.glb`. Use one take, or name the chosen animation `walk`. The importer samples joint rotations and translations from glTF step, linear or cubic tracks. Scale animation, morphs, cameras, materials and source meshes are excluded from motion transfer.
3. Run `npm run motion`. Review both performers in the turntable and run `node --import tsx --test tests/animation/*.test.ts`. Remove the override and bake again to restore the standard take. Use `npm run motion -- --out work/preview` for isolated output.

The clip names are case sensitive. Existing state durations and events stay fixed so a replacement can be made without changing the game clock.

| Family | File stems |
| --- | --- |
| Breathing and travel | `idle`, `look`, `walk`, `run`, `turnLeft`, `turnRight`, `start`, `stop` |
| Work | `swingPick`, `strikePick`, `swingDrill`, `strikeDrill`, `swingHammer`, `strikeHammer` |
| Reactions | `hit`, `climb`, `fall`, `land`, `carry`, `tired`, `cheer`, `dizzy`, `knockout` |
| Echo | `dig`, `hop`, `wave`, `shop` |

## How the bake works

[The retargeter](../scripts/animation/retarget.ts) finds the pelvis and chest branches by topology and position. Joint names may differ. It transfers world-space changes from each source bind orientation to the target bind orientation, then scales reaches and hip movement to the shorter limbs. A two-link solve lowers the pelvis and places wrists and boots. The library supplies nine takes. Additional [key poses](../scripts/animation/poses.ts) use shape-preserving cubic curves for the two silhouettes, lead and follow, recoil and contact.

[Action timing](../src/world/motion/actions.ts) defines the normalized event fractions. The bake samples at 36 Hz or 60 Hz, adds exact event times, closes loops and reduces keys within a rotation and translation tolerance. Playback interpolates at display cadence. [The player](../src/world/motion/player.ts) blends the outgoing pose and velocity into a new action while the gait clock persists. World-space IK pins a planted boot and puts the other glove on the tool. The game supplies the contact clock, facing, air, bag weight and focus.

Kubit passes the shaft across the front of the suit when turning. A new strike can shorten this handover to meet the impact clock. Rapid moves across a full tile use a short bounding step. Echo’s dig brings both mittens to the shaft, while side swings use one hand. The turntable uses the full clip durations so the team can inspect the anticipations that gameplay compresses.

Cached records live under `work/animation/`. The command hashes inputs, code and output bytes, reuses unchanged mesh textures, and replaces individual files atomically. A missing output, cache record or changed digest causes regeneration. The generated GLBs can be rebuilt from a checkout.

## Motion provenance

Quaternius, [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html), Standard pack. The [artist’s OpenGameArt release](https://opengameart.org/content/universal-animation-library) and the [included licence](../assets/motion/CC0-Quaternius.txt) specify [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/legalcode.en). No account or service key is required. The licence covers the library motion only. See [Credits](../CREDITS.md) for mascot ownership.

Retained takes are `Idle_Loop`, `Idle_Talking_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Crouch_Fwd_Loop`, `Hit_Chest`, `Jump_Loop`, `Jump_Land` and `Interact`. Only skeleton data and reduced tracks are included. The source does not establish that the actions were captured from a performer.

For an independent provenance check, extract `Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb` from the [original archive](https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip). Run `node --import tsx scripts/animation/extract.ts "path/to/AnimationLibrary_Godot_Standard.glb" work/source-check`. The extractor pins the original GLB digest.

| Input | SHA-256 |
| --- | --- |
| Archive | `18ff1a7215f4852b320203e8aaf02a1578b5c8eef9027fbaedfcedc7b85a3ac2` |
| Original GLB | `1b7bf67866360665426bb99e4c71bd619f19b408453c24e30f0c3071601eee5c` |
| Included 118,656-byte subset | `952fb7713a78c9ac1d14d9e471ed4cc1f66900279affcfb17a3a7bfe67561b29` |
