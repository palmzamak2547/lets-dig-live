const strings = {
  desk: ['ห้องเสียง', 'Audio desk'],
  back: ['กลับไปเล่น ↗', 'Back to game ↗'],
  title: ['ตรวจบทพากย์', 'Voice review'],
  clips: ['คลิปเสียง', 'Clips'],
  toCheck: ['รอตรวจ', 'Unchecked'],
  guide: ['เทียบเสียงในเกมกับเสียงอ่านของ Windows แล้วแก้บทได้ทั้งสองภาษา การกดฟังไม่มีค่าใช้จ่าย', 'Compare a cue with Windows speech, then edit either script. Playback is free.'],
  paid: ['ฟังเสียงพากย์ทั้งสองภาษา เทียบบทกับข้อความที่ถอดเสียงไว้ แล้วแก้เฉพาะบรรทัดที่ต้องการ', 'Listen in both languages, compare each transcript with the script and edit the lines that need work.'],
  all: ['ทั้งหมด', 'All'],
  check: ['รอตรวจ', 'Review'],
  changed: ['แก้ไขแล้ว', 'Edited'],
  speakers: ['ทุกตัวละคร', 'All speakers'],
  spirit: ['จิตวิญญาณ', 'Spirit'],
  search: ['ค้นหาบทหรือรหัส', 'Search lines or cue IDs'],
  cue: ['ตัวละคร', 'Speaker'],
  hint: ['กด Ctrl + Enter ในช่องบทเพื่อฟังเสียงเดิมอีกครั้ง เสียงจะเปลี่ยนหลังสร้างไฟล์ใหม่เท่านั้น', 'Press Ctrl + Enter in a script field to replay its existing audio. Changes take effect after the next bake.'],
  rebake: ['สร้างคำสั่งใหม่', 'Build command'],
  run: ['สร้างเสียงที่แก้ไข', 'Render your edits'],
  steps: ['คัดลอกคำสั่งนี้ไปรันในโฟลเดอร์เกม แล้วเปิดเกมใหม่ ระบบจะบันทึกบทและสร้างไฟล์ที่เปลี่ยน หากตั้งค่า ElevenLabs ไว้ ขั้นตอนนี้จะใช้เครดิตตามวงเงินที่กำหนด', 'Run the command in the game folder, then restart the game. It saves your scripts and renders changed files. A configured ElevenLabs account may use credits within its cap.'],
  close: ['ปิด', 'Close'],
  copy: ['คัดลอกคำสั่ง', 'Copy command'],
  copied: ['คัดลอกแล้ว', 'Copied'],
  manual: ['กด Ctrl + C', 'Press Ctrl + C'],
  play: ['เล่นหรือหยุด', 'Play or pause'],
  position: ['ตำแหน่งเสียง', 'Seek in clip'],
  ready: ['เลือกคลิปเพื่อฟัง', 'Select a clip to listen'],
  local: ['เสียง Windows', 'Windows voice'],
  fallback: ['เสียงแทน', 'Stand-in'],
  recorded: ['เสียงในเกม', 'Baked'],
  todo: ['ยังไม่ถอดเสียง', 'No transcript'],
  match: ['ตรงกับบท', 'Matches'],
  mismatch: ['ตรวจคำอ่าน', 'Check wording'],
  undo: ['คืนค่า', 'Undo'],
  textError: ['กรอกบทสั้น ๆ โดยไม่ใช้วงเล็บเหลี่ยมหรือเครื่องหมาย < >', 'Enter a line without angle or square brackets.'],
  empty: ['ไม่พบคลิปตามเงื่อนไขนี้', 'No clips match these filters.'],
  unavailable: ['ยังไม่มีเสียงอ่านในเครื่อง ลองฟังเสียงแทน', 'Windows speech unavailable. Try the stand-in clip.'],
  error: ['เปิดคลิปนี้ไม่ได้', 'Couldn’t load this clip.'],
  failed: ['อ่านรายการเสียงไม่ได้ ลองเปิดเกมใหม่', 'Couldn’t read the audio manifest. Restart the game.'],
}
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const el = (tag, text, cls) => {
  const n = document.createElement(tag)
  if (text) n.textContent = text
  if (cls) n.className = cls
  return n
}
const localHost = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
let locale = 0
const t = key => strings[key][locale]
const changes = new Map()
const views = []
const audio = new Audio()
const decoder = new OfflineAudioContext(2, 1, 48000)
const canvas = $('canvas')
const draw = canvas.getContext('2d')
let mode = 'all', cues = [], waveform = [], serial = 0, active, playing, preparedUrl
const unchecked = a => a.check !== 'match'
const fieldKey = a => a.line + '.' + a.lang
function showTrack(a, label) {
  $('#now').replaceChildren(el('strong', a.line), ' ', el('span', a.lang.toUpperCase()), ' ', el('span', label))
}
const shortTime = seconds => Number.isFinite(seconds) ? seconds.toFixed(1) + ' s' : '…'

function paint() {
  const fraction = audio.duration ? audio.currentTime / audio.duration : 0
  $('#position').value = Math.round(1000 * fraction)
  $('#time').textContent = shortTime(audio.currentTime)
  const width = canvas.width, height = canvas.height
  draw.clearRect(0, 0, width, height)
  draw.fillStyle = '#39545c'
  draw.fillRect(0, height / 2 - 1, width, 2)
  const step = width / waveform.length
  for (let i = 0; i < waveform.length; i++) {
    draw.fillStyle = i / waveform.length < fraction ? '#5ceed0' : '#507681'
    const bar = Math.max(3, waveform[i] * (height - 5))
    draw.fillRect(i * step, (height - bar) / 2, step - 3, bar)
  }
}

function wave(buffer) {
  const mono = buffer.getChannelData(0)
  const block = Math.ceil(mono.length / 195)
  const peaks = []
  for (let start = 0; start < mono.length; start += block) {
    let peak = 0
    for (let k = start; k < Math.min(start + block, mono.length); k++) peak = Math.max(peak, Math.abs(mono[k]))
    peaks.push(peak)
  }
  const max = Math.max(...peaks, .0001)
  return peaks.map(x => Math.sqrt(x / max))
}

function showPlayback() {
  $('#toggle').classList.toggle('pause', !audio.paused)
  active?.classList.toggle('active', !audio.paused)
  paint()
}
audio.onplay = audio.onpause = audio.onended = showPlayback
audio.ontimeupdate = paint
$('#position').oninput = () => { if (audio.duration) audio.currentTime = Number($('#position').value) / 1000 * audio.duration }
$('#toggle').onclick = () => {
  if (audio.paused) audio.play().catch(() => { $('#now').textContent = t('error') })
  else audio.pause()
}

async function play(a, local, button) {
  const token = ++serial
  audio.pause()
  active?.classList.remove('active')
  active = button
  playing = button.dataset.track
  $('#toggle').disabled = $('#position').disabled = true
  showTrack(a, button.textContent)
  try {
    if (!/^\/audio\/[\w.-]+\.(ogg|flac)$/.test(a.url)) throw new Error()
    const response = local
      ? await fetch('/api/local-voice/play', {
          method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'line', lang: a.lang, line: a.line })
        })
      : await fetch(a.url, { redirect: 'error' })
    if (!response.ok || response.status === 204) throw new Error()
    const blob = await response.blob()
    const decoded = await decoder.decodeAudioData(await blob.arrayBuffer())
    if (token !== serial) return
    waveform = wave(decoded)
    if (preparedUrl) URL.revokeObjectURL(preparedUrl)
    preparedUrl = URL.createObjectURL(blob)
    audio.src = preparedUrl
    $('#toggle').disabled = $('#position').disabled = false
    await audio.play()
  } catch {
    if (token === serial) $('#now').textContent = local ? t('unavailable') : t('error')
  }
}

function refresh() {
  const search = $('#find').value.trim().toLowerCase()
  const speaker = $('#speaker').value
  let visible = 0
  for (const { row, group } of views) {
    const speakerMatches = speaker === 'all' || speaker === group[0].speaker
    const modeMatches = mode === 'all' || group.some(a =>
      mode === 'changed' ? changes.has(fieldKey(a)) : unchecked(a))
    const searchMatches = group.some(a => [a.line, a.text, a.transcription, changes.get(fieldKey(a)), a.speaker]
      .some(x => x?.toLowerCase().includes(search)))
    row.hidden = !(speakerMatches && modeMatches && searchMatches)
    if (!row.hidden) visible++
  }
  $('#empty').hidden = visible > 0
  $('#empty').textContent = t('empty')
  $('[data-show="changed"]').replaceChildren(t('changed'), ' ', el('strong', String(changes.size)))
  $('#command').disabled = !changes.size || !!$('textarea[aria-invalid="true"]')
}

function voice(a) {
  const cell = el('div', '', 'voice')
  const tools = el('div', '', 'tools')
  tools.dataset.lang = a.lang.toUpperCase()
  const state = el('span', t({ match: 'match', review: 'mismatch' }[a.check] || 'todo'), unchecked(a) ? 'unverified' : 'match')
  const playButton = local => {
    const label = local ? t('local') : (a.fallback ? t('fallback') : t('recorded'))
    const button = el('button', label)
    if (!local) button.append(' ', el('span', shortTime(a.duration)))
    button.setAttribute('aria-label', [button.textContent, a.line, a.lang].join(' '))
    button.dataset.track = a.id + (local ? '.local' : '.baked')
    if (playing === button.dataset.track) {
      active = button
      active.classList.toggle('active', !audio.paused)
      showTrack(a, button.textContent)
    }
    button.onclick = () => play(a, local, button)
    tools.append(button)
    return button
  }
  const speech = localHost && a.fallback ? playButton(true) : undefined
  const stored = playButton(false)
  const input = el('textarea')
  input.rows = 2
  input.spellcheck = false
  input.lang = a.lang
  input.id = fieldKey(a)
  input.maxLength = 240
  input.setAttribute('aria-label', a.line + ' ' + a.lang)
  input.value = changes.get(input.id) ?? a.text
  const undo = el('button', t('undo'), 'undo')
  tools.append(state, undo)
  function update() {
    const text = input.value.trim()
    const changed = text !== a.text
    const invalid = !text || /[\u0000-\u001f<>[\]]/u.test(text)
    input.classList.toggle('changed', changed)
    input.setAttribute('aria-invalid', String(invalid))
    input.title = invalid ? t('textError') : ''
    undo.hidden = !changed
    if (changed) changes.set(input.id, text)
    else changes.delete(input.id)
  }
  update()
  input.oninput = () => { update(); refresh() }
  input.onkeydown = event => {
    if (event.ctrlKey && event.key === 'Enter') {
      event.preventDefault()
      ;(speech || stored).click()
    }
  }
  undo.onclick = () => { input.value = a.text; update(); refresh(); input.focus() }
  cell.append(tools, input)
  if (a.transcription && unchecked(a)) cell.append(el('div', 'Scribe\n' + a.transcription, 'check'))
  return cell
}

function render() {
  document.documentElement.lang = locale ? 'en' : 'th'
  document.title = locale ? "Let's Dig voice review" : "ตรวจบทพากย์ของ Let's Dig"
  $$('[data-i]').forEach(node => { node.textContent = t(node.dataset.i) })
  $('#locale').textContent = locale ? 'TH' : 'EN'
  $('#locale').lang = locale ? 'th' : 'en'
  $('#speaker').setAttribute('aria-label', t('speakers'))
  $('#find').placeholder = t('search')
  $('#find').setAttribute('aria-label', t('search'))
  $('#position').setAttribute('aria-label', t('position'))
  $('#toggle').setAttribute('aria-label', t('play'))
  if (!active) $('#now').textContent = t('ready')
  $('#guide').textContent = t(cues.some(a => a.fallback) ? 'guide' : 'paid')
  $('#total').textContent = cues.length
  $('#waiting').textContent = cues.filter(unchecked).length
  views.length = 0
  const rows = $('#rows')
  rows.replaceChildren()
  const groups = new Map()
  for (const a of cues) {
    if (!groups.has(a.line)) groups.set(a.line, [])
    groups.get(a.line).push(a)
  }
  for (const [id, group] of groups) {
    const row = el('article', '', 'row')
    const label = el('div', '', 'label ' + group[0].speaker)
    const actor = { echo: 'Echo', kubit: 'Kubit', spirit: t('spirit') }[group[0].speaker]
    label.append(el('strong', actor), el('code', id))
    row.append(label, ...group.sort((a,b) => b.lang.localeCompare(a.lang)).map(voice))
    rows.append(row)
    views.push({ row, group })
  }
  refresh()
}

$('#locale').onclick = () => { locale = 1 - locale; render() }
$('#find').oninput = $('#speaker').onchange = refresh
$$('[data-show]').forEach(button => {
  button.onclick = () => {
    mode = button.dataset.show
    $$('[data-show]').forEach(x => x.setAttribute('aria-pressed', String(button === x)))
    refresh()
  }
})

$('#command').onclick = () => {
  const patch = {}
  for (const [key, text] of changes) {
    const [line, lang] = key.split('.')
    patch[line] ??= {}
    patch[line][lang] = text
  }
  const bytes = new TextEncoder().encode(JSON.stringify(patch))
  const encoded = btoa(String.fromCharCode(...bytes)).replaceAll('/', '_').replaceAll('+', '-').replace(/=+$/, '')
  // Very large batches can exceed the Windows command-length limit inherited by npm.
  const pipe = /Win/i.test(navigator.platform) ? '' : 'printf %s '
  $('#shell').value = encoded.length < 6800 ? 'npm run bake -- --edits ' + encoded
    : pipe + "'" + encoded + "' | npm run bake \"--\" --edits-stdin"
  $('#copy').textContent = t('copy')
  $('#modal').showModal()
}
$('#copy').onclick = async () => {
  const command = $('#shell')
  try {
    await navigator.clipboard.writeText(command.value)
    $('#copy').textContent = t('copied')
  } catch {
    command.select()
    $('#copy').textContent = t('manual')
  }
}
paint()
render()
try {
  const response = await fetch('/audio/manifest.json', { cache: 'no-store', redirect: 'error' })
  if (!response.ok) throw new Error()
  const data = await response.json()
  cues = Object.values(data.assets).filter(a => a.bus === 'voice')
  if (!cues.length) throw new Error()
  render()
} catch {
  $('#empty').hidden = false
  $('#empty').textContent = t('failed')
}
