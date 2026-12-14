# The sound of Let's Dig

## At the venue

Start with `npm run stage` and use a normal Chrome window on the presentation laptop. Leave the system output at the venue operator's setting. Listen to a first strike, check the dialogue and low-air cue, then reset the cold open in the same window. A fresh Chrome process can take a moment to open its audio device on the first gesture. The player starts the sound. The page does not start a source during preload.

Stage Mode narrows the stereo image, removes rumble below 73 Hz, lifts speech presence, reduces room reflections and ducks music more strongly. In mono, each mineral still has a different pitch, envelope and visual response. The rehearsal measurements below describe digital audio. Test the physical PA separately in the room.

## Silent starts

The first four taps still count with sound off. A stored mute, master at zero, effects at zero or the mute key before the first blow must work even if the samples are late. A new Web Audio graph sets the gate and channels to the saved levels before the first attack. Changes during playback still ramp to avoid a click.

Run `npm run verify:attack -- --quiet=master`, then use `effects`, `muted` and `key` in place of `master`. Chrome holds back the audio bank and the models while the test inspects the destination stream. Peaks before the fix reached 0.11835 for zero master and 0.01026 for zero effects. Each of the four checks now measures less than 0.00001 over four taps. Use `npm run verify:attack -- --interactive` as the audible control.

## What plays

The bank holds 166 ElevenLabs clips at 48 kHz. The entry point carries a 12,000-byte pair of logarithmically encoded slices of the real anvil and its low body. It decodes those to 24 kHz mono in memory. A first strike can sound while the manifest, models and speaker responses are still loading. When the full takes are decoded the next strike uses their longer tails. No early attack is repeated. If several presses arrive with the audio clock stopped, scheduled attacks have at least 114 ms between them.

The three priority recordings total 80,358 bytes. The ordinary opening set contains 43 clips, including both versions of the first exchange. Stage and QA load all 166. Longer loops, scenes and dialogue stream as needed. On a slow connection the four opening blows count toward the game. Further taps practise the 100 BPM pulse until the mine is ready. Three room responses are built in a worker, and the dry signal is playable while they arrive.

The four Voice Design characters keep their natural speed. Kubit gets a short, quiet return from his visor. The spirit gets two low-level reflections and a high-cut tail. Switching languages leaves the current line alone, including a requested clip still loading. The next line uses the selected language. See [the bake guide](AUDIO.md) for the sources, transcript differences, budget and pitch measurements.

The four opening strikes climb in pitch against a long hall reflection. Eight musical beds last 32 beats each, and four ambiences last 16 beats each. The game owns the 100 BPM clock and schedules rhythmic parts from one-shots. The loops use FLAC because Chrome exposed up to 704 extra decoded frames on the first Vorbis masters. Chrome 148 decoded all twelve FLAC files to their exact lengths.

| Floors | Ore pitches in inventory order | Listen for | Motherlode |
| --- | --- | --- | --- |
| Floors 1 to 6 in Chime Caverns | C4, E4, G4, F♯4 | Bowed glass, water drops and a long crystal reflection | Six upward cracks open into the brass city. |
| Floors 7 to 20 in Brass Deeps | D4, A3, B3, C♯4 | Horns and pump organ over a turning 3+3+2 gear rhythm, with a shorter metallic reflection | Eight blows split the bell. Its last note cuts off in the Hush. |
| Floors 21 to 36 in Hush | F3, A♭3, B♭3, E♭4 | Bowed strings, a vessel flute and close fabric rustle with all room reflections closed | Ten impacts bring back a high voice. A short silence gives way to the opening glass and horns together. |

- A ping opens 1.48 seconds for the first ore replies at the stall. The window grows with distance and reach to just under two seconds. Noncritical tips wait. During speech, a softer ping and a 4.8 dB cut at 1,730 Hz in the effects leave room for Echo's warning. The ore fundamentals stay below the cut.
- Each reply traces the intervening mine cells. Distance reduces the level and brightness. Solid rock softens the attack and absorbs the higher partials. The ore keeps its tuning, position and timing. The last directional call remains clear through a wall.
- Every sweep reaches its last cell in at most 2.89 seconds, ahead of the 3.6-second cooldown. If it reached a rare mineral, the most valuable surviving rare vein gets one final directional call. A single sustained note marks the same column. Two taps indicate left, three right. The cue reuses that ore’s fundamental, adds its octave and reinforces the attack. The visual answer shows the mineral, note and live tile offsets. The final cue yields to danger.
- Each occupied bag slot contributes a note every bar. A full bag forms three overlapping lines with at most two ore notes starting on the same eighth. The crucible weights every fundamental by its share of the recipe.
- The recipe screen leaves space for the alloy chord. Firing brings back the full metronome. The quench lets off steam and briefly closes the output before the name. After the reveal, the foundry air and open fifth return at a lower level. No rhythmic notes run under the signature or during a pending etch.
- A short low-mid impact carries the anvil, struck rock and falling seal on small speakers. The tank has a double pulse. Its second beat comes closer as air falls. At the bank, urgent warnings fade and the weight of the haul sets the number of coins heard landing. A collapse gets the falling latch alone.
- Settings, drawers, switches and slider detents use short cuts from the same glass, iron and wood. The interface stays audible when the scene is paused and still passes through the master volume, mute, zero-air gate and limiter. A sale, oxygen valve and receiver have separate cues. A rejected transaction never plays its reward.
- The pick makes a single metallic contact. The drill spins up through five accelerating bites. The hammer lands low and rebounds at both edges. A wide cut plays the tool once and lets each struck vein answer. The same DNA always yields the same layers, tuning, offsets and stereo positions. Hall playback starts immediately from those layers and may retrieve a previously cached signature. Its replay route never generates a new one.
- When enabled, a forge requests a signature and a language-specific line during the quench. A late effect can join later strikes. A generated voice never interrupts a line already playing. A runtime remark uses the server's fixed templates and bounded dive or trade facts.
- The music, ambience, effects, interface and voice buses share a limiter. Nearby creatures suppress the room and score. Decreasing oxygen reduces stereo width, reverb and high frequencies, breaks the link, and brings up the heartbeat. Zero air closes the whole output. The visor and disc inputs come from live Web Audio analysers.
- Lip motion uses the actual voice envelope. When provider timing exists, the client also exposes the current character index. The fallback estimates text position from the decoded clip duration. `Sound.voiceRemaining` reports seconds of playback left and reserves up to one second while a line loads.

## Alternate browser codecs

Use `npm run release` for a public site. It runs the codec step before fingerprinting and precompression. In `dist-public/audio/`, the AAC index, the primary index and their media all have content hashes. Keep the private `work/pass2/ears/aac` cache between releases. The key covers the master, encoder and conversion parameters. Each hit verifies its output hash.

For a local codec check only, run `node --import tsx scripts/codec.ts dist work/codec` after `npm run build`. It adds `dist/audio/aac.json` and the alternate files using local FFmpeg and the checked-in masters. Keep `dist/` on loopback. See the [release guide](../DEPLOY.md) for public routes, types and caching.

The browser checks support for Vorbis and FLAC separately. A failed Web Audio decode can also trigger a switch. A browser that decodes both native formats never requests the AAC index. The optional index adds 14,580 bytes and the 166 alternates occupy 9,008,294 bytes on the host for this bake. A device that needs only AAC one-shots can still use the original FLAC loops.

One-shots reserve headroom for decoding, then recover their level in the mixer. The MP4 movie timescale is 48 kHz to preserve short tails. Each loop carries 2,048 frames from the opposite end on either side. Playback discards those frames and any AAC delay or padding, retaining exactly 460,800 or 921,600 frames. An offline FFmpeg decode recovered all 166 lengths. The bake analyser measured at most 0.51 cent of ore pitch error and a maximum loop step-to-RMS ratio of 3.221. These checks do not establish compatibility on a physical iPhone.

## Local speech

When a spoken file is marked as a fallback, the loopback server can read its game script through [Windows' installed speech voices](https://learn.microsoft.com/en-us/uwp/api/windows.media.speechsynthesis.voiceinformation?view=winrt-28000). On this machine that included Thai Pattara and English Mark, Zira and David. The helper starts one hidden Windows PowerShell process with a limited environment. It accepts only game-derived sentences. No Windows voice data is packaged, and no audio is sent to a web TTS service. Local fixed lines may be cached in the ignored `.local/voices/` directory. The helper does not write dynamic facts or pick lines to that cache.

The released bank includes all spoken cues. Windows narration is dormant when those recordings are present. For a trade or remembered dive, the offline game selects a prerecorded remark from the actual result. Exact values remain in the game UI. A delayed live request cannot replace a phrase halfway through.

## Listening checks

The fixed files total 574.153 seconds. The loudest individual base file measures −1.3 dBTP in the manifest. The twelve ore pitches are within 0.521 cent of target in the primary bank and 0.509 cent in the alternate AAC files. The largest loop boundary step divided by the RMS of successive sample differences is 2.354 in the master set and 3.221 after AAC decode and trimming. The digital level of a source file is separate from the final game mix.

The second pass reviewed all 59 Thai and 59 English lines by ear against their scripts and transcripts. Four transcript differences warranted another listen. The English pairs sound alike. The Thai readings of the pick and anvil names did not yield a clear alternate word. No replacement takes were ordered. The original transcriptions remain in the bank.

In the paired opening recordings, the 110 ms mono RMS levels of the four desk strikes were −15.6, −13.8, −14.2 and −13.7 dBFS. The phone layout gave −15.6, −14.3, −13.7 and −13.9 dBFS. The first desk strike had previously been 7.4 dB below the fourth. After balancing, the gap was 1.9 dB. These are digital captures. A phone layout does not model a phone speaker.

## Delivered Thai performance

The decoded 176.85 s AAC rehearsal measured −17.5 LUFS and −2.2 dBTP. The stereo MP3 measured −17.5 LUFS and −2.0 dBTP. The intentional drop before the first words stayed below −50 dB for 1.024 s. No decoded frame reached full scale in the two rehearsal files, the trailer, the fallback film or either comparison recording. These are file measurements. Use the operator check above in the room.

## Earlier full rehearsal before the second sound pass

This Stage run used the packaged cast and zero OS voices. The uncut Thai performance lasted 176.867 s, with an integrated level of −17.5 LUFS and a peak at −2.0 dBTP in the AAC export. The 48 kHz stereo MP3 measured −17.5 LUFS and −1.9 dBTP. The intentional pause between quench and birth measured 0.94 s below −50 dB. The mix leaves up to 1.55 s of the outgoing warning before the vista line at 1.85 s. Longer interruptions fade under the impact. Four Scribe differences are listed in [the audio guide](AUDIO.md). The Chrome rehearsal captures the game’s stereo signal after limiting. It cannot establish room acoustics or PA intelligibility.

## Previous reference takes before the ElevenLabs bake

An isolated Chrome 148 rehearsal recorded the post-limiter Stage Mode stream using MediaRecorder. Both takes included the cold open, all three seals, two births, Hall playback, a dense ping and loss of air. FFmpeg measured silence below −50 dB. The birth column shows the shorter of the two pauses.

| Rehearsal | Duration | Integrated | True peak | Range | Zero air | Birth hush |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Thai | 95.46 s | −16.6 LUFS | −1.6 dBTP | 5.7 LU | 1.45 s | 0.97 s |
| English | 95.45 s | −16.7 LUFS | −1.6 dBTP | 6.0 LU | 1.45 s | 0.97 s |

A separate comparison played three recipes with each form, then repeated double and triple impacts. It measured −16.6 LUFS and −2.2 dBTP. Different gameplay timing and the provider bake will change these measurements.

The local audit files live in `work/sound/` on the build machine. The version 1 comparison preserved the exact score for all 4,845 recipe and grade combinations. The version 2 check covered 15,030 combinations of pure and two-ore recipes, forms and grades. The local speech route returned 48 distinct first lines from the two alternatives per mineral in each language. Offline checks in `tests/sound/` cover timing, all pockets, changing arrangements, pressure and threat, DNA playback, bounded speech inputs, WAV handling, read-only replay and late generation.
