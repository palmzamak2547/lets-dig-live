# Let's Dig audio operations

## Build packaged on 14 December 2026, Bangkok

The follow-up bake uses the team’s ElevenLabs account. The [manifest](../public/audio/manifest.json) contains **166 provider recordings** with no fallback. The 33 effects, 3 interface sounds, 4 ambiences and 8 music beds accompany 59 scripts in each language. The scripts cover both possible first words for each ore. The packaged cast works without credentials or an OS voice. Tracked files contain no provider voice IDs. See [the mixing notes](MIX.md).

Scribe checked all **118** spoken files. It matched 114 after punctuation and tag normalization. After three takes per flagged cue, four differences remain in the review desk. The two English pairs sound alike. The Thai readings were auditioned and still merit a native review, particularly the tool and anvil names.

| Cue | Script | Scribe |
| --- | --- | --- |
| voice.forgeReady.th | อีเต้อ | อีสเตอร์ |
| voice.hard.th | อีเต้อที่ทั่งยักษ์ | อีเตอร์ที่ถ้ำยักษ์ |
| voice.low.en | air | heir |
| voice.lost.en | haul | hall |

## Operator workflow

Use Node 24 and FFmpeg 8 on the build machine. Run commands from the project root. The packaged bank is ready for offline use without an account.

1. `npm run bake -- --estimate` prints credit reservations for a fresh single pass without calling the service. Allow for extra attempts and live cues. The displayed total is a planning figure.
2. To enable the provider after this run, put the key in `ELEVENLABS_API_KEY` and an intentional positive daily credit limit in `ELEVEN_DAILY_CAP` in the ignored `.env`. The default of zero keeps paid requests disabled.
3. `npm run bake` uses the active provider when configured. The first priority is the anvil, sonar, low-air pulse, quench, awakening, fracture, reveal and four opening minerals. Dialogue, adaptive beds and deeper strata follow. The baker checks reusable files by hash before any API request, including a quota read. The next unchanged invocation makes zero requests. `npm run bake -- --fallback` renders missing or changed sources locally.
4. Start or restart `npm run dev` and open [the local review desk](http://127.0.0.1:4317/review/index.html). Use either language, play the packaged clips, and compare local Windows speech when available. Search by cue, character or phrase. The Review filter includes mismatched and unchecked lines.
5. Edit a Thai or English field, select **Build command** and run the displayed command in PowerShell in this project. The command encodes only edited fields, writes [the overrides](../src/audio/lineEdits.json) and rerenders changed inputs. The two speakers of a dialogue share a take, so editing either updates their pair. Position timings and captions follow the new script. Restart the game after rendering. Rebuild with `npm run stage` before the presentation.
6. If room becomes available in the budget, `npm run bake -- --retry-missing` revisits fallback clips and missing Scribe checks. A transcript-only retry keeps the existing vocal take. A failed charge with uncertain billing remains reserved. Review the private ledger before manually addressing interrupted work.

The review desk has no generation action and never sends typed text to an API. Its local speech button sends only the original line ID and language. The terminal command is where the operator chooses to accept edits. A normal startup, audit, replay and idle sequence do not require a paid service.

## What the pipeline requests

The [ElevenLabs documentation index](https://elevenlabs.io/docs/llms.txt) and [model list](https://elevenlabs.io/docs/overview/models) were checked for this build. [Provider calls](../server/audio/provider.ts) use the pinned ElevenLabs SDK. The model is explicit on each endpoint that accepts it.

| Function | Model or operation | Intended use when enabled |
| --- | --- | --- |
| Sound generation | `eleven_text_to_sound_v3` | Timed one-shots, twelve mineral tones, looping rooms and the live alloy strike |
| Music | `music_v2_5` | Eight instrumental beds. All three Motherlodes use composition planning, detailed multipart output and six-stem separation. The ZIP reader enumerates actual entries and removes identified drums and vocals when possible. Invalid stems fall back to the original instrumental if it passes mastering. |
| Speech | `eleven_v4` | Baked bilingual lines with character timings. The opening and awakening can use a catalog reverb and microphone distance. |
| Dialogue | `eleven_v4` | One exchange between Kubit and Echo per language, split at voice boundaries into independent cues |
| Voice design | `eleven_ttv_v3` | Bake-time names in slot order are `letsdig-echo`, `letsdig-kubit`, `letsdig-spirit` and `letsdig-bronze`. Creation stops when slots run out. |
| Live speech | `eleven_v4_turbo` | Seeded first words and scripted remarks derived from recorded dive or trade facts |
| Speech recognition | `scribe_v3` | Transcribe each generated spoken clip and compare lowercase NFC text while preserving Thai combining marks |
| Live agent | [Optional Echo setup](AGENT.md) | Separate registration and opt-in microphone sessions. The bake never provisions an agent or purchases minutes. |

The [local API](../server/audio/index.ts) accepts a validated DNA object or bounded dive and trade facts through floor 36. Unknown fields are rejected. A birth can return the strike, the line, both or neither. The mixer starts with deterministic local sound while requests are pending. The service allows twelve generation requests per client and 48 total over a rolling minute.

The [signature template](../server/audio/live.ts) preserves the original four-ore pick prompt and cache address for version 1. Version 2 describes a pick, drill or hammer attack, the weights of all contributing minerals, and the dominant timbre and note. The twelve weights total 16. Each version, form, alloy, grade and seed has its own signature. Changing language reuses the strike and looks for a separate spoken clip. Hall replay only reads the cache. A missing bronze voice falls back to the designed spirit. Birth never creates a new voice.

## Credit controls and recovery

The [credit ledger](../server/audio/ledger.ts) is shared by the bake command and server in `.local/eleven/`. The authorized follow-up started with 161,542 remaining (60% limit of 96,925). A lower cap of 32,500 applied. The final quota snapshot was 152,268, a decrease of 9,274. The local ledger conservatively counted 20,312 across all attempts, including one live Thai birth with a signature. The manifest alone counts 15,351 for retained material and designs. The figures overlap. A new period after the build starts at Bangkok midnight. Each reservation is bounded by both the daily cap and observed remaining subscription credits. The code does not count overdraft or pay-as-you-go capacity.

- `estimate-*-bake.json`, `estimate-*-live.json` and `estimate-*-agent.json` record the plan before paid work. The offline estimate for a fresh pass is **24,548 credits**. This includes 4,785 for effects and ambience, 7,680 for composition, 2,880 for stems, 4,009 for speech and dialogue, 4,720 for transcription and 474 for voice design. A live strike adds a 48-credit hold for 1.2 seconds, plus a separate hold for the first words if available.
- `ledger.json` records local reservations before transmission. The request transport admits only known endpoints at `https://api.elevenlabs.io`, rejects redirects and disables automatic retries. Concurrent writers use one exclusive lock. The concurrency headers and service backoff are recorded.
- A reported `character-cost` replaces a generation hold. Missing cost headers and interrupted attempts keep the reservation. If the provider reports more than the hold, further calls for that period are blocked. An agent token keeps the full session hold even on a zero-cost response. The token is never cached. Pricing is plan-dependent. Confirm the account's current terms before enabling the daily cap.
- The [pricing guide](https://elevenlabs.io/pricing), [timed sound pricing](https://elevenlabs.io/docs/overview/capabilities/sound-effects) and [voice design guide](https://elevenlabs.io/docs/eleven-creative/voices/voice-design/) informed the holds. The code reserves one credit per input character, at least 40 per timed effect with 40 per second, ten per second of transcription with a minimum of 30, and 50 per second each for composition and stem separation. These are conservative application settings. The voice estimate assumes four seconds per line. Actual transcript reservations use the decoded duration. A longer instrumental increases the stem hold before upload. If it exceeds the cap, the original mix can still be used.
- `requests/` stores successful raw results by request hash, `voices.json` holds the operator's designed voice IDs, and `clips/` contains normalized live MP3s. Keep that directory private and persistent on the server. Never distribute a provider key to the client.
- An unclean shutdown can leave `credits.lock` or `bake.lock`. The file contains a process ID. If the process has stopped, check the last ledger entry, then remove only the stale lock. Keep the ledger and cache intact. Restarting with an unchanged request whose billing is uncertain cannot resubmit it automatically.

## Signal checks

[Mastering](../scripts/bake/master.ts) trims one-shot silence, corrects transcript offsets, measures EBU R128 loudness and true peak, checks spectral peaks with a Hann-window FFT and retunes all twelve minerals. Targets are −22 LUFS music, −26 ambience, −18 effects, −21 interface and −16 voice. Short impacts preserve peak headroom. A rejected output can be regenerated up to three attempts total. Where possible, a missing variation reuses a generated cue before local synthesis.

The first Vorbis loop renders exposed up to 704 extra decoded frames in Chrome. The twelve production loops use lossless 48 kHz FLAC. The 154 one-shots use Ogg Vorbis. Each room has 460,800 frames (16 beats) and each music bed has 921,600 frames (32 beats). The music loops blend two windows spaced four bars apart to keep a musical tail through the splice. Rhythmic strikes are scheduled by the game at 100 BPM. An unchanged bake returned zero renders and zero requests.

The loop splice metrics in the manifest have an 8 ms window. The lowest adjacent-sample correlation was 0.834394, the largest step was 2.354 times the local RMS difference and the highest packaged true peak was −1.3 dBTP. Each pitched ore uses material from its generated file. [The tuning pass](../scripts/bake/mineral.ts) preserves contact and shimmer and builds a stable fundamental from cycles aligned to the target note.

| Ore | Target | Measured fundamental | Error |
| --- | ---: | ---: | ---: |
| Chimeglass | C4 | 261.610 Hz | −0.103 cent |
| Sunbrass | E4 | 329.630 Hz | +0.013 cent |
| Moonpearl | G4 | 391.979 Hz | −0.073 cent |
| Night Opal | F♯4 | 370.072 Hz | +0.363 cent |
| Bell Copper | D4 | 293.670 Hz | +0.031 cent |
| Kiln Amber | A3 | 220.002 Hz | +0.016 cent |
| Steam Jade | B3 | 246.927 Hz | −0.103 cent |
| Heartfire | C♯4 | 277.266 Hz | +0.521 cent |
| Hushsteel | F3 | 174.610 Hz | −0.041 cent |
| Void Salt | A♭3 | 207.636 Hz | −0.136 cent |
| Sleep Quartz | B♭3 | 233.094 Hz | +0.090 cent |
| Last Light | E♭4 | 311.090 Hz | −0.206 cent |

Run `node --import tsx --test tests/bake/*.test.ts` for the offline checks. They cover every public hash, measured pitch and beat length, the SDK's serialized request formats, malformed stems, voice slot exhaustion, late transcription, duplicate submission, budget failures, version 1 cache compatibility and all 180 version 2 combinations of dominant ore, form and grade.

`npm run verify:live` can spend credits and testnet gas when both services are configured. It reports missing credentials or funds independently. The audio probe uses one fixed Thai Hushsteel drill with minerals from all three strata so later runs can reuse its cached birth.
