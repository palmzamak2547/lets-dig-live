# Let's Dig • handoff

## Run and boundaries

- Bangkok, 14 Dec 2026. Started 01:19:34 ICT (13 Dec 18:19:34 UTC). Spine checkpoint 03:19, final feature freeze 06:34, hard stop 07:19:34 ICT. Six hours from start. Local commits only. Inspect the working tree before changing it.
- Target Tier A first, including the playable Brass Deeps reveal. Tier B and C stay off the critical path. First cuts if necessary are variation counts, extra forms, later strata and companion features. Protect the five moments, accessible visuals and truthful chain status.
- Use Node 24, npm and Chrome. Server binds loopback by default. Never log keys, use the faucet, add a mainnet configuration, spend outside the shared limit, publish or push. Keep generated secrets and runtime state outside Git. Read the brief in `work/brief.txt` on the build machine.
- Initial state had neither key in file nor environment. Generated the testnet-only relayer in ignored `.env`. Public address `[operator address omitted]`, balance 0 tKUB. No deploy, source verification or live etch possible until funded. No ElevenLabs quota could be read. Run allowance and spending are 0 credits, use marked synthesis and local speech. Never show a fabricated receipt, history, rival or demo record.

## Evidence and decisions

- [Luma](https://luma.com/zf933hjz), [KUB Chain](https://www.kubchain.com/en), [Superteam Thailand](https://x.com/SuperteamTH) and indexed public event posts checked at start. Confirmed a one-day learn, build and pitch event on 15 Dec. Could not establish judging criteria, submission method, advance-code eligibility, required hosting or a wallet. Use the four goals from the brief, disclose preparation, and include a short event rebuild route. No official name established for either supplied mascot. Use Kubit and Echo.
- All four team Drive files in `assets/mascots/` matched byte counts and signatures. Rendered four views and joint stress poses in Chrome, see local `work/rest.png` and `work/pose.png`. Both 1.90 tall, one skinned material, no clips, 4096² base and normal + 2048² metal/roughness. Kubit has 10,000 triangles, 32 joints, smile baked into the black screen. Big shoulder motions drag the head. Echo has 17,000 triangles, 34 joints and fused discs that distort with arm motion. Preserve chest mark. Correct weights, overlay screen and iridescent discs, add lamps and tools. Hardware in initial headless inspection was ANGLE Intel UHD D3D11. Report performance separately from normal Chrome.
- RPC [KUB Testnet](https://rpc-testnet.bitkubchain.io) answered 25925, 30 gwei, Geth v2.5.0-kub-node. Choose Paris and explicit legacy transactions. Run probe on local chain while unfunded. Windows npm cannot run the Unix postinstall of @foundry-rs/anvil. Use its pinned platform package directly.
- [ElevenLabs documentation index](https://elevenlabs.io/docs/llms.txt) read and saved under `work/research/`. No authenticated endpoint tests without a key. Local substitutes must be distinguishable in the manifest and the stage script.

## Current checkpoint

The pure Tier A game, six-floor mine, 100 BPM forge, shared DNA and bilingual lines are in `src/core/`. `scripts/sim.ts` tested three timing profiles across 3,000 simulated players and 9,733 dives after narrowing the dig to leave cavern space visible. All reached the reveal and all forged in under 60s. Median birth 44.4s and median lap 157.11s including menu + Hall inspection assumptions. The first economy paid for a tank too easily. Set the price to 42, tank to 80 and missed boss penalty to 1.2 after a simulation exposed repeat failures. No claim of human timing. See `work/simulation.json`.

01:43 — `npm run test:chain` passed all 16 offline tests including Paris legacy deploy, signed relay, retries, reorg, transfer, 4,845 recipes/grades, pagination and byte-identical metadata. See [chain guide](docs/CHAIN.md) for local gas, trust model and launch commands. Public deployment still blocked by 0 tKUB. KUBScan advertises standard JSON with v0.8.28+commit.7893614a. No proof of public verification yet.

Rebuilt assets in `public/models/` via `scripts/mascots.ts`. Kubit 839,272 bytes, Echo 1,475,976 bytes. Re-rendered four sides and stress poses. Kubit's corrected head weights keep the CRT rigid. Echo's arms are welded to the discs, causing tears, so build the animated Echo from the supplied reference with separate glass discs and fur. Next integrate WebGL, playable UI and audio, then script a complete browser lap. Keep this section current at milestones.
