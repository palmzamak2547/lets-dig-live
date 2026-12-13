/** Ordered for a partial-budget bake. The first entries carry the five big moments. */
export type SoundSpec = {
  id: string
  prompt: string
  seconds: number
  loop: boolean
  bus: 'music' | 'ambience' | 'effects' | 'interface'
  hz?: number
}

const fx = (id: string, seconds: number, prompt: string, hz?: number): SoundSpec => ({
  id, prompt, seconds, loop: false, bus: 'effects', ...(hz ? { hz } : {}),
})
const bed = (id: string, prompt: string): SoundSpec => ({
  id, seconds: 19.2, loop: true, bus: 'music',
  prompt: 'Eight bars, 4/4 at 100 bpm. Seamless ambient instrumental bed, no percussion or vocals. Hold a low C drone and open G fifth. Music box wonder at monumental scale. ' + prompt,
})
const room = (id: string, prompt: string): SoundSpec => ({
  id, seconds: 9.6, loop: true, bus: 'ambience', prompt,
})

export const catalog: SoundSpec[] = [
  fx('anvil', 3.8, 'A single immense bronze hammer strikes a resonant ancient anvil at the very start. An immediate cracking attack, physical low boom, sparkling metal ring decays into a dark cathedral. One hit only.'),
  fx('ping', 2.8, 'A single extraordinary sonar ping inside a luminous crystal grotto. Two pearl glass discs bloom in unison with a soft chirp and sweep through dark stone in widening ripples. Clear high musical hook, long low tail.'),
  fx('low', 0.58, 'One pair of close, hollow heartbeat thuds through a spacesuit. Body resonance around 92 Hz and just enough chest texture for small speakers. No continuous pulse.'),
  fx('quench', 1.6, 'White hot steel plunges into water. A deep metallic thunk immediately turns into a furious expanding steam cloud, flecks of bubbling water, a quick gasp, then a hard stop.'),
  fx('birth', 3.6, 'An enchanted tool awakens. A tiny point of light races upward into a luminous C major ninth glass chord with a breath of bowed vibraphone. Singular warm triumphant bloom, no voice.'),
  fx('break', 3.2, 'Colossal living crystal fractures in a single titanic hit. Low stone shockwave, bright cracking ice and hundreds of delicate fragments falling in a deep cave.'),
  fx('vista', 5.2, 'Cinematic reveal of a molten brass city. One swelling C major brass and organ chord with a radiant high bell and a warm wide tail. No drums.'),
  fx('ore0', 2.4, 'One clean pitched C4 chime, exactly 261.63 Hz. Silvery faceted glass rod struck with a felt mallet. Clear fundamental and short crystalline harmonics, dry isolated sample.', 261.625565),
  fx('ore1', 2.4, 'One clean pitched E4 chime, exactly 329.63 Hz. A tiny golden brass handbell tapped once. Strong pure pitch at the center and a warm buzzing overtone. Dry isolated sample.', 329.627557),
  fx('ore2', 2.9, 'One clear sustained G4 chime at exactly 392 Hz, like a caressed pearl singing bowl. Round liquid onset, breathy flute overtones, slow luminous decay. Dry isolated sample.', 391.995436),
  fx('ore3', 3.2, 'One pitched F sharp 4 chime at exactly 369.99 Hz. A dark opal vibrates with a soft bowed glass hum and finely beating high harmonics. Pure pitch, subtle shimmering decay, dry and isolated.', 369.994423),
  fx('rock', 0.64, 'Small crunchy quartz block crumbling under a miner’s tool, gravel popping, close dry chunky impact, very tight.'),
  fx('hammer', 0.95, 'One crisp metal tap on a glowing blank, woody clack followed by singing steel. Close, dry, satisfying with a soft body.'),
  fx('beat', 0.55, 'One rounded deep felt mallet pulse on a large wooden drum. Warm thump with an articulate rim click, dry and short.'),
  room('cave', 'Seamless atmosphere of a massive cathedral-like crystal cave. Cool air rushing through stone organ pipes, small glass water drops in the far distance, deep soft hum. No melody, no voices.'),
  bed('mineBed', 'Turquoise light ripples through underground organ pipes. Whispered bowed glass, very soft open choir-like synthesizer, floating high strings, minimal harmonic motion.'),
  bed('forgeBed', 'Subtle rising furnace warmth. Slow cello swells against sustained reed organ, glowing suspended seconds, close and intimate.'),
  bed('bossBed', 'Colossal dark tension without drums. Tremolo violas, breathy low brass, one sustained crystalline high harmonic above a deep pedal.'),
  bed('surfaceBed', 'Comforting first light in an ancient foundry. Airy harmonium, soft strings, warm woodwind harmonics, a gentle sense of discovery.'),
  room('foundry', 'Seamless air of a cavernous ancient bell foundry, slow forge fire breathing, tiny distant coals, soft sustained architectural bass, no voices or music.'),
  fx('bass', 1.45, 'One plucked double bass C2 exactly 65.4 Hz, softly rounded felt attack, clean acoustic decay, strong low harmonics, no other notes.'),
  fx('shimmer', 1.7, 'One delicate high shimmer of tiny glass particles sweeping up, glittering harmonic flecks, clear and weightless.'),
  fx('whoosh', 1.05, 'Fast rush down a stone shaft with a silk-like air whoosh passing from above to below and a soft low landing.'),
  fx('hurt', 0.72, 'A shadow swallows the air with a tight hollow vacuum snap, a downward metallic rasp and a single low padded hit.'),
  fx('breath', 1.5, 'Single strained inhale and soft release through a little mechanical oxygen regulator. Close textured air and a squeaking valve, no speech.'),
  fx('static', 0.82, 'Short old radio link interference. Sparse clusters of dry crackle, small broken signal cuts, low and restrained, no speech.'),
  fx('crackle', 0.54, 'A sharp hairline fissure racing through ice, one tight crystalline snap.'),
  { ...fx('coin', 0.88, 'Two tiny brass coins chime together and settle on wood. Bright, playful, pleasantly muted, isolated.'), bus: 'interface' },
  { ...fx('tick', 0.5, 'A small rounded wood bead knocking on a ceramic switch. One soft tactile click, very short and dry.'), bus: 'interface' },
  { ...fx('ui', 0.52, 'One little glass button chime with a springy mechanical click, soft friendly and concise.'), bus: 'interface' },
]
