# Let's Dig

**Listen before you dig.** ฟังให้ดี แล้วขุดให้ลึก

[Play the verified duet in English](https://lets-dig.palmzamak2547.workers.dev/?song=k37894262-s481659466-u&duet=0xf0451bbc7dbbdd8881fe3f0ff7e30215351d4f533cf8153c127bc4c86c0c8b18&lang=en) or [try a new melody](https://lets-dig.palmzamak2547.workers.dev/?song=mainnet&lang=en).

Strike the anvil four times. Press **Play melody**, watch the gems and repeat the sequence. Go back, choose **Dive** and press **Ping** to find ore farther away. Bring three pieces home with **Ascend** to forge your first pick.

Two players can play the same puzzle without accounts. KUB and Solana block data determine the notes. A past USDT transfer sets part of the scan range. Nobody needs to pay to play. [How to check a round or a confirmed duet](docs/CHAIN.md#digduet)

## Verify one round

Team Tipjai recorded [this duet on KUB Mainnet](https://kubscan.com/tx/0xf0451bbc7dbbdd8881fe3f0ff7e30215351d4f533cf8153c127bc4c86c0c8b18) in block 37894303. The puzzle itself uses block 37894262. Tap **1 3 1 2** to hear the harmony. Your first Ping reaches two extra tiles.

Read the [project guide](public/llms.txt), [inputs and results](public/project.json) and [JSON Schema](public/project.schema.json). Node 24 can reproduce the puzzle offline without installing packages. The live check also verifies the deployed contract, receipt, event, chain data and published files. It needs no wallet.

```sh
node scripts/check-project.mjs
npm ci
npm run verify:project -- --live
```

**[เริ่มแก้เกมกับทีม](CONTRIBUTING.md)** โค้ดเกมอยู่ที่ `codex/source` ส่วน `codex/live` เก็บไฟล์ที่ใช้เผยแพร่เกม

**[เล่น KUB Mainnet](https://lets-dig.palmzamak2547.workers.dev/?song=mainnet&lang=th)** กดทั่ง 4 ครั้งแล้วกดฟังทำนอง แตะแร่ให้ตรงลำดับเพื่อเพิ่มระยะสแกนครั้งแรกในเที่ยวถัดไป ลองเล่นได้ฟรีก่อนเชื่อมกระเป๋า เมื่อชนะเลือกจารึกทำนองบน KUB แล้วส่งคำท้าให้เพื่อนผ่าน QR ได้ การจารึกมีค่าแก๊ส [ดูวิธีตรวจคำท้า](docs/CHAIN.md#digduet)

[รอบอ้างอิง](https://lets-dig.palmzamak2547.workers.dev/?song=k37888936-s481659466-u&lang=th) ใช้บล็อก KUB กับ Solana และยอดโอน USDT สาธารณะบน KUB [ตรวจวิธีคำนวณ](docs/CHAIN.md#mainnet-challenge) หรือ [เล่น KUB Testnet](https://lets-dig.palmzamak2547.workers.dev/?song=live) แยกกัน

[Try a shared block](https://lets-dig.palmzamak2547.workers.dev/?song=37393428&lang=en). Strike the anvil four times. Listen, then repeat the four notes. [See how KUB Testnet and ElevenLabs work together](docs/CHAIN.md#block-melody).

A bilingual 3D mining game made for AI ARCADE ON KUB CHAIN in Bangkok. Take Kubit down a persistent shaft. Ask Echo to sound the rock. Bring back enough singing ore to forge a pick, then decide how much air you can risk to break the Motherlode.

Read the [Thai and English player guide](docs/PLAY.md) for the first dive and how to keep a save when opening the game in LINE.

## Play

[เล่นเป็นภาษาไทย](https://lets-dig.palmzamak2547.workers.dev) or [play in English](https://lets-dig.palmzamak2547.workers.dev/en). The public game uses the recorded soundtrack. Save data and pending engravings stay in this browser. Only a confirmed KUB Testnet record counts as an etch.

## Run locally

Clone the [development branch](https://github.com/palmzamak2547/lets-dig-live/tree/codex/source) for the full game, models, audio, tests and tools.

```sh
git clone --branch codex/source https://github.com/palmzamak2547/lets-dig-live.git lets-dig
cd lets-dig
```

Install Node 24, npm, Google Chrome, FFmpeg and FFprobe. Put both media tools on PATH. The first Vite build uses FFmpeg to prepare the four anvil hits for immediate playback. Keep npm optional dependencies enabled for native esbuild and the pinned Anvil test chain. On npm 11.19.1 the project declines both dependency install hooks. A fresh Windows installation uses the locked platform binary.

```powershell
npm ci --include=dev
npm run dev
```

Open [127.0.0.1:4317](http://127.0.0.1:4317/) in Chrome. A new checkout works without an `.env`. For the event use **`npm run stage`**. On Windows, double-click **`Play-Lets-Dig.cmd`** to launch Stage with paid calls disabled. It rebuilds the local game and enables the PA mix, both caption languages, assisted scene keys and the idle performance. Press F11 for a projector and wait for the anvil prompt. Press Ctrl+C in the server terminal when finished.

**The bundled sound is ready to play offline.** All 166 clips come from ElevenLabs, including 59 lines in each language and the possible first words of all twelve ores. The game loads its own recordings on Windows, macOS and Linux. No key is needed for playback. For a public site run `npm run release` and follow [the deployment guide](DEPLOY.md). Only `dist-public/` is designed for public hosting. The Hall still needs a funded deployment. Follow [Audio setup](#audio-setup) for optional fresh generation and [Put a Hall on KUB Testnet](#put-a-hall-on-kub-testnet) for public records.

## First lap

Tap **Space** four times, about 600 ms apart. Each strike lights the foundry. Dive on the next press. **Q** sounds Echo's discs. Follow the answering notes. **S** mines down. Strike when the moving bars meet the diamond to collect more ore. A hole in the music warns of a shade. Ping to stun it and strike. **R** calls the lift. Press it with any oxygen left and you’re safe, even on your last breath. The gold segment marks a warning. Running out underground costs half your bag, rounded up. Strike on consecutive beats to build a combo. Every fourth hit uses half the usual strike air.

Listen for the **last note of a ping** once Moonpearl or rarer veins come into range. One sustained note means the same column, two taps mean left, three mean right. This works in mono. The icon and arrows give the remaining tiles. The cue points to the most valuable rare vein that answered, preferring the closest of equal value. A monster or low air takes priority.

The lamp reveals nearby minerals. A ping lights farther veins for 2.5 seconds after each reply. Follow a sideways bearing for rarer ingredients. Loose rock may settle in old shafts in the current region. A single blow clears it and pays no second reward. Finished regions stay open.

Start with a short dive. Sell the surplus at Echo's stall, keep at least three minerals, and listen to the recipe at the anvil. The forge previews how one more piece changes a grade I tool. Compare the signed readings before spending your ore. When tapping to forge for the first time, watch the untimed preview and confirm when ready. Pump on the four circles, wait through the little melody, then play it back in the same slots. Missed notes still produce a tool. Return with a forged pick, raise the tank capacity, find deep ore for Echo and follow the shaft to the singing vein.

Breaking the first seal opens the **Brass Deeps** on the next dive. The second leads into **the Hush**, where almost all colour disappears until you ping. The three Motherlodes on floors 6, 20 and 36 take 6, 8 and 10 resonant hits. Release Down and tap once per beat. To open the second and third seals, start with two correct seal hits without a miss between them. You can leave beats empty. A miss costs air, and lit slots stay lit. If a seam is too hard, take the loose sample back and forge a stronger tool. A short trip to the regrown first floor always gives you materials to try again.

On phones and tablets, automatic frame pacing targets at most 60 fps while playing and 30 fps on pause. A ten-second settings trial uses the selected gameplay target. Choose a manual limit to override Auto while playing.

Choose a pick for precise cuts, a drill to take two tiles downwards, or a hammer to open three across. Each extra cut costs air. Echo mines only while you're below. His four upgrades extend the reach of the ping and the voice link. Surplus sales reserve flawless ore, the minerals for his bills and up to three of your strongest deep minerals. Click an individual ore if you really want to sell it.

The six shades approach differently. A wisp follows you, a hollow moth weaves, a furnace ray dashes after drawing breath and a bell shell resists ordinary hits. In the Hush, the veilfin and silent choir steal two ore at a time. Diamonds show how many clean beats remain. A perfect strike keeps a stunned creature in reach for the next beat.

| Action | Keys or mouse |
| --- | --- |
| Strike, dive, bellows, reply, accept, skip the vista | Space or Enter, or the displayed button |
| Dig or move, repeat while held | WASD or arrows, or click in the desired direction from Kubit |
| Ping, climb | Q or right click, R |
| Echo | C opens the radio. Choose a request or type in Thai or English. After a live connection, hold V to talk. Esc ends the call. |
| Stall | T once you've met Echo. Click an ore or drop to sell one. Space sells the surplus. U upgrades the tank and E upgrades Echo |
| Daily mine | O at camp, outside Stage. Toggle between Story and the shared daily map. Each has a separate local save. |
| Photo | I or the camera captures camp, the mine, a reveal or an awakened tool. Zoom and drag. Save a clean image or a share card in the selected language. I or Esc returns to play. |
| Hum | Optional at the anvil. Close the radio, press V or tap the mic, allow local input, then hum the displayed note in any octave. Follow the arrows until the needle turns green. Start the forge and hold for four pumps. Tap the three replies as usual. V stops the mic. |
| Forge | F. Click an ore or + to add it, use − to remove it. Click the chord to replay it. Outside Stage Mode, 1 to 4 add and Shift plus a number removes. Click the gift to reroll for ore. G offers a lower-ceiling quick forge after the first pick |
| Geodes | B at camp after finding a geode. Left and right choose a stone. Q shakes it. Click notes to compare or press 1 to 4 in Story. Space cracks it. Matching the note adds a flawless piece. A closed geode counts as one item in a dive and breaks first during a collapse |
| Ore and form | [ and ] or the location tabs switch ores at the stall and anvil. X cycles the three tool forms at the anvil |
| Collection | P, then left or right to equip. N rolls a new name before queuing. E requests the etch for the current pick |
| Hall | H. Select a waveform, then press Q to hear it again. The strike rings first and the individual minerals answer. Follow a confirmed receipt or scan its QR |
| Thai and English, mute | L and M at any time |
| Pause, options, back | The slash key opens settings. Esc backs out or pauses. Adjust the master and five buses, input offset, graphics, motion, shake, flashes and captions |

The **daily mine** uses a common UTC date for terrain, geodes and first-floor regrowth, with a separate tool roll on each device. Everyone starts empty. It changes at 00:00 UTC (07:00 Bangkok). An open run keeps its date until you reload or switch out and back at camp. Daily dives are unassisted. The guest, discovery ledger and global Last Light allowance are shared. Use `?stage=0&daily=1` for today, `?stage=0&daily=0` for Story or `?stage=0&daily=YYYY-MM-DD` to reopen a saved day on this device. A missing or invalid archive returns to Story.

Photo mode freezes the game and sound. It saves a 1920 × 1080 PNG, or 1080 × 1920 in portrait, on the device. On a touch screen or inside a frame it shows the print in place. Hold the picture to save it if the app allows it. A card uses the rendered scene, equipped pick’s sigil and recipe. Only a confirmed etch on that tool adds a transaction QR. Cached receipts are labelled. Nothing is posted.

The tuner analyses pitch on this device only. It accepts a steady note within 43 cents of the main ore. No microphone data goes to a recording, the speakers or the server. Leaving the forge, opening another panel, losing focus or finishing the first movement releases it. Headphones help with spill. Declining permission leaves every beat playable by hand.

**Controller.** Use a standard-mapped gamepad. The left stick or D-pad digs. A selects and strikes, B backs out, X pings or auditions, Y ascends. The right trigger also strikes. Use the bumpers to cycle available actions, including the shop and forge. In settings, choose a slider and press left or right. Start pauses, Select switches language, pressing the right stick mutes, and pressing the left stick opens the radio. Use the bumpers and A for local radio requests. Use touch or keyboard for text, microphone consent and wallet entry. If Chrome blocks audio until a click, tap the audio prompt.

**Touch.** Drag the thumb dial to dig, tap to send a ping and use the lift to return. Swap hands in Settings. Rotate at any time. The recipe scrolls independently of the forging lever. A phone needs the same game and server on a secure origin.

**Auto.** Settings shows the current device choice, its reason and recent frame costs. Choose Smoothest, Balanced, Most beautiful or Battery saver. To change one item, open the detailed page. A manual graphics choice that cannot hold 30 fps for ten seconds falls back. Use the accessibility page for captions, scale, contrast, ore cues, reduced motion, flash and shake. The controls page includes hold or toggle and keyboard and controller remapping.

**Take your save with you.** Settings → Save → Get code. Keep the code private. It carries play progress between devices or out of an in-app browser. The original guest key, outstanding relay jobs and ownership of anything on the chain stay with the original guest. Keep that browser profile.

The story and stage keep different local saves. Stage yields and jump keys disqualify dives from the chain. A manual Stage etch can still spend real testnet gas. **0 resets only the Stage game.** The device's guest key, pending chain jobs and receipts survive. The idle tour starts after 75 seconds of inactivity. Press a key to return. Use [story mode](http://127.0.0.1:4317/?stage=0) to record a genuine best dive. Keep the same host, port and Chrome profile. Clearing site data can permanently lose access to the guest identity.

See [the bilingual three-minute script](PITCH.md) for the stage route and network contingencies. Print [two A4 cue sheets](docs/Stage-Cues.pdf), Thai on page one and English on page two.

## Audio setup

- [The review desk](http://127.0.0.1:4317/review/index.html) plays both languages, shows transcript checks and builds an operator command for edited lines. The four residual differences between the recordings and the transcripts are listed in [the audio notes](docs/AUDIO.md). The local speech helper is only a contingency for missing material in a subsequent bake.
- `npm run bake -- --estimate` prints the estimated single-pass reservations offline. To enable licensed generation after the build window, set a server-only `ELEVENLABS_API_KEY` and a considered daily credit ceiling in `ELEVEN_DAILY_CAP`. Default 0. Then run `npm run bake`. An unchanged bake makes zero calls. Keep the private ledger and caches on disk.
- [Echo's radio](docs/AGENT.md) works locally after the first meeting. Optional ElevenAgents setup requires a verified per-minute limit and explicit mic opt-in on this laptop. Language changes, closing the panel and leaving a scene end the call.
- [Audio operations](docs/AUDIO.md) covers voice slots, loudness, transcript checks, service limits and recovery. [Mix notes](docs/MIX.md) describe the 100 BPM clock, PA routing, air and signal tests. A room check and a Thai speaker's review are still needed.

## Put a Hall on KUB Testnet

Run `npm run kub:check` for a read-only network check and the current gas quote. The Hall links to a real KUBScan block even when the game is waiting for test gas. Only a confirmed etch has a transaction receipt.

The public testnet funding address is at the top of the operator report. Keep private credentials in the ignored `.env`. A fresh checkout needs a separate, testnet-only `KUB_DEPLOYER_PRIVATE_KEY` for deployment. Fund only the address controlled by that key. The portable source archive has no keys.

1. Enable the network and set `KUB_DAILY_TKUB_CAP` to an intentional positive daily allowance. Run `npm run deploy`. The contract suite runs first. The deployer checks network 25925, holds half the opening tKUB in reserve and sends legacy transactions. The probe, Hall address, explorer verification and deployment data are handled together. Repeating the command rechecks the existing deployment. Use `npm run deploy -- --fresh` only to pay for a new empty Hall.
2. Run `npm run verify:chain` for a hidden test mint or `npm run verify:live` for that mint and an audio check. It can spend ElevenLabs credits when the requested sound is missing from the server cache and spending is enabled. Check the actual [KUBScan](https://testnet.kubscan.com/) results, restart Stage and rehearse on the deployed address.
3. Keep the chain state and public deployment file with the server. See [operator guide](docs/CHAIN.md) for addresses, gas, replay safety, the relay trust model and pending jobs.

On a wide screen, **H** places the selected tool and its notes beside the records. The same DNA drives its model, strike and sigil. An empty Hall can still play your equipped tool, marked **On this device**, outside the list. Playing or inspecting another tool never equips it. Select *Firsts & markers*. The first confirmed Story forge of a proportion earns the discovery across forms and grades. A new name is never a new alloy. Each unassisted landing stores its actual exit coordinates, deepest floor and outcome. The active Hall page puts turquoise lift flags and red collapse flags in the mine. Local collapse markers are gold. A safe personal best, a marker and any ore allocation share one transaction.

All guests on one Hall share **144 Last Light per UTC day**. Until a current receipt arrives the ore stays out of your forge, including after a reload. An exhausted allocation yields Sleep Quartz for the shortfall and preserves flawless stones. The day is determined by the block that confirms the request. Without a deployment there's a separate local practice supply. A later deployment starts with its own balance. Disconnecting from a linked Hall keeps claims queued.

After a confirmed etch, press **P** in camp, select your pick and choose **Move to wallet**. Enter only your public KUB Testnet address. Review both addresses in full and confirm that you control the destination. A release is a real, irreversible ERC-721 transfer of the token. The original discoverer and the playable local tool remain. The receiver needs no connection to the game. This feature works with the same guest and origin that minted the token.

The local test chain is created and destroyed inside the test commands. It never substitutes for KUB Testnet in the stage server.

## Check the build

| Command | Scope |
| --- | --- |
| `npm run verify` | Offline types, lint, units, real contracts on an isolated local chain, balance simulation, Vite build, source and built copy checks, Thai and English Chrome laps, visible text, narrow controls, rendered pixels, browser console, disconnect and queue recovery |
| `npm run verify:writing` | After building, check source and output for writing regressions. The browser laps save the text of each screen in `work/verification/` and report the exact file and line on failure. |
| `npm run verify:browser -- --capture` | Save 1920 × 1080 Thai stage frames, mix and event log under `work/verification/`. Add `--en` for English. Receipts here belong to the temporary test chain |
| `npm run verify:show` | Rehearse the entire 177-second script in real time with no deployment. Saves 23 stills, audio and the actual offline queue state. Add `-- --en` or `-- --projector` for English or 1280 × 720. |
| `npm run verify:hall` | Check the empty Hall, then mint nine test instruments on a disposable local chain. Hear their notes, refresh during playback, page, disconnect and resize. No public calls. |
| `npm run verify:story -- --capture` | No scene keys. Dive, sell, build a pick, clear the first Motherlode, upgrade, reconnect, hear a discovery, check wallet validation and cancellation, transfer a test token on Anvil and reload. Add `--en --mute` to check the visual twins |
| `npm run verify:geodes` | Open stones from earned saves in both languages. Compare a matching and missed note, check double input and inventory after reload |
| `npm run verify:encounters -- --audio` | Locate all six creatures in earned saves, stun and hit them on the beat, verify the actual drops and save a mix and frames for each |
| `npm run verify:supply` | Start with an earned save, clear floor 36 in Story, disconnect on the lift, reload, check one allocation on Anvil, return to the flag and lose the next dive. Add `-- --pages` to page nine real landings in both directions |
| `npm run verify:deep -- --capture` | Simulate a real save then play both lower strata from earned checkpoints, including form previews at 1280 × 720. Supports `--en --mute` |
| `npm run verify:pad` | Emulate a standard gamepad at Chrome’s input boundary and play through the Hall, including hold, disconnect and keyboard recovery |
| `npm run verify:daily` | Drive across the 07:00 Bangkok boundary, return to Story, check old and new saves and Stage isolation. Use `-- --phone` for portrait. |
| `npm run verify:photo` | Verify the downloaded PNG, freeze and resume, zoom and every module of the QR for an actual local receipt, then check offline fallback. Add `-- --phone` to test portrait. |
| `npm run verify:sonar` | Six shuffled Chrome recordings of real surveys from an upgraded helper. Listen for the direction, then check `work/verification/sonar-th/answers.json`. Add `-- --en`, `-- --phone` or both. |
| `npm run verify:hum` | Send controlled tones through Chrome’s microphone boundary, including denial, late release and a wrong note. Add `-- --phone` for touch. No physical capture. |
| `npm run verify:touch` | Play a touch-only route with a two-finger ping and actual Anvil receipt. Add `-- --landscape`, `-- --small` or `-- --layout` for landscape, smaller phones or extra Stage scenes without a relay |
| `npm run verify:controls -- --idle --capture` | Settings, accessibility, review UI, license files and a real-time idle tour. Omit `--idle` for the shorter test |
| `npm run verify:voice` | ElevenLabs browser SDK with a synthetic microphone and an in-memory room, including audio flow in each direction, transcripts, tool calls and shutdown |
| `npm run verify:performance` | After a build, native fullscreen, visible Chrome on the presentation panel. Logs actual ANGLE renderer, render scale, frame intervals and waits. No software renderer counts. Leave that window in front. Run separately from capture. Add `-- --high` for native 3D, `-- --ultra` for native 3D with a denser contact and bloom pass, or `-- --strict` to fail on a scene below 60 fps, a gap over 50 ms or a five-second page start |
| `npm run sim` | Seeded players across three timing profiles, grade and recipe analysis. Timing estimates come from bots |
| `npm run sim:descent` | Full expeditions to floor 36 for 1,800 seeds and three tool preferences. See `scripts/descent.ts` for timing and decision assumptions |
| `npm run trailer` | Record a local Thai Stage trailer with both caption languages in `work/reel/Lets-Dig-Trailer.mp4`. Requires Chrome, FFmpeg and about 1 GB free. Add `-- --edit-only` to reuse prior takes. |
| `npm run mascots` | Regenerate optimized GLBs from the four supplied references |
| `npm run motion` | Retarget and bake 27 clips for each hero. Use [the motion notes](docs/MOTION.md) and [local turntable](http://127.0.0.1:4317/turntable.html) |
| `npm run reflections` | Refresh the five room maps after changing lighting. See [lighting](docs/LIGHT.md) |
| `npm run verify:open`, `verify:counter`, `verify:interruptions` | After a local build, delayed assets, click-only activation, held pad through handoff, failure screens, first shop and recovery cases |
| `npm run verify:cabinet`, `verify:language`, `verify:journeys` | Device and manual settings, fifty language changes, five scripted first picks |
| `npm run test:pressure` | Thirty minutes of hostile simulation |
| `npm run verify:soak -- --low` | Thirty minutes in one Chrome tab. Add `--window` for visible fullscreen or choose `--ultra` in place of `--low`. Keep other GPU work off the machine |
| `npm run verify:attack` | With the sound bank and models blocked, verify that all four strikes reach a running Web Audio context. Add `-- --interactive` for the first-contact path |
| `npm run release`, then `npm run verify:clients` | Check the packaged HTTPS site without Stage and QA controls. The full client matrix needs OpenSSL, Chrome, Edge and the matching Playwright Chromium, Firefox and WebKit engines |

### Presentation panel on the build laptop

On phones and tablets, try **Medium** with **Resolution** set to **Auto**. Low keeps edge smoothing when there is enough room in the frame budget. Rotating the screen keeps the same scene pixel count for the same viewport dimensions and tier. Auto can reduce detail on slower devices. A saved manual resolution still takes precedence.

Choose **Low** for this Intel UHD panel. Chrome 148 used ANGLE Direct3D 11 with a 1536 × 864 CSS viewport at 125% scale and 1920 × 1080 output. These runs span ten scenes and about 56.5 seconds each. The HUD stays at display resolution. With full effects, Ultra resolves contact shading and bloom at one quarter of each dimension. High uses one fifth. Each link has the callback, input, scene, task and memory samples.

| Tier | Frames | Average fps | p95 | p99 | Worst | Over 33 ms | Over 50 ms | Full Stage ready |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Low](docs/benchmarks/low.json) | 4,816 | 85.15 | 13.5 ms | 18.6 ms | 49.6 ms | 6 | 0 | 4.65 s |
| [Auto](docs/benchmarks/auto.json) | 4,707 | 83.17 | 15.6 ms | 21.8 ms | 64.1 ms | 11 | 4 | 4.75 s |
| [Ultra](docs/benchmarks/ultra.json) | 3,712 | 65.64 | 23.0 ms | 29.8 ms | 85.8 ms | 17 | 2 | 3.69 s |

Full Stage ready is the game marker with all 166 sounds loaded. The first anvil is playable earlier. No long tasks or shader compilations were recorded. Some callbacks exceeded 8 ms. These measurements cover browser activity only.

| Tier | Browser ready in seconds | Input to submission p99 in ms | Events over 50 ms |
| --- | ---: | ---: | ---: |
| Low | 5.03 | 17.7 | 6 |
| Auto | 5.01 | 17.7 | 9 |
| Ultra | 3.83 | 32.7 | 8 |

Check the actual projector with `npm run build` and `npm run verify:performance -- --low --strict`. That command checks 60 fps per scene, no frame over 50 ms and a ready time under five seconds. The [earlier High sample](docs/benchmarks/high.json) predates this pass.

The trailer recorder uses the game canvas and HUD from one isolated Chrome tab. It streams the game's own mix, with no desktop or microphone recording. The two deeper takes start from saves earned by the simulation. All four takes use Stage assists, no deployed contract and no paid calls. The last card reuses the game logo, anvil and chord. Check the opening blows and the first and last word at each cut in `work/reel/edit.json`. The audio bus can arrive earlier than the picture captured by Chrome. The editor accepts per-take corrections in milliseconds. A positive value moves sound later without changing pitch. After recording, this is the edit used for the supplied trailer on this machine. Measure again on another host.

```sh
node --import tsx --input-type=module -e "import {assemble} from './scripts/film/assemble.ts'; assemble({entry:94,run:64,brass:64,hush:64})"
```

## Local operation and hosting

`npm run build` writes the local rehearsal and test client to `dist/`. Use `npm start` on loopback, or set `PORT` if 4317 is occupied. Keep that client, the development server and the private working directory off the public web.

The public release uses Cloudflare Workers Static Assets and an API on the same origin. D1 holds the shared policy and counters. Only a verified delivery commit supplies the public files. Read the [deployment guide](DEPLOY.md) before publishing. Both spending limits start at zero. The [Node operations guide](docs/OPERATIONS.md) applies to a separate local service.

Use `npm run ready -- --install --browsers` to install missing dependencies and engines. Run `npm run fast -- src/audio/library.ts` for a focused check, `npm run verify` for a commit, `npm run verify:edge` for public delivery, and `npm run verify:prod` to play both languages on all three engines. Only a loopback rehearsal accepts saved beats.

## If all coding must happen at the event

Advance-code eligibility, judging, submission, hosting and wallet rules were not established by the public event listing. Show the dated local history to the organizers. If they require a fresh build, start a new empty repo from the team's brief and permitted source assets, set the shorter wall-clock limit before starting, and record it in the new handoff. Check whether assets, generated audio, templates and any pre-existing work are allowed before reuse.

For a three-hour run use the first 15 minutes for the rubric, keys, fonts, rig check, one sound and the testnet probe. By minute 60 commit one playable shaft with the four knocks, response tones, short climb, one recipe, an awakening and a local test etch. Spend 75 minutes on sound, the mine encounter, Echo, the charged anvil and live Hall. Preserve the final 45 minutes for the projector, audio, disconnect, clean install, rehearsal and submission. Drop variations and extra floors first. Keep the source trail and report every substitute.

## Files

- [Player guide](docs/PLAY.md)
- [Pitch](PITCH.md)
- [Credits](CREDITS.md)
- [Third-party notices](public/THIRD-PARTY-NOTICES.txt)
- [Handoff](AGENTS.md)
- [Core rules](src/core/)
- [World](src/world/)
- [Speech and music](src/audio/)
- [Client chain boundary](src/chain/)
- [Contract](contracts/HallOfEchoes.sol)
