# The sound of Let's Dig

## At the venue

Start with `npm run stage` and use a normal Chrome window on the presentation laptop. Leave the system output at the venue operator's setting. Listen to a first strike, check the dialogue and low-air cue, then reset the cold open in the same window. A fresh Chrome process can take a moment to open its audio device on the first gesture. The player starts the sound. The page does not start a source during preload.

Stage Mode narrows the stereo image, removes rumble below 73 Hz, lifts speech presence, reduces room reflections and ducks music more strongly. In mono, each mineral still has a different pitch, envelope and visual response. The rehearsal measurements below describe digital audio. Test the physical PA separately in the room.

## What plays

The client decodes the files listed in `public/audio/manifest.json` at 48 kHz. See [the bake guide](AUDIO.md) for the provider, credit guard, review page and regeneration procedure. The initial build had no ElevenLabs credential. Every shipped audio file from that build is marked `fallback`. Treat the local bank as rehearsal material and listen again after a provider bake.

- Four musical beds last 32 beats each. Cave and foundry ambiences last 16 beats each. The game owns the 100 BPM clock and schedules the rhythmic parts from one-shots. The six loop assets use lossless FLAC because Chrome exposed up to 704 extra decoded frames on the first Vorbis masters. All six FLAC files decoded to their exact lengths in Chrome 148.
- The four minerals sound at C4, E4, G4 and F♯4. Each occupied bag slot contributes a note. The furnace plays the actual input proportions. The same pick DNA always yields the same layers, tuning, offsets and stereo positions. Hall playback starts immediately from those layers and may retrieve a previously cached signature. Its replay route never generates a new one.
- When enabled, a forge requests a signature and a language-specific line during the quench. A late effect can join later strikes. A generated voice never interrupts a line already playing. A runtime remark uses the server's fixed templates and bounded dive or trade facts.
- The music, ambience, effects, interface and voice buses share a limiter. The surface and cave have distinct convolution responses. Nearby creatures suppress the room and score. Decreasing oxygen reduces stereo width, reverb and high frequencies, breaks the link, and brings up the heartbeat. Zero air closes the whole output. The visor and disc inputs come from live Web Audio analysers.
- Lip motion uses the actual voice envelope. When provider timing exists, the client also exposes the current character index. The fallback estimates text position from the decoded clip duration.

## Local speech

When a spoken file is marked as a fallback, the loopback server can read its game script through [Windows' installed speech voices](https://learn.microsoft.com/en-us/uwp/api/windows.media.speechsynthesis.voiceinformation?view=winrt-28000). On this machine that included Thai Pattara and English Mark, Zira and David. The helper starts one hidden Windows PowerShell process with a limited environment. It accepts only game-derived sentences. No Windows voice data is packaged, and no audio is sent to a web TTS service. Local fixed lines may be cached in the ignored `.local/voices/` directory. The helper does not write dynamic facts or pick lines to that cache.

Without a suitable local voice, on a remote host or if PowerShell is unavailable, the offline package plays original wordless character syllables. The captions supply the words. These syllables are distinct from the intelligible Windows rehearsal speech and from a provider bake.

## Rehearsal checks

The December 14 Bangkok run heard the synthetic cue bank and all 26 Windows lines in each language. Request native Thai review, especially the pick name in `forgeReady` and `hard`, and the exclamation in `perfect`. Check English contractions in `shop` and the verb in `etched`. No Scribe comparison was possible without a provider key.

An isolated scripted Chrome 148 cue sequence recorded the post-limiter Stage Mode stream using MediaRecorder. FFmpeg measured the following values at a silence threshold of −50 dB.

| Rehearsal | Duration | Integrated | True peak | Range | Zero air | Birth hush |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Thai | 44.75 s | −15.8 LUFS | −1.9 dBTP | 6.8 LU | 1.15 s | 0.96 s |
| English | 44.76 s | −15.9 LUFS | −1.9 dBTP | 7.1 LU | 1.15 s | 0.97 s |

The Thai take includes a later adjustment to the cave bass notes. Different gameplay timing and the provider bake will change these measurements.

The local audit files live in `work/sound/` on the build machine. The automated offline checks in `tests/sound/` cover score timing, all pockets, changing arrangements, pressure and threat, DNA playback, bounded local speech inputs, input WAV handling, and the read-only replay and late generation paths.
