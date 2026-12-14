# Foundry operations

The public release uses a static front end and **one Node 24 process** behind a same-host HTTPS reverse proxy. See [deployment and rollback](../DEPLOY.md) and [KUB Testnet setup](CHAIN.md). Keep the working tree, server settings, journals and keys outside the static root.

## Start with spending disabled

Build `dist-public/` and set these server variables. Replace the example host with your own. Run `npm start -- --public` from the project root. The public mode requires `dist-public/index.html`, binds only to loopback and refuses Stage, development and LAN flags.

```dotenv
PORT=4317
LETSDIG_PUBLIC_ORIGINS=https://game.example
LETSDIG_OFFLINE=0
ELEVEN_DAILY_CAP=0
KUB_DAILY_TKUB_CAP=0
```

Use canonical lowercase HTTPS origins separated by commas, with no wildcard, path or trailing slash. Serve the game and API under the **same browser origin**. For an Nginx proxy listening on the same machine, the following location belongs inside the intended HTTPS server block. A nondefault public port must also appear in the forwarded Host and the allowlist.

```nginx
location ~ ^/(api/|healthz$) {
    proxy_pass http://127.0.0.1:4317;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For "";
    proxy_set_header Forwarded "";
    client_max_body_size 4k;
}
location ^~ /ops { return 404; }
```

The TLS proxy must replace the client address and scheme itself. Keep Node private. GET and HEAD can omit Origin. Browser writes require an exact matching Origin. IP, short-lived signed browser cookie, signed guest and process limits are independent. Cookies can be cleared, so peer and global limits still apply. A browser cookie does not establish personal identity. Guest actions have their own EIP-191 proof. Public mode disables local OS voices and live companion tokens. The 166 packaged recordings remain available.

Request limits use a sliding 60-second window. The peer and browser columns each apply separately.

| API | Per IP | Per browser | Additional limit |
| --- | ---: | ---: | --- |
| Hall reads | 90 | 75 | 64 concurrent or cached query variants |
| Relay | 20 | 18 | 10 per guest for automatic actions and 10 for manual actions, 36 per process including at most 26 automatic |
| Audio reads | 180 | 120 | Includes status and generated clip reads |
| Replay | 120 | 90 | Cache only |
| New birth or echo | 12 | 10 | 48 per process, 16 distinct requests in flight |

The relay accepts up to 2 KiB of JSON. Audio requests accept up to 1 KiB. Matching Hall reads share work for 400 ms after completion, with invalidation on a confirmed relay. If automatic activity is throttled, let the game retry without clearing browser storage.

When another server serves static files, apply the public policy from `server/policy.ts` at that server too. Only names containing content fingerprints should receive a one-year immutable cache policy. Revalidate stable names, including the audio manifest. Serve the current HTML with `no-store`. Node negotiates matching Brotli and gzip sidecars and supports byte ranges for recorded media.

## Monitor the service

| Check | Expected behavior |
| --- | --- |
| `GET /healthz` | HTTP 200 with `{"ok":true}` means the handler is running. It makes no provider calls. |
| `GET /api/audio/status` | `enabled: false` means packaged playback. No generation or quota lookup. |
| `GET /api/chain/hall` | An online, read-only or offline result. Existing chain data remains readable when the signer or budget is unavailable and RPC is healthy. |
| [Local operator view](http://127.0.0.1:4317/ops/) | Open on the host or through a trusted SSH tunnel to the loopback port. Refresh for current usage, errors, fallbacks and timings. Forwarded requests are refused. |

The operator view flags usage at **80%** and at the daily limit. Amounts include uncertain holds. Counters start at process boot. Timings measure handler arrival to response finish. p95 uses the latest 128 samples per route. Public JSON logs report time, fixed route group, status, outcome and elapsed milliseconds for APIs and failures. They omit headers, addresses, query strings, bodies and exception text. The dashboard keeps the last twelve sanitized events. Restrict access to proxy logs separately.

## Control spending and recovery

- **Credits** require a server-only `ELEVENLABS_API_KEY` and a positive whole `ELEVEN_DAILY_CAP`. Generated voices also use the private voice library. Freshly generated clips require FFmpeg on PATH. Keep `.local/eleven/` on persistent storage. Requests reserve credits before dispatch. Uncertain responses retain their hold. Unexpected provider pricing pauses new spending pending review.
- **Gas** requires a funded, testnet-only `KUB_DEPLOYER_PRIVATE_KEY` and a positive decimal `KUB_DAILY_TKUB_CAP` in tKUB, with up to 18 fractional digits. The probe, deployment, live etch and game relay share this cap. It applies alongside the half-balance reserve. The journal holds the full maximum fee before broadcast, then recordsthe mined fee including reverted transactions. A pending transaction carries its hold across midnight. Keep `.local/kub/` and `contracts/deployment.json` with the same signer.
- Both limits reset at midnight in Bangkok. The independent on-chain Last Light supply resets at **00:00 UTC**. Missing, zero or invalid cap settings disable new spending. To pause spending, set both caps to zero and restart Node. `LETSDIG_OFFLINE=1` additionally disables public provider reads. Already broadcast transactions can still settle.
- If a journal is damaged, a lock persists or the clock moved backward, keep spending disabled and check the clock, volume and outstanding receipts. Restore consistent private state before restarting. Do not reset the journals to clear an alert. Protected reads may continue while a write is paused.

At 30 gwei, 1,000 players each making one World First, a safe best with an allocation, and one public etch would use **17.30562 to 17.30634 tKUB** in the measured Paris samples (576,854 to 576,878 gas per player), before caps. A release per player adds about 3.33291 tKUB. First-time deployment with the probe and hidden check adds about 0.13523 tKUB. Gas depends on state and calldata.

Packaged playback costs zero fresh credits. For 1,000 distinct cache misses, birth effects each reserve 48 credits and one first phrase reserves 15 to 26 Thai or 18 to 29 English credits. Together that is **63,000 to 74,000 Thai or 66,000 to 77,000 English** before caps, with both voices configured. Remarks add the length of each distinct generated line. Actual provider billing may vary. Prefer packaged dialogue, reuse content-addressed audio and keep etches voluntary.
