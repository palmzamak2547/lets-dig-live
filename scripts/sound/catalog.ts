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
const bed = (id: string, prompt: string, key = 'Hold a low C drone and open G fifth. Music box wonder at monumental scale.'): SoundSpec => ({
  id, seconds: 19.2, loop: true, bus: 'music',
  prompt: 'Eight bars, 4/4 at 100 bpm. Seamless ambient instrumental bed, no percussion or vocals. ' + key + ' ' + prompt,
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
  bed('mineBed', 'An underground lake under midnight-blue crystal arches. Airy bass flutes and a warm, wide bed of muted strings in a single slowly breathing orchestral swell. Exclude bells, ticks, chimes, plucks, piano, ostinatos and melodic runs.', 'Sustain an uninterrupted low C and G pedal. Free-time, legato, weightless, still.'),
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
  fx('ore4', 3.1, 'One D4 bell copper strike at 293.665 Hz. Bright rough clapper, low vibrating copper plate and a beating minor third overtone. Clear sustained fundamental, dry and isolated.', 293.664768),
  fx('ore5', 1.96, 'One A3 kiln amber note at 220 Hz. A hollow ceramic bottle plucked by a warm wooden mallet with a springy rounded twang. Dry close sound, clean pitch.', 220),
  fx('ore6', 2.54, 'One B3 steam jade note at 246.942 Hz. Pure flute-like pitch through a polished jade pipe, little steam valve sound, airy jet, dry and isolated.', 246.941651),
  fx('ore7', 2.88, 'One C sharp 4 heartfire note at 277.183 Hz. A glowing brass reed emits a rich electric rasp with two radiant pulses on the sustained pitch, dry close sound.', 277.182631),
  fx('ore8', 1.78, 'One F3 hushsteel note at 174.614 Hz. A great steel tuning fork jolts, speaks with a hollow dark hum and is stopped by a glove. Powerful stable pitch, utterly dry.', 174.614116),
  fx('ore9', 2.21, 'One A flat 3 void salt note at 207.652 Hz. A tiny grainy salt shaker sound opens into a dark stopped organ pipe tone, flecks of salt tick against dry stone. Dry, strong pure centre.', 207.652349),
  fx('ore10', 3.32, 'One B flat 3 sleep quartz note at 233.082 Hz. A quiet singing crystal has a reverse mallet swell and soft undulating resonance, direct, no echo.', 233.081881),
  fx('ore11', 3.76, 'One E flat 4 last light note at 311.127 Hz. A single glowing pure fundamental, halos of rising flute harmonics and two points of brilliant octave light. Dry and isolated.', 311.126984),
  room('brassCave', 'Seamless submerged foundry atmosphere. Molten brass pours over a cliff, steam hisses slowly through valves, a distant gear train turns and a copper dome murmurs. No music or voices.'),
  bed('brassBed', 'Warm stately horns and an old pump organ. Slow swells in pairs, grit of breathing reeds, the light of a golden waterfall.', 'D major, D to B minor to G to suspended A.'),
  bed('brassBossBed', 'Low antiphonal brass calls. A tense swell of stopped horns leans against a great sustained valve organ, glinting trombone harmonics.', 'B minor, pedal B and F sharp.'),
  fx('brassBreak', 2.9, 'An enormous foundry bell splits open, both halves clanging down, immense cascade of glowing brass and bright escaping steam, abruptly choked off.'),
  fx('brassVista', 1.85, 'A lone enormous copper bell dropping in pitch, abruptly damped. The last wisp of steam vanishes into a soundless abyss. Extremely dry, no tail.'),
  room('hushCave', 'Seamless anechoic atmosphere. Very faint dry carbon dust sliding along black felt, close soft suit fabric moving, near silence with tiny tactile detail. No wind or echoes.'),
  bed('hushBed', 'Spare, dark and utterly dry. One felted bass string answers a low, lonely vessel flute. Spaces between breaths as if heard inside a helmet.', 'F minor with E flat and A flat.'),
  bed('hushBossBed', 'A ritual of muted cellos, a narrow unison splits in two then closes again, almost subsonic tension, close and dry.', 'F minor, alternating F and E flat.'),
  fx('hushBreak', 2.42, 'A great vacuum implodes in one sudden close thump with a startled rasp of black fabric and pinpricks of brittle snapping salt. Dry, anechoic, then nothing.'),
  fx('hushVista', 5.6, 'Sound comes flooding back from a distant single point. A high clear glass note blossoms into a joyful homecoming chord of open C major ninth, horns, woodwinds and glinting crystal harmonics.'),
]
