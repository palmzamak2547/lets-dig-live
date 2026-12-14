# The sound of Let's Dig

## At the venue

Start with `npm run stage` and use a normal Chrome window on the presentation laptop. Leave the system output at the venue operator's setting. Listen to a first strike, check the dialogue and low-air cue, then reset the cold open in the same window. A fresh Chrome process can take a moment to open its audio device on the first gesture. The player starts the sound. The page does not start a source during preload.

Stage Mode narrows the stereo image, removes rumble below 73 Hz, lifts speech presence, reduces room reflections and ducks music more strongly. In mono, each mineral still has a different pitch, envelope and visual response. The rehearsal measurements below describe digital audio. Test the physical PA separately in the room.

## What plays

The client decodes 166 ElevenLabs clips at 48 kHz from `public/audio/manifest.json`. The four Voice Design characters keep their natural speed. Kubit gets a short, quiet return from his visor. The spirit gets two low-level reflections and a high-cut tail. See [the bake guide](AUDIO.md) for the sources, transcript differences, budget and pitch measurements.

The four opening strikes climb in pitch against a long hall reflection. Eight musical beds last 32 beats each, and four ambiences last 16 beats each. The game owns the 100 BPM clock and schedules rhythmic parts from one-shots. The loops use FLAC because Chrome exposed up to 704 extra decoded frames on the first Vorbis masters. Chrome 148 decoded all twelve FLAC files to their exact lengths.

| Floors | Ore pitches in inventory order | Listen for | Motherlode |
| --- | --- | --- | --- |
| 1–6 · Chime Caverns | C4, E4, G4, F♯4 | Bowed glass, water drops and a long crystal reflection | Six upward cracks open into the brass city. |
| 7–20 · Brass Deeps | D4, A3, B3, C♯4 | Horns and pump organ over a turning 3+3+2 gear rhythm, with a shorter metallic reflection | Eight blows split the bell. Its last note cuts off in the Hush. |
| 21–36 · Hush | F3, A♭3, B♭3, E♭4 | Bowed strings, a vessel flute and close fabric rustle with all room reflections closed | Ten impacts bring back a high voice. A short silence gives way to the opening glass and horns together. |

- A ping opens 1.48 seconds for the first ore replies at the stall. The window grows with distance and reach to just under two seconds. Noncritical tips wait. If the ping arrives mid-sentence, the radio eases back about 2.6 dB and the usual speech cut on effects lifts. The air alarm and the seal keep priority.
- Every sweep reaches its last cell in at most 2.89 seconds, ahead of the 3.6-second cooldown. If it reached a rare mineral, the most valuable surviving rare vein gets one final directional call. A single sustained note marks the same column. Two taps indicate left, three right. The cue reuses that ore’s fundamental, adds its octave and reinforces the attack. The visual answer shows the mineral, note and live tile offsets. The final cue yields to danger.
- Each occupied bag slot contributes a note every bar. A full bag forms three overlapping lines with at most two ore notes starting on the same eighth. The crucible weights every fundamental by its share of the recipe.
- The quench briefly closes the output before the name. After the reveal, the foundry air and open fifth return at a lower level. No rhythmic notes run under the signature or during a pending etch.
- The pick makes a single metallic contact. The drill spins up through five accelerating bites. The hammer lands low and rebounds at both edges. A wide cut plays the tool once and lets each struck vein answer. The same DNA always yields the same layers, tuning, offsets and stereo positions. Hall playback starts immediately from those layers and may retrieve a previously cached signature. Its replay route never generates a new one.
- When enabled, a forge requests a signature and a language-specific line during the quench. A late effect can join later strikes. A generated voice never interrupts a line already playing. A runtime remark uses the server's fixed templates and bounded dive or trade facts.
- The music, ambience, effects, interface and voice buses share a limiter. Nearby creatures suppress the room and score. Decreasing oxygen reduces stereo width, reverb and high frequencies, breaks the link, and brings up the heartbeat. Zero air closes the whole output. The visor and disc inputs come from live Web Audio analysers.
- Lip motion uses the actual voice envelope. When provider timing exists, the client also exposes the current character index. The fallback estimates text position from the decoded clip duration. `Sound.voiceRemaining` reports seconds of playback left and reserves up to one second while a line loads.

## Local speech

When a spoken file is marked as a fallback, the loopback server can read its game script through [Windows' installed speech voices](https://learn.microsoft.com/en-us/uwp/api/windows.media.speechsynthesis.voiceinformation?view=winrt-28000). On this machine that included Thai Pattara and English Mark, Zira and David. The helper starts one hidden Windows PowerShell process with a limited environment. It accepts only game-derived sentences. No Windows voice data is packaged, and no audio is sent to a web TTS service. Local fixed lines may be cached in the ignored `.local/voices/` directory. The helper does not write dynamic facts or pick lines to that cache.

The released bank includes all spoken cues. Windows narration is dormant when those recordings are present. For a trade or remembered dive, the offline game selects a prerecorded remark from the actual result. Exact values remain in the game UI. A delayed live request cannot replace a phrase halfway through.

## Rehearsal checks

The new Stage run used the packaged cast and zero OS voices. The uncut Thai performance lasted 176.867 s, with an integrated level of −17.5 LUFS and a peak at −2.0 dBTP in the AAC export. The 48 kHz stereo MP3 measured −17.5 LUFS and −1.9 dBTP. The intentional pause between quench and birth measured 0.94 s below −50 dB. The mix leaves up to 1.55 s of the outgoing warning before the vista line at 1.85 s. Longer interruptions fade under the impact. Four Scribe differences are listed in [the audio guide](AUDIO.md). The Chrome rehearsal captures the game’s stereo signal after limiting. It cannot establish room acoustics or PA intelligibility.

## Previous reference takes · before the ElevenLabs bake

An isolated Chrome 148 rehearsal recorded the post-limiter Stage Mode stream using MediaRecorder. Both takes included the cold open, all three seals, two births, Hall playback, a dense ping and loss of air. FFmpeg measured silence below −50 dB. The birth column shows the shorter of the two pauses.

| Rehearsal | Duration | Integrated | True peak | Range | Zero air | Birth hush |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Thai | 95.46 s | −16.6 LUFS | −1.6 dBTP | 5.7 LU | 1.45 s | 0.97 s |
| English | 95.45 s | −16.7 LUFS | −1.6 dBTP | 6.0 LU | 1.45 s | 0.97 s |

A separate comparison played three recipes with each form, then repeated double and triple impacts. It measured −16.6 LUFS and −2.2 dBTP. Different gameplay timing and the provider bake will change these measurements.

The local audit files live in `work/sound/` on the build machine. The version 1 comparison preserved the exact score for all 4,845 recipe and grade combinations. The version 2 check covered 15,030 combinations of pure and two-ore recipes, forms and grades. The local speech route returned 48 distinct first lines from the two alternatives per mineral in each language. Offline checks in `tests/sound/` cover timing, all pockets, changing arrangements, pressure and threat, DNA playback, bounded speech inputs, WAV handling, read-only replay and late generation.
