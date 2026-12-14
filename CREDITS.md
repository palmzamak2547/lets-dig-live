# Credits for Let's Dig

**Let's Dig is an unofficial hackathon entry.** The KUB Chain robot and the ElevenLabs creature belong to their respective brands. Kubit and Echo are the team's names for them in this game. All marks remain with their owners. No endorsement or permission to reuse the mascots separately is implied.

ทีมสร้าง Let's Dig ขึ้นเพื่อร่วมงานแฮกกาธอน เกมนี้ไม่ใช่ผลงานอย่างเป็นทางการของ KUB Chain หรือ ElevenLabs ชื่อ Kubit และ Echo เป็นชื่อที่ทีมตั้งให้มาสคอตในเกม สิทธิ์ในมาสคอตและเครื่องหมายการค้ายังคงเป็นของแต่ละแบรนด์

## Art and animation

The team supplied four references in [assets/mascots](assets/mascots/). The models are Meshy exports. The sprite sheets guide poses and expressions.

| Character | Supplied files | In the game |
| --- | --- | --- |
| Kubit from KUB Chain | `kubit.glb`, `kubit-sprite-sheet.png` | Optimized rig with corrected weights, the original chest mark, a live screen and a helmet lamp |
| Echo from ElevenLabs | `echo.glb`, `echo-sprite-sheet.png` | The animated rig drives [a separate costume](src/world/heroes.ts) with shell fur and glass discs that respond to sound. The [turntable](turntable.html) also shows the full skinned model. |

[Model processing](scripts/animation/geometry.ts) uses glTF Transform and Sharp. The game authors created the mine, foundry, lighting, tools and effects in [world code](src/world/). The [interface artwork](src/ui/symbols.ts), [pick icon](public/mark.svg) and [collectible illustrations](contracts/HallOfEchoes.sol) are original to this entry.

The [motion pipeline](docs/MOTION.md) retargets nine animation clips from [Universal Animation Library, Standard](https://quaternius.com/packs/universalanimationlibrary.html) by Quaternius, distributed by [the creator on OpenGameArt](https://opengameart.org/content/universal-animation-library) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The [offline subset](assets/motion/) includes the source skeleton, selected tracks and the pack's licence. The team authored the additional poses, tool timing and contact corrections. The CC0 dedication applies to Quaternius's motion data only.

## Sound and speech

The [166-clip bank](public/audio/manifest.json) was made for this game using ElevenLabs. It contains eight music beds, four ambiences, 33 effects, three interface sounds and [59 scripts in each of Thai and English](src/core/lines.ts). Voice Design created `letsdig-echo`, `letsdig-kubit`, `letsdig-spirit` and `letsdig-bronze`. The manifest records each prompt, model, transcription and asset hash. The team’s [mastering code](scripts/bake/master.ts) and FFmpeg prepare the samples. The [Web Audio mixer](src/audio/) arranges them during play. The project includes no API credentials, voice IDs or Windows voice data.

## Type and software

The self-hosted Thai and Latin subsets come from Fontsource 5.3.1. The Chakra Petch WOFF2 files correct the invalid zero maxZones field for Firefox. All 386 glyphs, advances and positioning tables are unchanged. Each family ships with its SIL Open Font License 1.1.

| Family | Files in [public/fonts](public/fonts/) | Copyright and license |
| --- | --- | --- |
| Chakra Petch | `chakra-{thai,latin}-700.woff2` | [© 2018 The Chakra Petch Project Authors](public/fonts/CHAKRA-LICENSE.txt) |
| IBM Plex Sans Thai | `ibm-{thai,latin}-{500,600,700}.woff2` | [© 2019 IBM Corp.](public/fonts/IBM-PLEX-LICENSE.txt) |

The [optional Echo companion](docs/AGENT.md) uses the ElevenLabs JavaScript client and LiveKit for WebRTC. The accompanying notices include their MIT, Apache 2.0, BSD-3-Clause and 0BSD software terms.

[Third-party notices](public/THIRD-PARTY-NOTICES.txt) include the MIT notices for Three.js, QR generation, guest signing, the browser build helpers, OpenZeppelin Contracts and server libraries, plus the ISC notice for the Earcut code in Three.js. Keep the notices and both font licenses with the build. Software licenses apply to their respective components only.
