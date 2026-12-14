# Echo's optional live companion

The game can run with the companion disabled. This build made **zero ElevenAgents account calls**. It created no agents and spent no minutes. The server blocks the original build through 07:19:34 Bangkok time on 14 December 2026. The tests use a local double.

## At the controls

After meeting Echo, press **C** in camp, the mine, at the stall or at the anvil. Choose a request or type `air`, `ชี้แร่หายาก`, `last dive` or `ฟังคอร์ด`. The field always stays local. The star appears when the ping reaches the requested ore. Air continues to run down. At the stall only, use **Sell surplus**, type or clearly say “sell surplus” or “ขายส่วนเกิน”. An unrecognized request leaves the inventory alone. The recognizer can make mistakes. Use the button when a sale matters.

On a configured laptop, choose **Connect mic to AI**, allow microphone access, wait for the timer and **hold V** or the onscreen talk button to speak. Release to mute. Close with **Esc**. Closing the panel, leaving the scene, changing language, hiding the page or reaching the cap ends the session. A brief disconnect can lose a remark. Text and local tools stay available.

The pinned browser SDK normally opens the microphone before its first notification. The browser adapter uses its connection factory to suppress that default track and publishes a Web Audio stream with a closed gain gate. The source track is disabled between pushes. Remote voice goes through the game's voice mix. Keep `npm run verify:voice` when updating SDK versions. It runs the real browser library against two synthetic signals in a local test room.

## Enable after the build

1. Keep the service on the same laptop as the game. In the ignored `.env`, set `ELEVENLABS_API_KEY` and the shared `ELEVEN_DAILY_CAP`. Reuse the [baked](AUDIO.md) `letsdig-echo` voice or set `ELEVEN_AGENT_VOICE_ID` to an existing voice you may use.
2. Set `ELEVEN_AGENT_MAX_MINUTES` to 1 to 5 whole minutes per session. Set `ELEVEN_AGENT_CREDITS_PER_MINUTE` to a **verified upper bound** for your plan, including voice, LLM usage, rounding and other charges. Both default to zero. Leave them at zero if the plan cannot supply a reliable bound. A token response does not reveal the final invoice.
3. Run `npm run agent:setup` once, then restart the server. This is the only registration command. It creates one private [ElevenAgent](https://elevenlabs.io/docs/eleven-agents/api-reference/agents/create) named `letsdig-echo-companion` and saves the ID and verified version in `.local/eleven/agent.json`. Repeating a completed setup makes no API calls. A failed readback can be retried. If creation itself was interrupted, check the account and [ledger](AUDIO.md) before any manual recovery. Preserve both files.

## What a session permits

Local `GET /api/agent/status` checks registration and budget without contacting ElevenLabs. Same-origin loopback `POST /api/agent/session` accepts only `{"lang":"th"}` or `{"lang":"en"}`. The server checks subscription quota, [reads back](https://elevenlabs.io/docs/eleven-agents/api-reference/agents/get) the private agent and pins its verified version in the [WebRTC token request](https://elevenlabs.io/docs/eleven-agents/api-reference/conversations/get-webrtc-token). The browser receives only a temporary token and maximum seconds. Neither tokens nor private configuration responses go to the request cache.

Each token holds the full minutes × configured rate in the same Bangkok-day ledger as the bake and live audio. The estimate is in `.local/eleven/estimate-YYYY-MM-DD-agent.json`. Early exits, ambiguous responses and zero-cost token headers never refund the hold. Until midnight the ledger also subtracts outstanding holds from the latest quota, even if the provider has partly settled them. This can leave unused credits. The agent enforces the duration, one concurrent call, no bursting and a daily conversation limit derived at setup. Clients cannot extend the duration. The ledger limits this application's reservations. It cannot control external account use or reconcile final agent charges.

The session uses Scribe v3 Live, GPT-4.1 mini and Eleven v4 Turbo. Only connect with the player's consent. Microphone audio, voice transcripts, `language`, `mine_summary`, context and tool results can reach ElevenLabs. The configuration disables voice recording and provider user memory, and requests one-day retention with audio and transcript deletion. Past dives come from the local game. Keep personal information and wallet data out of the conversation.

The six client tools are `echo_ping`, `echo_mark` (optional `ore`), `echo_alloy`, `echo_sell`, `echo_memory` and `echo_air`. Sales require an explicit request at the stall and cover only surplus. The API marks inline client tools as deprecated. If readback returns IDs, the server [checks each tool](https://elevenlabs.io/docs/eleven-agents/api-reference/tools/get) before use. Unverifiable settings, a changed version or insufficient credits prevent a new token.

Run `node --import tsx --test tests/bake/agent.test.ts` for offline SDK serialization, loopback, privacy, failure and budget checks. Live agent acceptance, voice quality, WebRTC connectivity and actual charges remain unverified.
