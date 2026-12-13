# Let's Dig · Credits

**Let's Dig is an unofficial hackathon entry.** The KUB Chain robot and the ElevenLabs creature belong to their respective brands. Kubit and Echo are the team's names for them in this game. All marks remain with their owners. No endorsement or permission to reuse the mascots separately is implied.

ทีมสร้าง Let's Dig ขึ้นเพื่อร่วมงานแฮกกาธอน เกมนี้ไม่ใช่ผลงานอย่างเป็นทางการของ KUB Chain หรือ ElevenLabs ชื่อ Kubit และ Echo เป็นชื่อที่ทีมตั้งให้มาสคอตในเกม สิทธิ์ในมาสคอตและเครื่องหมายการค้ายังคงเป็นของแต่ละแบรนด์

## Art and animation

The team supplied four references in [assets/mascots](assets/mascots/). The models are Meshy exports. The sprite sheets guide poses and expressions.

| Character | Supplied files | In the game |
| --- | --- | --- |
| Kubit · KUB Chain | `kubit.glb`, `kubit-sprite-sheet.png` | [Optimized rig](public/models/kubit.glb) with corrected weights, the original chest mark, a live screen and a helmet lamp |
| Echo · ElevenLabs | `echo.glb`, `echo-sprite-sheet.png` | [Procedural character](src/world/heroes.ts) with fur and separate glass discs that respond to sound. The [optimized rig](public/models/echo.glb) remains available as a reference. |

[Model processing](scripts/mascots.ts) uses glTF Transform and Sharp. The game authors created the animation, mine, foundry, lighting, tools and effects in [world code](src/world/). The [interface artwork](src/ui/symbols.ts), [pick icon](public/mark.svg) and [collectible illustrations](contracts/HallOfEchoes.sol) are original to this entry.

## Sound and speech

The [initial 82-clip bank](public/audio/manifest.json) comes from [original synthesis](scripts/sound/synth.ts). It contains four musical beds, two ambiences, 21 effects, three interface sounds and 52 wordless cues for [26 lines in Thai and English](src/core/lines.ts). The [Web Audio mixer](src/audio/) arranges them during play. FFmpeg handles local mastering. The initial bake used **0 ElevenLabs credits** and includes no provider audio.

On Windows the [local speech helper](scripts/sound/local.ts) can read the script using installed voices. Rehearsals used Microsoft Pattara, Mark, Zira and David. Voice data and cached Windows speech stay on the host. For a later provider bake, check the [audio guide](docs/AUDIO.md) and each clip's source in the manifest.

## Type and software

The self-hosted WOFF2 files are unchanged Thai and Latin subsets from Fontsource 5.3.1. Each family ships with its SIL Open Font License 1.1.

| Family | Files in [public/fonts](public/fonts/) | Copyright and license |
| --- | --- | --- |
| Chakra Petch | `chakra-{thai,latin}-700.woff2` | [© 2018 The Chakra Petch Project Authors](public/fonts/CHAKRA-LICENSE.txt) |
| IBM Plex Sans Thai | `ibm-{thai,latin}-{500,600,700}.woff2` | [© 2019 IBM Corp.](public/fonts/IBM-PLEX-LICENSE.txt) |

The [optional Echo companion](docs/AGENT.md) uses the ElevenLabs JavaScript client and LiveKit for WebRTC. The accompanying notices include their MIT, Apache 2.0, BSD-3-Clause and 0BSD software terms.

[Third-party notices](public/THIRD-PARTY-NOTICES.txt) include the MIT notices for Three.js, QR generation, guest signing, the browser build helpers, OpenZeppelin Contracts and server libraries, plus the ISC notice for the Earcut code in Three.js. Keep the notices and both font licenses with the build. Software licenses apply to their respective components only.
