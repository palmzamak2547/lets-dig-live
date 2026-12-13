/**
 * Two offline effects on decoded samples. A silent input remains exactly silent.
 * The game never has to process individual PCM frames in its drawing loop.
 */
export type Colour = 'steel' | 'visor'

export function colourChannel(kind: Colour, source: Float32Array, target: Float32Array, sampleRate: number) {
  const phase = 2 * Math.PI / sampleRate
  let slow = 0, slower = 0, held = 0
  if (kind === 'steel') {
    // Strip out the keyboard-like fundamental, then put two sets of
    // inharmonic sidebands on the struck metal. Leave the attack unquantised.
    const alpha = 1 - Math.exp(-phase * 1070)
    for (let i = 0; i < source.length; i++) {
      const x = source[i]
      slow += alpha * (x - slow)
      slower += alpha * (slow - slower)
      const edge = x - 2 * slow + slower
      const t = i * phase
      const sidebands = .57 + .69 * Math.sin(197 * t) + .42 * Math.cos(367.3 * t)
      target[i] = Math.tanh((edge * sidebands * 2.62 + .054 * x) * 1.23)
    }
  } else {
    // The little CRT speaks through a narrow intercom. Parallel sample hold
    // preserves the leading consonants, especially important for Thai.
    const hop = Math.max(1, Math.round(sampleRate / 11_000))
    for (let i = 0; i < source.length; i++) {
      const x = source[i]
      if (i % hop === 0) held = Math.round(x * 61) / 61
      const sidebands = Math.sin(i * phase * 71)
      target[i] = x * .42 + held * (.49 + .52 * sidebands)
    }
  }
}

export function colourBuffer(ctx: BaseAudioContext, source: AudioBuffer, kind: Colour) {
  const out = ctx.createBuffer(source.numberOfChannels, source.length, source.sampleRate)
  for (let ch = 0; ch < out.numberOfChannels; ch++) {
    colourChannel(kind, source.getChannelData(ch), out.getChannelData(ch), source.sampleRate)
  }
  return out
}
