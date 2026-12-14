# Let's Dig

**Listen before you dig.** ฟังให้ดี แล้วขุดให้ลึก

A bilingual 3D mining game made for AI ARCADE ON KUB CHAIN in Bangkok. Take Kubit down a persistent shaft. Ask Echo to sound the rock. Bring back enough singing ore to forge a pick, then decide how much air you can risk to break the Motherlode.

## Play here

Use Node 24, npm and Google Chrome. The review and bake tools use FFmpeg and FFprobe on PATH. The local chain tests install a pinned native Anvil binary through npm. Keep optional dependencies enabled.

```powershell
npm install
npm run dev
```

Open [127.0.0.1:4317](http://127.0.0.1:4317/) in Chrome. A new checkout works without an `.env`. For the event use **`npm run stage`**. On Windows, double-click **`Play-Lets-Dig.cmd`** to launch Stage with paid calls disabled. It rebuilds production and enables the PA mix, both caption languages, assisted scene keys and the idle performance. Press F11 for a projector and wait for the anvil prompt. Press Ctrl+C in the server terminal when finished.

**The bundled sound is ready to play offline.** All 166 clips come from ElevenLabs, including 59 lines in each language and the possible first words of all twelve ores. The game loads its own recordings on Windows, macOS and Linux. No key is needed for playback. The public Hall still needs a funded deployment. Follow [Audio setup](#audio-setup) for optional fresh generation and [Put a Hall on KUB Testnet](#put-a-hall-on-kub-testnet) for public records.

## First lap

Tap **Space** four times, about 600 ms apart. Each strike lights the foundry. Dive on the next press. **Q** sounds Echo's discs. Follow the answering notes. **S** mines down. Press as the rings meet for more ore. A hole in the music warns of a shade. Ping to stun it and strike. **R** starts the climb. The gold segment is the air you need to make it back. Leave some above the line. Reaching exactly zero on the lift costs half your bag, rounded up.

Listen for the **last note of a ping** once Moonpearl or rarer veins come into range. One sustained note means the same column, two taps mean left, three mean right. This works in mono. The icon and arrows give the remaining tiles. The cue points to the most valuable rare vein that answered, preferring the closest of equal value. A monster or low air takes priority.

Start with a short dive. Sell the surplus at Echo's stall, keep at least three minerals, and listen to the recipe at the anvil. Pump on the four circles, wait through the little melody, then play it back in the same slots. Missed notes still produce a tool. Return with a forged pick, raise the tank capacity, find deep ore for Echo and follow the shaft to the singing vein.

Breaking the first seal opens the **Brass Deeps** on the next dive. The second leads into **the Hush**, where almost all colour disappears until you ping. The three Motherlodes on floors 6, 20 and 36 take 6, 8 and 10 resonant hits. A miss costs air. If a seam is too hard, take the loose sample back and forge a stronger tool. A short trip to the regrown first floor always gives you materials to try again.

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
| Forge | F. Click an ore or + to add it, use − to remove it. Click the chord to replay it. Outside Stage Mode, 1–4 add and Shift plus a number removes. Click the gift to reroll for ore. G offers a lower-ceiling quick forge after the first pick |
| Geodes | B at camp after finding a geode. Left and right choose a stone. Q shakes it. Click notes to compare or press 1–4 in Story. Space cracks it. Matching the note adds a flawless piece. A closed geode counts as one item in a dive and breaks first during a collapse |
| Ore and form | [ and ] or the location tabs switch ores at the stall and anvil. X cycles the three tool forms at the anvil |
| Collection | P, then left or right to equip. N rolls a new name before queuing. E requests the etch for the current pick |
| Hall | H. Select a waveform, then press Q to hear it again. The strike rings first and the individual minerals answer. Follow a confirmed receipt or scan its QR |
| Thai and English, mute | L and M at any time |
| Pause, options, back | / opens settings. Esc backs out or pauses. Adjust the master and five buses, input offset, graphics, motion, shake, flashes and captions |

The **daily mine** uses a common UTC date for terrain, geodes and first-floor regrowth, with a separate tool roll on each device. Everyone starts empty. It changes at 00:00 UTC (07:00 Bangkok). An open run keeps its date until you reload or switch out and back at camp. Daily dives are unassisted. The guest, discovery ledger and global Last Light allowance are shared. Use `?stage=0&daily=1` for today, `?stage=0&daily=0` for Story or `?stage=0&daily=YYYY-MM-DD` to reopen a saved day on this device. A missing or invalid archive returns to Story.

Photo mode freezes the game and sound. It saves a 1920 × 1080 PNG, or 1080 × 1920 in portrait, on the device. A card uses the rendered scene, equipped pick’s sigil and recipe. Only a confirmed etch on that tool adds a transaction QR. Cached receipts are labelled. Nothing is posted.

The tuner analyses pitch on this device only. It accepts a steady note within 43 cents of the main ore. No microphone data goes to a recording, the speakers or the server. Leaving the forge, opening another panel, losing focus or finishing the first movement releases it. Headphones help with spill. Declining permission leaves every beat playable by hand.

**Controller.** Use a standard-mapped gamepad. The left stick or D-pad digs. A selects and strikes, B backs out, X pings or auditions, Y ascends. The right trigger also strikes. Use the bumpers to cycle available actions, including the shop and forge. In settings, choose a slider and press left or right. Start pauses, Select switches language, pressing the right stick mutes, and pressing the left stick opens the radio. Use the bumpers and A for local radio requests. Use touch or keyboard for text, microphone consent and wallet entry. If Chrome blocks audio until a click, tap the audio prompt.

**Touch.** Tap the scene or slide the four-way pad to dig. You can ping, strike or return with a second finger. Rotate at any time. On coarse-pointer screens up to 620 CSS pixels on the short edge, Auto uses the low tier with a maximum 1280 × 720 output or portrait equivalent, smaller particle budget and one bloom scale. Menus keep native text resolution. Scroll the recipe independently of the Start forge button. The server remains local by default. A phone needs access to the same static game and server over a secure origin, with its own save and guest.

The story and stage keep different local saves. Stage yields and jump keys disqualify dives from the chain. A manual Stage etch can still spend real testnet gas. **0 resets only the Stage game.** The device's guest key, pending chain jobs and receipts survive. The idle tour starts after 75 seconds of inactivity. Press a key to return. Use [story mode](http://127.0.0.1:4317/?stage=0) to record a genuine best dive. Keep the same host, port and Chrome profile. Clearing site data can permanently lose access to the guest identity.

See [the bilingual three-minute script](PITCH.md) for the stage route and network contingencies. Print [two A4 cue sheets](docs/Stage-Cues.pdf), Thai on page one and English on page two.

## Audio setup

- [The review desk](http://127.0.0.1:4317/review/index.html) plays both languages, shows transcript checks and builds an operator command for edited lines. The four residual differences between the recordings and the transcripts are listed in [the audio notes](docs/AUDIO.md). The local speech helper is only a contingency for missing material in a subsequent bake.
- `npm run bake -- --estimate` prints the estimated single-pass reservations offline. To enable licensed generation after the build window, set a server-only `ELEVENLABS_API_KEY` and a considered daily credit ceiling in `ELEVEN_DAILY_CAP`. Default 0. Then run `npm run bake`. An unchanged bake makes zero calls. Keep the private ledger and caches on disk.
- [Echo's radio](docs/AGENT.md) works locally after the first meeting. Optional ElevenAgents setup requires a verified per-minute limit and explicit mic opt-in on this laptop. Language changes, closing the panel and leaving a scene end the call.
- [Audio operations](docs/AUDIO.md) covers voice slots, loudness, transcript checks, service limits and recovery. [Mix notes](docs/MIX.md) describe the 100 BPM clock, PA routing, air and signal tests. A room check and a Thai speaker's review are still needed.

## Put a Hall on KUB Testnet

The build laptop's generated testnet-only relayer is **`[operator address omitted]`**. Its private key is in the original workspace's ignored `.env` only. The portable source archive has no keys. In a fresh checkout, copy `.env.example` to a new `.env` only if it does not exist and set a testnet-only `KUB_DEPLOYER_PRIVATE_KEY`. Fund **the address controlled by that key** with tKUB. The included address belongs to the original machine.

1. Run `npm run deploy`. The contract suite runs first. The deployer checks network 25925, holds half the opening tKUB in reserve and sends legacy transactions. The probe, Hall address, explorer verification and deployment data are handled together. Repeating the command rechecks the existing deployment. Use `npm run deploy -- --fresh` only to pay for a new empty Hall.
2. Run `npm run verify:chain` for a hidden test mint or `npm run verify:live` for that mint **and a paid birth when configured**. Check the actual [KUBScan](https://testnet.kubscan.com/) results, restart Stage and rehearse on the deployed address.
3. Keep the chain state and public deployment file with the server. See [operator guide](docs/CHAIN.md) for addresses, gas, replay safety, the relay trust model and pending jobs.

On a wide screen, **H** places the selected tool and its notes beside the records. The same DNA drives its model, strike and sigil. An empty Hall can still play your equipped tool, marked **On this device**, outside the list. Playing or inspecting another tool never equips it. Select *Firsts & markers*. The first confirmed Story forge of a proportion earns the discovery across forms and grades. A new name is never a new alloy. Each unassisted landing stores its actual exit coordinates, deepest floor and outcome. The active Hall page puts turquoise lift flags and red collapse flags in the mine. Local collapse markers are gold. A safe personal best, a marker and any ore allocation share one transaction.

All guests on one Hall share **144 Last Light per UTC day**. Until a current receipt arrives the ore stays out of your forge, including after a reload. An exhausted allocation yields Sleep Quartz for the shortfall and preserves flawless stones. The day is determined by the block that confirms the request. Without a deployment there's a separate local practice supply. A later deployment starts with its own balance. Disconnecting from a linked Hall keeps claims queued.

After a confirmed etch, press **P** in camp, select your pick and choose **Move to wallet**. Enter only your public KUB Testnet address. Review both addresses in full and confirm that you control the destination. A release is a real, irreversible ERC-721 transfer of the token. The original discoverer and the playable local tool remain. The receiver needs no connection to the game. This feature works with the same guest and origin that minted the token.

The local test chain is created and destroyed inside the test commands. It never substitutes for KUB Testnet in the stage server.

## Check the build

| Command | Scope |
| --- | --- |
| `npm run verify` | Offline types, lint, units, real contracts on an isolated local chain, balance simulation, Vite build, Chrome stage lap, rendered pixels, browser console, disconnect and queue recovery |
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
| `npm run verify:performance` | After a build, native fullscreen, visible Chrome on the presentation panel. Logs actual ANGLE renderer, render scale, frame intervals and waits. No software renderer counts. Leave that window in front. Run separately from capture. Add `-- --high` for native 3D, `-- --ultra` for native 3D with multisampling, or `-- --strict` to fail on a scene below 60 fps, a gap over 50 ms or a five-second page start |
| `npm run sim` | Seeded players across three timing profiles, grade and recipe analysis. Timing estimates come from bots |
| `npm run sim:descent` | Full expeditions to floor 36 for 1,800 seeds and three tool preferences. See `scripts/descent.ts` for timing and decision assumptions |
| `npm run trailer` | Record a local Thai Stage trailer with both caption languages in `work/reel/Lets-Dig-Trailer.mp4`. Requires Chrome, FFmpeg and about 1 GB free. Add `-- --edit-only` to reuse prior takes. |
| `npm run mascots` | Regenerate optimized GLBs from the four supplied references |

The game requests a high-performance WebGL 2 adapter. The verified path uses Three.js with a 3D scene, dynamic internal resolution and a full-resolution composite and HUD. In Windows 11 go to **Settings → System → Display → Graphics**, add or select Google Chrome, choose **Options → High performance (NVIDIA GeForce RTX 5050 Laptop GPU) → Save**, and restart Chrome if you want to request the discrete GPU. Confirm the renderer from a new benchmark. No system settings were changed during development.

### Projector choice on this laptop

Keep **Auto** on the Intel panel. In a visible fullscreen Chrome 148.0.7778.168 window at 125% desktop scaling, the 1536 × 864 CSS viewport produced a 1920 × 1080 canvas. The game composites the scene at panel size and keeps the HUD at full resolution. Auto selected Medium, a 1382 × 778 scene, for the whole sample. High draws at native resolution. Ultra adds multisampling. These are measurements of the laptop panel. Recheck after changing outputs.

| Setting and renderer | Frames | Average fps | 95th percentile | Worst | Over 50 ms | Page to prompt |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Auto](docs/benchmarks/auto.json) · ANGLE (Intel, Intel(R) UHD Graphics (0x0000A7A8) Direct3D11 vs_5_0 ps_5_0, D3D11) | 7,235 | 127.96 | 12.3 ms | 46.5 ms | 0 | 2.84 s |
| [High](docs/benchmarks/high.json) · ANGLE (Intel, Intel(R) UHD Graphics (0x0000A7A8) Direct3D11 vs_5_0 ps_5_0, D3D11) | 5,911 | 104.51 | 14.8 ms | 40.6 ms | 0 | 3.48 s |
| [Ultra](docs/benchmarks/ultra.json) · ANGLE (Intel, Intel(R) UHD Graphics (0x0000A7A8) Direct3D11 vs_5_0 ps_5_0, D3D11) | 3,841 | 67.96 | 22.5 ms | 60.1 ms | 4 | 3.29 s |

Each run covers ten scenes from the anvil through the Hall. The script times successive animation callbacks without a recorder. It measures page start after the server and Chrome have launched. It rejects a software renderer, a hidden window, a different output size and console errors. All ten scenes met both targets on Auto and High. Ultra fell short during the forge and had four long frames across the lap. Avoid Ultra on this adapter. Earlier builds had intermittent first-use stalls, including one 57.2 ms gap on High. Run `npm run build` and `npm run verify:performance -- --strict` in the room before the show.

Before the expanded audio release, a separate checkout with an empty voice cache and no credentials reached the first playable prompt in **3.96 s** from launching `npm run stage`, including the production build. A second launch took 4.20 s. Dev took 4.64 s with a cold Vite cache. These checks used fresh pages in an open Chrome window, the normal root URL and no test hooks. All four opening strikes, a dive and the first ping worked. The GPU compiles its scene and postprocessing programs together, then draws the key views behind black. After the upgrade, the final offline Chrome test reached the prompt in 3.53 s from page load and loaded 166 clips with zero OS voices. A first launch on different hardware may take longer.

The trailer recorder uses the game canvas and HUD from one isolated Chrome tab. It streams the game's own mix, with no desktop or microphone recording. The two deeper takes start from saves earned by the simulation. All four takes use Stage assists, no deployed contract and no paid calls. The last card reuses the game logo, anvil and chord. The audio runs on the same clock as the action. Review the cuts in `work/reel/edit.json` after a new take. The recorded voice files set spoken timing.

## Local operation and hosting

`npm run build` writes a static client to `dist/`. `npm start` serves it and the same-origin APIs on loopback. Set `PORT` if 4317 is occupied. A trusted LAN test requires an explicit `npm start -- --lan`. Never expose the development server or share the relayer key. Use the production server and restrict access to the intended audience.

A single Node 24 VM works on Tencent Cloud or any similar host. Install from the lockfile, build once, and run the production service as an unprivileged user behind an HTTPS reverse proxy. Route the entire origin to Node or serve `dist/` and proxy `/api/` to it. Forward the expected host and use private networking for an explicitly enabled LAN listener. Keep `.env`, `.local/`, server state, the working tree and the deployment configuration out of the static root. Keep a persistent writable disk and a single relay process. Serve the HTML without caching, preserve local asset paths and use HTTPS for the guest identity. The static files alone do not run the relayer, local voices or paid audio. No hosting or account changes were performed.

## If all coding must happen at the event

Advance-code eligibility, judging, submission, hosting and wallet rules were not established by the public event listing. Show the dated local history to the organizers. If they require a fresh build, start a new empty repo from the team's brief and permitted source assets, set the shorter wall-clock limit before starting, and record it in the new handoff. Check whether assets, generated audio, templates and any pre-existing work are allowed before reuse.

For a three-hour run use the first 15 minutes for the rubric, keys, fonts, rig check, one sound and the testnet probe. By minute 60 commit one playable shaft with the four knocks, response tones, short climb, one recipe, an awakening and a local test etch. Spend 75 minutes on sound, the mine encounter, Echo, the charged anvil and live Hall. Preserve the final 45 minutes for the projector, audio, disconnect, clean install, rehearsal and submission. Drop variations and extra floors first. Keep the source trail and report every substitute.

## Files

[Pitch](PITCH.md) · [Credits](CREDITS.md) · [Third-party notices](public/THIRD-PARTY-NOTICES.txt) · [Handoff](AGENTS.md) · [Core rules](src/core/) · [World](src/world/) · [Speech and music](src/audio/) · [Client chain boundary](src/chain/) · [Contract](contracts/HallOfEchoes.sol)
