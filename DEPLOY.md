# Let's Dig production operations

[เล่นเกม](https://lets-dig.palmzamak2547.workers.dev) and [Play in English](https://lets-dig.palmzamak2547.workers.dev/en)

The production game serves Thai at the root and English at `/en`. Cloudflare Workers Static Assets serves the release, with the API at the same origin and a single D1 database called `lets-dig-guard`. For the health check, paste `https://lets-dig.palmzamak2547.workers.dev/healthz` directly into the address bar or use a command-line client. Navigation from a separate site or a saved report receives HTTP 403 by design. The [live version](https://lets-dig.palmzamak2547.workers.dev/version.json) supports direct links. The server signing path only supports KUB Testnet 25925. The optional [DigDuet](docs/CHAIN.md#digduet) client asks the player's wallet to send one reviewed engraving on KUB Mainnet 96. No production signing key is needed. On this release etches wait on the player's device. All sound comes from the approved bank. The server holds one secret named `DEVICE_SECRET`. It has no funded signer or ElevenLabs key.

## Immediate stop and counters

In the existing Cloudflare dashboard, open D1, then `lets-dig-guard`, then Console. Run this single statement to prevent **new** reservations for both providers on the next request. An already accepted transaction cannot be reversed.

```sql
UPDATE policy SET paused = 1 WHERE id = 1;
```

Keep the switch on while changing keys, funding or release. Returning to the shipped policy is safe at any time.

```sql
UPDATE policy SET paused = 1, credit_limit = 0, gas_limit_gwei = 0 WHERE id = 1;
SELECT paused, credit_limit, gas_limit_gwei FROM policy WHERE id = 1;
```

To change the daily limits, replace the two zeros with authorized whole **credits** and **gwei**, keeping the pause on. One tKUB is 1,000,000,000 gwei. Check the balances, authorized budget, pins and receipts first. Only after explicit authorization to spend, enable scheduling new work with `UPDATE policy SET paused = 0 WHERE id = 1;`. Test with zero limits using `npm run verify:edge -- --cap`. Restore the pause with the single statement above, then run `npm run verify:edge -- --paused`. An off-site operator can start the same workflow with the input `suite=policy`, wait for the observer step, briefly unpause with both caps at zero, then restore the pause. The observer reads all three states. There is no public switch endpoint. Policy changes require no redeployment.

Days turn at midnight in Bangkok. For readable daily counts use the following query. The budget columns include conservative holds. This can overstate the final bill. Keep them across releases, even if a reply was lost.

```sql
SELECT date(day * 86400, 'unixepoch') AS bangkok_day,
       sessions, errors, credits, gas_gwei,
       gas_gwei / 1000000000.0 AS tkub_reserved
  FROM usage ORDER BY day DESC LIMIT 14;
SELECT count(*) AS claims FROM holds;
SELECT count(*) AS approved, count(tx_hash) AS submitted FROM etch_approvals;
```

The health response includes today's counters, release, network, limits, pause, etching and audio status. A session is an anonymous start, including QA. The error count covers reports that reached the service. Offline events can be missing. For debugging, use the existing Worker real-time tail only. The Worker emits a route category, HTTP status and elapsed milliseconds. No payload, full URL, address, token or cookie belongs in the log. No paid sink, scheduled task or analytics extension is used.

## Publish another release

The live launch used the existing Cloudflare connection and the authenticated GitHub CLI. The connection does not log the local shell into Cloudflare. No permanent deployment token was exported or created. The following command is the standalone path for an operator who already has the two environment values in step 3. Check that access **before** making the Git push. A push alone never promotes the game.

1. Work in the original checkout. Use Node 24, FFmpeg, FFprobe, Chrome, npm, Git and the existing authenticated GitHub CLI. `npm run ready -- --install --browsers` checks the locked install and downloads only missing browsers. Local development uses `npm run dev`. Run `npm run fast -- src/main.ts` for the inner loop. Keep the current checkout, one dependency tree and one public output. The smaller `work/live/cdn.git` is a bare delivery object store.
2. Pause spending and leave both limits at zero. Confirm the service name `lets-dig`, the existing D1 binding `DB`, and the production hostname. The checked-in schema lives in `server/edge/schema.sql`. It was initialized once. Review later migrations as forward-compatible changes. Never recreate the daily ledger to deploy a build.
3. Keep secrets in the local ignored environment or the platform secret store. The private scan needs the local signer and provider references, including the original private audio environment on this machine. `LETSDIG_AUDIO_ENV` can specify its path. A clean local game needs neither. Never put keys in Vite variables. The connected Cloudflare deployment uses the existing authenticated account. The standalone command also works with a private, scoped `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the local ignored environment. It needs access to scripts, the account subdomain, the asset upload and D1 policy queries. Do not commit that file or paste token values into commands.
4. Run `npm run verify` before committing and check the clock. Commit only reviewed changes. From the clean revision use the following command for a new promotion.

```sh
npm run deploy:public
```

The command repeats the complete gate for the deployment, prepares a production bundle, scans private references and checks every release byte. `scripts/launch/repository.ts` pushes only public files and the independent verification kit to [the delivery branch](https://github.com/palmzamak2547/lets-dig-live/tree/codex/live). It downloads that exact Git revision, checks every SHA-256 value, retains old immutable content and passes the release to the [Cloudflare asset uploader](https://developers.cloudflare.com/workers/static-assets/direct-upload/). The Worker publishes first, then the versioned client. Keep preview subdomains off. Never publish the development tree, `dist/`, rehearsal features, local environment, signer data, verification archives or private history. `scripts/launch/bridge.ts` is the alternative one-use, encrypted upload handoff used with the connected Cloudflare service. No operator key passes through the delivery repository.

5. Check the ID in `/version.json` and `/healthz` against `work/live/ship/plan.json`. Then run the following acceptance checks. The fourth command dispatches an independent check on standard public GitHub runners. It starts the simulator and real browser drivers. Do not overlap runs on the same network.

```sh
npm run verify:edge
npm run verify:prod
npm run verify:resilience
gh workflow run check.yml --repo palmzamak2547/lets-dig-live --ref codex/live -f suite=all
```

Use `npm run verify:prod -- --4g --capture` for a fresh mobile profile. Measure first visual response, the first accepted stroke and the complete world separately. The first two must be below three seconds. `npm run verify:prod -- --in-app` emulates the five embedded browser profiles. For a local-only shortcut run `npm run verify:prod -- --local --record` once, then `npm run verify:prod -- --local --from=forge`. Never use a saved jump for live acceptance.

For the existing connected operator, run the full gate, `npm run launch:prepare` and `npm run launch:source` from a clean commit. Check the returned revision against `work/live/ship/source.json` and the ID in `plan.json` in that same directory. Use the authenticated Cloudflare connection to promote the Worker with the present database, secret and previous assets. Follow the binding and promotion order in `scripts/launch/cloudflare.ts`. Use `node --import tsx scripts/launch/bridge.ts` only with the connected uploader. The matching one-use offer and encrypted reply transfer the asset session without exposing a credential. Do not paste an upload session into a terminal or log. Complete the client promotion with the verified asset manifest, confirm previews are off, then run step 5. A failure before client promotion leaves the prior files in service.

Use the workflow run's immutable revision and time when recording the result. Confirm every required job succeeded, including the 20-player run, before marking a release as verified. The separate policy observer has no deployment credentials. Read the daily counters again after the pause is restored. Confirm both caps, both spend counters and all unexpected holds are zero on the recorded-only profile.

## Recovery

Pause new work first. Check the delivery commit, the Worker deployment and the version ID together. If the server step alone failed, verify the prior live ID before any retry. For a broken client, restore the last known good source with a reviewed Git revert, rerun the gate, commit the revert and publish forward. This retains immutable files for **both** sets of open tabs. Never force-push a previous branch, clear D1, or delete older objects. Use the dashboard's previous full Worker deployment only in an emergency. It may lack assets used by newer tabs, so follow it promptly with a forward promotion retaining both sets. Recheck status, one pending pick, recovery after closing the tab and the three engines.

## Secrets and optional provisioning

The public Hall can read the current KUB Testnet block without any signing credential. For a read-only Hall of deployed picks, first verify both contracts and use `npm run kub:check` to check the minter. Add the three plain text bindings `KUB_HALL`, `KUB_MINTER` and `KUB_RESERVE_WEI` together from the verified local descriptor. Keep the pause on and both limits at zero. The standalone promotion script checks those three existing bindings against this descriptor. Preserve them on both steps of a connected promotion too. Keep the operator's `contracts/deployment.json` and gas ledger on the deployment machine.

- For the anonymous device cookie, rotate `DEVICE_SECRET` using a fresh high-entropy value of at least 32 bytes under Worker settings as a secret. Publish the secret change and repeat the policy check. Old device cookies will be reissued. Network limits still apply. Do not retain the previous value in logs.
- If an approved sound budget is introduced later, first check the provider quota and existing local ledger. Keep all local generation and the agent off while using the edge ledger. Never let independent services spend the same quota. Set a restricted replacement `ELEVENLABS_API_KEY` privately in the approved location, revoke the prior credential and test the zero-cap fallback before resuming. Only the fixed sound-effect recipe can incur a new hold of 48 credits. Speech and first words stay local. Replayed effects read a verified cached clip. The provider and deployment are separate credentials.
- Do not mix live and smoke tools. Confirm the testnet balance and keep at least half of the starting balance for the event. With authorization and sufficient test funds use `npm run deploy` for the local signer and verify both contracts on the explorer. Use `-- --fresh` only for an explicitly approved new Hall when a previous one contains tests. Follow the local [chain instructions](docs/CHAIN.md#bring-the-hall-online). No faucet, mainnet or automatic top-up. Funding alone cannot enable relaying.
- To rotate a signer, stop the old service, reconcile pending receipts, provision a new testnet-only signer locally and deploy a new verified Hall with that minter. Preserve the old contract and records. Pin the verified address as `KUB_HALL`, the actual minter as `KUB_MINTER`, and an integer `KUB_RESERVE_WEI` at least half of the initial balance rounded up. Increase the floor after a top-up. Place the signing key only in the authorized secret store as `KUB_DEPLOYER_PRIVATE_KEY` if a hosted signer is later approved. Keep the deployment script's binding list in sync with these pins before publishing a provisioned profile. Revoke superseded access and do a zero-cap check first. Do not use a second process with the same signer.
- The optional edge signer only handles privately verified, unassisted etches. Validate the actual run and inventory independently, then use `approvedForge` in `server/edge/etch.ts` for the canonical recipe. Store the lowercase contract, canonical DNA, lowercase guest, verified recipe and expiry in milliseconds in `etch_approvals`. Leave the signing fields null. The browser cannot issue approvals. The server rechecks the signature, recipient, network, minter, name and gas, reserves a unique nonce and records the transaction hash before submission. Each quote allows at most 400,000 gas at 30 gwei. Uncertain receipts remain pinned for private reconciliation. Do not automatically resubmit. Other paid chain actions remain unavailable.
- Rotate a standalone deployment token in the same private environment, validate the replacement with a read-only account check and revoke its predecessor. For the existing Cloudflare or GitHub connections use their connected account controls. No deployment credential is a client variable or a GitHub workflow secret.

## Traffic and cost

Static game files use [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Browser transfers are served directly with no metered function in the normal media path. Web Audio fetches the immutable full buffer under `/bank/`. Canonical audio links under `/audio/` additionally serve byte seeks for native playback using the asset binding. Audio manifests, rigs, textures, fonts, scripts and the fallback movie use the CDN. Entry pages and the version marker are never sticky. Compressed scripts and text are negotiated by Cloudflare.

Use 12 dynamic calls per ten-minute visit as a planning allowance, including one start, polls and a few Hall interactions. Each request normally writes one network row and one device row. One additional write counts the start. Expiry, retries, errors, native range requests, longer sessions and other projects consume more quota. The shared limits are 240 requests per network and 45 per device per minute, with separate ceilings of 24 and 5 for potentially billable actions. Refusing one category never authorizes a billable action in the other.

| Visits per day | Dynamic calls per day | Normal application writes per day | Estimated incremental cost in 30 days |
| ---: | ---: | ---: | ---: |
| 100 | 1,200 | 2,500 | USD 0 |
| 1,000 | 12,000 | 25,000 | USD 0 |

This means **USD 0 per 1,000 players** in the current profile, with zero credits and zero tKUB. Estimates assume available included quota, one visit per player, no additional services, and modest retry traffic. The account subscription is private and this is not a bill. Check the account's existing use. The [Workers pricing table](https://developers.cloudflare.com/workers/platform/pricing/) lists 100,000 dynamic requests a day on Free. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) lists 5 million row reads and 100,000 row writes per day on Free. Public repository checks use [standard GitHub runners](https://docs.github.com/en/billing/concepts/product-billing/github-actions). There is no monitoring, scheduler or image optimization add-on. A future live-generation budget or new signer would change this estimate.

## Local and separate hosts

The local Node service and test chain remain usable. `npm run release` creates the host-independent `dist-public/` including compressed representations. To review a different operator-managed installation see the [Node hosting guide](docs/NODE-HOST.md). The Node service does not share the D1 ledger. Run it offline while the edge manages any allowance. Keep credentials private and do not run two signers for one account.
