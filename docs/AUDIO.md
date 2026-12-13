# Let's Dig audio operations

## Packaged build · 14 December 2026, Bangkok

No ElevenLabs credential was present when the build started. The run had **zero paid calls, zero credits spent and no account creations**. No authenticated subscription, voice, transcription, music or effects request was made. The provider checks below used local responses with the installed SDK.

All 82 entries in [the manifest](../public/audio/manifest.json) are labeled `fallback`. The package contains 21 effects, 3 interface sounds, 2 ambiences, 4 music beds and 52 vocal cues. The short vocal cues use original character syllables. The local Windows helper can speak the 26 Thai and 26 English scripts using installed voices. [Mix and rehearsal notes](MIX.md) explain how to listen and which words merit another check. Scribe could not review the 52 lines. A zero-length discrepancy list means no detected differences, and the separate `unverifiedLines` list shows which comparisons are still missing.

## Operator workflow

Use Node 24 and FFmpeg 8 on the build machine. Run commands from the project root. The packaged bank is ready for offline use without an account.

1. `npm run bake -- --estimate` prints credit reservations for a fresh single pass without calling the service. Allow for extra attempts and live cues. The displayed total is a planning figure.
2. To enable the provider after this run, put the key in `ELEVENLABS_API_KEY` and an intentional positive daily credit limit in `ELEVEN_DAILY_CAP` in the ignored `.env`. The default of zero keeps paid requests disabled. The original build had no starting quota, so the gate remains closed through 07:19:34 ICT on 14 December.
3. `npm run bake` uses the active provider when configured. The first priority is the anvil, sonar, low-air pulse, quench, awakening, fracture, reveal and four pitched minerals. Dialogue, adaptive beds and secondary variations follow. All existing outputs are hashed before any API request, including a quota read. The next unchanged invocation makes zero requests. `npm run bake -- --fallback` renders missing or changed sources locally.
4. Start or restart `npm run dev` and open [the local review desk](http://127.0.0.1:4317/review/index.html). Use either language, play the packaged clips, and compare local Windows speech when available. Search by cue, character or phrase. The Review filter includes mismatched and unchecked lines.
5. Edit a Thai or English field, select **Build command** and run the displayed command in PowerShell in this project. The command encodes only edited fields, writes [the overrides](../src/audio/lineEdits.json) and rerenders changed inputs. The two speakers of a dialogue share a take, so editing either updates their pair. Position timings and captions follow the new script. Restart the game after rendering. Rebuild with `npm run stage` before the presentation.
6. If room becomes available in the budget, `npm run bake -- --retry-missing` revisits fallback clips and missing Scribe checks. A transcript-only retry keeps the existing vocal take. A failed charge with uncertain billing remains reserved. Review the private ledger before manually addressing interrupted work.

The review desk has no generation action and never sends typed text to an API. Its local speech button sends only the original line ID and language. The terminal command is where the operator chooses to accept edits. A normal startup, audit, replay and idle sequence do not require a paid service.

## What the pipeline requests

The [ElevenLabs documentation index](https://elevenlabs.io/docs/llms.txt) and [model list](https://elevenlabs.io/docs/overview/models) were checked for this build. [Provider calls](../server/audio/provider.ts) use the pinned ElevenLabs SDK. The model is explicit on each endpoint that accepts it.

| Function | Model or operation | Intended use when enabled |
| --- | --- | --- |
| Sound generation | `eleven_text_to_sound_v3` | Timed one-shots, four mineral tones, looping rooms and the live alloy strike |
| Music | `music_v2_5` | Four instrumental beds. The Motherlode uses composition planning, detailed multipart output and six-stem separation. The ZIP reader enumerates actual entries and removes identified drums and vocals when possible. |
| Speech | `eleven_v4` | Baked bilingual lines with character timings. The opening and awakening can use a catalog reverb and microphone distance. |
| Dialogue | `eleven_v4` | One Kubit/Echo exchange per language, split at voice boundaries into independent cues |
| Voice design | `eleven_ttv_v3` | Bake-time names in slot order are `letsdig-echo`, `letsdig-kubit`, `letsdig-spirit` and `letsdig-bronze`. Creation stops when slots run out. |
| Live speech | `eleven_v4_turbo` | Seeded first words and scripted remarks derived from recorded dive or trade facts |
| Speech recognition | `scribe_v3` | Transcribe each generated spoken clip and compare lowercase NFC text while preserving Thai combining marks |
| Live agent | Outside Tier A | No agent, microphone session or conversation minutes are provisioned by this pipeline. |

The [local API](../server/audio/index.ts) accepts a validated DNA object or bounded values for the last floor, collapse and coin count. Unknown fields are rejected. A birth can return both, either or neither of a generated strike and a generated line. The mixer starts with the deterministic local sound while those requests are pending. A signature is cached once per recipe and seed, with a separate voice clip per language. Replays only read the disk cache. The service allows twelve generation requests per client and 48 total over a rolling minute.

## Credit controls and recovery

The [credit ledger](../server/audio/ledger.ts) is shared by the bake command and server in `.local/eleven/`. The build limit is 60% of known starting quota, which was unavailable for this run. A new period after the build starts at Bangkok midnight. Each reservation is bounded by both the daily cap and observed remaining subscription credits. The code does not count overdraft or pay-as-you-go capacity.

- `estimate-*-bake.json` and `estimate-*-live.json` record the plan before paid work. The default single pass reserved 12,028 credits in the offline estimate. No credits were actually reserved with ElevenLabs.
- `ledger.json` records local reservations before transmission. The request transport admits only known endpoints at `https://api.elevenlabs.io`, rejects redirects and disables automatic retries. Concurrent writers use one exclusive lock. The concurrency headers and service backoff are recorded.
- A reported `character-cost` replaces the hold. Missing cost headers and interrupted attempts keep the reservation. If the provider reports more than the hold, further calls for that period are blocked. Pricing is plan-dependent. Confirm the account's current terms before enabling the daily cap.
- The [pricing guide](https://elevenlabs.io/pricing), [timed sound pricing](https://elevenlabs.io/docs/overview/capabilities/sound-effects) and [voice design guide](https://elevenlabs.io/docs/eleven-creative/voices/voice-design/) informed the holds. The code reserves one credit per input character, at least 40 per timed effect with 40 per second, ten per second of transcription with a minimum of 30, and 50 per second each for composition and stem separation. These are conservative application settings. The voice estimate assumes four seconds per line. Actual transcript reservations use the decoded duration.
- `requests/` stores successful raw results by request hash, `voices.json` holds the operator's designed voice IDs, and `clips/` contains normalized live MP3s. Keep that directory private and persistent on the server. Never distribute a provider key to the client.
- An unclean shutdown can leave `credits.lock` or `bake.lock`. The file contains a process ID. If the process has stopped, check the last ledger entry, then remove only the stale lock. Keep the ledger and cache intact. Restarting with an unchanged request whose billing is uncertain cannot resubmit it automatically.

## Signal checks

[Mastering](../scripts/bake/master.ts) trims one-shot silence, corrects transcript offsets, measures EBU R128 loudness and true peak, checks spectral peaks with a Hann-window FFT and retunes the four minerals. Targets are −22 LUFS music, −26 ambience, −18 effects, −21 interface and −16 voice. Short impacts preserve peak headroom. A rejected output can be regenerated up to three attempts total. Where possible, a missing variation reuses a generated cue before local synthesis.

The first Vorbis loop renders exposed up to 704 extra decoded frames in Chrome. The six production loops use lossless 48 kHz FLAC. Chrome decoded the rooms to 460,800 frames and the beds to 921,600 frames. The rhythmic layer uses one-shots on the game's 100 BPM clock. Each loop's manifest entry reports the correlation of adjacent samples across an 8 ms splice window and the last-to-first step relative to neighboring differences. On the rehearsal bank, the minimum correlation was 0.991067. All six joins were auditioned. The loudest packaged true peak was −1.9 dBTP.

| Ore | Target | Measured fundamental | Error |
| --- | ---: | ---: | ---: |
| Chimeglass | C4 | 261.609 Hz | −0.110 cent |
| Sunbrass | E4 | 329.625 Hz | −0.013 cent |
| Moonpearl | G4 | 391.977 Hz | −0.081 cent |
| Night Opal | F♯4 | 369.975 Hz | −0.091 cent |

Run `node --import tsx --test tests/bake/*.test.ts` for the offline checks. They cover every public hash, measured pitch and beat length, the SDK's serialized request formats, voice slot exhaustion, late transcription, duplicate submission, budget failures, clip caching, invalid payloads and local HTTP behavior. `npm run verify:live` can spend credits and testnet gas when both services are configured. It reports the missing credentials or funds independently.
