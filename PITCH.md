# Let's Dig โดยทีม Tipjai

## รอบสาธิต 90 วินาที

เปิด [รอบที่ทีมบันทึกบน KUB](https://lets-dig.palmzamak2547.workers.dev/?song=k37894262-s481659466-u&duet=0xf0451bbc7dbbdd8881fe3f0ff7e30215351d4f533cf8153c127bc4c86c0c8b18&lang=th) กับ [ธุรกรรมใน KUB Scan](https://kubscan.com/tx/0xf0451bbc7dbbdd8881fe3f0ff7e30215351d4f533cf8153c127bc4c86c0c8b18) คนละแท็บ ตรวจด้วย `npm run verify:project -- --live` ก่อนเริ่ม

1. **0 ถึง 8 วินาที เปิดเรื่อง** “ทุกเย็นผมเคาะท่อสามที แม่จะเคาะตอบสองที วันนี้ผมไม่ได้ยินเสียงแม่เลย”
2. **8 ถึง 40 วินาที เล่นสด** เคาะทั่ง 4 ครั้ง กดฟังทำนอง ชวนคนดูแตะ **1 3 1 2** ฟังเสียงประสาน กลับค่าย ลงเหมือง กด Q ชี้ระยะที่เพิ่ม 2 ช่อง ขุดตามจังหวะ ชี้เกจอากาศ “เอาทองอีกก้อน หรือกลับตอนนี้ดีครับ? ถ้าลมหมด เราจะเสียของครึ่งกระเป๋า”
3. **40 ถึง 57 วินาที KUB** เปิดธุรกรรม ชี้เหตุการณ์ Engraved ในบล็อก 37894303 “เราใช้บล็อก 37894262 แต่งทำนอง แล้วบันทึกไว้บน KUB เพื่อนสแกน QR เล่นตามได้ฟรี พอกดถูกจะได้ยินเสียงประสาน”
4. **57 ถึง 70 วินาที AI** “ได้ยินเสียงแร่ที่เพิ่งเล่นไหมครับ? เราใช้ ElevenLabs ทำเสียงไว้ล่วงหน้า ใช้ Codex ช่วยเขียนเกมและทดสอบ เช่น ถ้าสัญญาณขาดต้องยังฝึกทำนองได้ แต่ไม่ได้โบนัสจากข้อมูลที่ตรวจไม่ได้” เตรียม [ไฟล์กำกับเสียง](public/audio/manifest.json) และ [ตัวอย่างการทดสอบ](tests/mainnet.test.ts)
5. **70 ถึง 82 วินาที สองเชน** “ข้อมูลจาก [Solana](https://explorer.solana.com/block/481659466) เปลี่ยนโน้ตได้ ส่วนยอดโอน USDT สาธารณะบน KUB กำหนดระยะเพิ่ม รอบนี้ได้ 1 ช่องจากทำนอง บวก 1 ช่องจากยอดโอน ไม่มีการเก็บเงิน”
6. **82 ถึง 90 วินาที รายได้** “เราอยากลองขายสกินอีเต้อคริสตัล ตีแล้วเสียงเหมือนระฆัง ส่วนคนเล่นฟรีก็ขุดได้แรงเท่ากันครับ”

**If the judges ask how we’d earn money**

“Picture a crystal pickaxe that rings like a bell. You could try it at the forge and pay us once to keep the look and sound. The free pick hits just as hard.”

We haven’t sold any skins. Our first test would measure how many players buy after hearing the preview. In-game coins pay for upgrades. A KUB network fee pays for the optional transaction to save a melody. Tipjai earns nothing from that fee. The USDT transfer is public data that changes the puzzle.

Two precedents informed this idea. [Deep Rock Galactic](https://store.steampowered.com/app/2291670/Deep_Rock_Galactic__Supporter_II_Upgrade/) offers a pickaxe paint job in a supporter pack. [Beat Saber](https://blog.playstation.com/2023/10/30/rock-out-to-the-rolling-stones-now-on-beat-saber/) offers individual songs and packs. We still need to test whether our own players want to buy a skin.

ดู [วิธีตรวจสอบ](docs/CHAIN.md#mainnet-challenge) และ [เกณฑ์ของผู้จัด](https://builder-hub-three.vercel.app/llms-full.txt) เปิด [วิธีตรวจธุรกรรม DigDuet](docs/CHAIN.md#digduet) ถ้าหลักฐานผ่าน ให้กรรมการเปิดลิงก์คำท้าบนมือถือแล้วเคาะตอบเพื่อฟังเสียงประสาน เปิดธุรกรรม Engraved บน KUB Scan ให้เห็นผู้จารึก บล็อก และทำนอง ถ้ายังไม่มีธุรกรรม ให้สาธิตเฉพาะรอบฟรีที่คำนวณ SHA-256 ผ่าน `eth_call` ห้ามนำธุรกรรม USDT ของบุคคลอื่นมาอ้างเป็นการจ่ายเงินในเกม ถ้าเกมขึ้นตัวอย่างที่บันทึกไว้ทั้งรอบ ให้บอกว่าเป็นรอบฝึก หากมีเพียงบางแหล่ง ให้ชี้เฉพาะที่ปรากฏ ระบบจารึกบน Testnet แยกจากโจทย์นี้

## Extended Testnet rehearsal

**ฟังให้ดี แล้วขุดให้ลึก**

**Listen before you dig.**

**Build status.** This is an unofficial entry. The team supplied the heroes. Stage preloads 166 ElevenLabs recordings. The recorded rehearsal ran offline. No contract is publicly deployed yet. The prepared relayer listed in the private operator report had **0 tKUB**. Only use the live lines below after checking the actual bake manifest, deployment and receipts.

The venue slides list 350 for KUB utility, 250 for gameplay, 250 for AI and technical execution, and 150 for UX and demo. The two conditional partner categories are worth up to 250 each. The organizers decide eligibility. Demonstrate actual reads, an audible AI asset and their effect on play before discussing partner categories.

## Before the room fills

[Print the operator's A4 cues](docs/Stage-Cues.pdf). Page 1 is Thai and page 2 is English. After a production build, `npm run verify:show` performs this whole route on a disposable offline profile. Add `-- --en` to rehearse in English. Check the frames and sound under `work/verification/show-th` or `show-en`.

1. Follow [audio operations](docs/AUDIO.md) and [KUB Testnet setup](docs/CHAIN.md). Check one **unassisted** safe return using the actual stage profile's guest at `/?stage=0` if the contract is live. A hidden verification mint cannot fill the Hall. Never seed it with demo entries.
2. For the offline rehearsal on Windows, open `Play-Lets-Dig.cmd`. To use a configured Hall, run `npm run stage` with `LETSDIG_OFFLINE=0` and the documented server caps. Open [the local stage](http://127.0.0.1:4317/) in Chrome, enter fullscreen with F11 and leave sound muted only until the PA operator is ready. Check voice versus low-air pulse and the full mix on the actual speakers. **L** switches the spoken language and caption order. Use one script column. Leave room for the characters.
3. Press **0** at the anvil prompt and give the laptop one second to open the audio device before the first public strike. This silently restarts the assisted save. Check anvil prompt, language, PA levels, power supply and connectivity. Stage idles into a tour after 75 s. Wake it, then press **0** before the first strike. Scene keys can add demo inventory. Stage dives never enter the leaderboard.

## Run of show

| Time | Operator | บทพูดภาษาไทย | English delivery |
| --- | --- | --- | --- |
| 0 to 8 s | Four taps on **Space**, one per beat. Let the title land. | *(เงียบ ให้เสียงทั่งเปิดเวที)* | *(Silence. Let the anvil open the show.)* |
| 8 to 19 s | **Space** to dive. Meet Echo. Let **Q** ring out before 19 s. | ได้ยินไหมครับ แร่แต่ละชนิดร้องคนละเสียง | Hear that? Each kind of ore sings a different note. |
| 19 to 36 s | Tap **S** on the pulse three times. Pause for the hole in the mix. **Q**, then **Space** on the beat. | เสียงตรงนั้นหายไป มีเงาซ่อนอยู่ ส่งเสียงให้มันหยุด แล้วตีให้ตรงจังหวะ | The music just lost a piece. A shade is hiding there. Ping to stun it, then hit on the beat. |
| 36 to 51 s | **5** for the low-air cue. Wait for the warning, then press **R** before zero. | เสียงเริ่มเบาลงแล้ว กดกลับค่ายตอนยังมีลมก็รอด ถ้าหมดในเหมืองของจะหายครึ่งกระเป๋า | Hear the mine getting thinner? Board with one breath left and you’re safe. Run dry in the mine and half the bag is gone. |
| 51 to 71 s | **T**, listen, **Space** sells surplus. **U** buys the tank if affordable. **6** primes the deep-ore trade. **E** upgrades Echo. | เอคโคขุดช่วยเราอยู่ข้างบน ขายแร่เอาเงินไปขยายถัง ส่วนเอคโคขอแร่จากชั้นลึก | Echo keeps digging while we're below. Coins buy a bigger tank. Echo wants ore from the depths. |
| 71 to 88 s | **F**. Press the chord to audition. Add a mineral with **+**. Hear the change. | ลองฟังก่อน แล้วเพิ่มแร่อีกก้อน สูตรที่ได้ยินจะกลายเป็นนิสัยของอีเต้อ | Hear how the chord changes? It gives this pick its temperament. |
| 88 to 108 s | **Space** opens the first preview. Press **Space** again when ready. Tap on four circles. Wait through the phrase. Answer on the marked beats. Stop talking for the steam, hush and first words. | สูบลมสี่ครั้ง ฟังให้จบ แล้วตีตอบ *(เว้นให้เสียงอีเต้อดังขึ้น)* | Four pumps. Listen to the whole phrase, then play it back. *(Leave the birth to the pick.)* |
| 108 to 124 s | Play its strike. **N** once before etching. **9** to the first Motherlode. | เปลี่ยนชื่อได้ แต่เสียงกับลายคลื่นยังเหมือนเดิม ลองเอาไปตีสายแร่ใหญ่กันครับ | We can change its name. Its voice and waveform stay the same. Let's take it to the Motherlode. |
| 124 to 145 s | Six **Space** hits as the rings meet. Hold the reveal. If necessary **−** cuts straight to the vista. | ยิ่งตีตรงจังหวะ เสียงยิ่งเต็ม พอสายแร่แตก เราก็เห็นว่าใต้เหมืองยังมีอะไรอีก | Every good hit brings another layer back. When the vein breaks, look underneath. |
| 145 to 164 s | Finish the climb. **=** opens the actual equipped pick. **E** once. Point to the state, then use the applicable line below. | เรากดครั้งเดียว เล่นต่อได้เลย ระหว่างรอเครือข่ายยืนยัน | One press. We can keep playing while the network confirms. |
| 164 to 177 s | **H**. Select a waveform or point out the local label. Press **Q** at 172 s. Let the minerals answer. | คนอื่นได้ยินอีเต้อเล่มนี้จากสูตรเดียวกัน ฟังให้ดี แล้วขุดให้ลึก | Someone else can hear the same pick from its recipe. Listen before you dig. |

Fallback scene keys are **1** camp, **2** meeting, **3** sonar, **4** shade, **5** air, **6** shop, **7** anvil, **8** quench, **9** Motherlode, **−** vista, **=** pick, **H** Hall. A jump to the pick is a preview until **E**. No shortcut creates a receipt.

## Say only what is on screen

| Condition | ไทย | English |
| --- | --- | --- |
| Receipt confirmed | บล็อกนี้ยืนยันแล้ว สแกน QR เพื่อตรวจธุรกรรมบน KUB Testnet ได้เลย | This block is confirmed. Scan the QR to inspect the KUB Testnet transaction. |
| Pending or never funded | คำขออยู่ในเครื่อง ยังไม่มีการยืนยันจากเชน ฟังเสียงอีเต้อที่เพิ่งตีได้ตรงนี้ครับ | The request is on this device. We have no confirmation yet. Here's the pick we just made. |
| Cached | นี่คือข้อมูลที่อ่านสำเร็จครั้งล่าสุด เราจะลองส่งรายการค้างอีกครั้งเมื่อเชื่อมต่อได้ | This is the last successful read. Pending requests retry when the connection returns. |
| Recorded sound | เสียงพูด ดนตรี และเสียงแร่สร้างด้วย ElevenLabs แล้วเกมเรียบเรียงตามจังหวะที่เราเล่นครับ | We used ElevenLabs for the cast, music and mineral sounds. The game arranges them as you play. |

If the Hall is empty, the instrument on the left says *On this device*. The two lists on the right stay empty. If a confirmation arrives later, return to **=** and show its actual block. Open only the receipt for the pick being discussed. Leave an empty Hall empty.

## What the jury can hear

The fixed manifest has **166 ElevenLabs clips** and **zero substitutes**. They play from disk. A previous live test generated a Thai birth and its strike. This pass read the same pair from cache. The stage can play all 24 first-word scripts, twelve per language without waiting for a request. The hosted companion stays off.

| Capability | Model or client | Where and how | Delivered count and path |
| --- | --- | --- | --- |
| Sound effects | `eleven_text_to_sound_v3` | Anvil, ore notes, shade, pressure pulse, steam, UI and rooms. A new strike can replace its layered version after birth | 40 generated sounds including four room loops and three interface cues. One live signature per DNA when enabled |
| Music | `music_v2_5` | Eight instrumental beds with a game-sequenced 100 BPM layer. Motherlode plan, detailed composition and ZIP stem separation | Eight compositions, three separated Motherlode mixes |
| Speech | `eleven_v4` | Character speech, timestamp data and effects for distance and space | 59 scripts in two languages. 114 individual readings and four dialogue parts |
| Text to dialogue | `eleven_v4` | Kubit meets Echo, split by speaker | One exchange per language, four of the 118 spoken files |
| Voice design | `eleven_ttv_v3` | Echo, Kubit and two possible spirits. Bake only | Four saved voices, prefixed `letsdig-` |
| Live speech | `eleven_v4_turbo` | Seeded first words, last-dive memory and sale price | Thai first words and a signature verified live. Repeat playback used the cache |
| Speech recognition | `scribe_v3` | Compare each generated spoken cue against its script | 118 transcribed. Four differences flagged for review |
| ElevenAgents | `@elevenlabs/client` | C for Echo. Six local bilingual tools, optional hold-to-talk via WebRTC, real game context and last dives | Text works offline. No account, real mic or paid session used. [Setup](docs/AGENT.md) |

No paid endpoint is needed for idle animation, Hall replay or the offline gate. The client can regenerate the strike from the alloy even without the server cache.

- [Audio guide](docs/AUDIO.md)
- [Manifest](public/audio/manifest.json)

## What the chain remembers

KUB Testnet **25925**, Paris bytecode, legacy transactions. The contract is [HallOfEchoes.sol](contracts/HallOfEchoes.sol). The relayer is listed above. **Probe, Hall, source verification and live test etch are pending funding.** Deployment writes the addresses and direct explorer links to `contracts/deployment.json`.

The browser creates a guest identity and signs its requests. Only the Node relay mints. It verifies ownership of the request, recomputes the names and stats, rejects duplicates and pays gas. The ERC-721 contains quantized 16-step alloy weights, tool form, grade, seed, version and two fixed names. It renders JSON and the exact SVG waveform on-chain. The Hall reads pages of picks, best safe dives, discoveries and landing markers. The first confirmed unassisted recipe keeps the discovery. The contract shares 144 Last Light per UTC day. A separate guest signature and explicit confirmation can move a token to an external wallet. The key authorizes a request. The game runs on the device, so the score is not proof of honest play.

```text
       CHROME                                     LOCAL NODE SERVER
       Three.js scene, beat and HUD               127.0.0.1 by default
              │                                             │
       profile and inventory ── shared DNA and names ── validation
              │                                             │
       Web Audio mixer ◄─────── fixed bank + caches ── audio templates
              ▲                                             │
       positional samples                             credit ledger ──► ElevenLabs
                                                            │
       guest signs ──────────── pending queue ───────► rate-limited relay
              ▲                                             │
       QR and Hall ◄─────────── receipt + pages ────── KUB Testnet 25925
                                                            │
                                                  ERC-721, SVG, records, ore quota
```
