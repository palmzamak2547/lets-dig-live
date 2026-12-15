/** One localized card per public URL. The server fills in immutable paths
 * before crawlers or browsers download a single line of game code. */
export const linkMeta = {
  th: {
    title: "Let's Dig",
    description: 'ฟังเสียงแร่ ขุดให้ลึก แล้วตีอีเต้อที่มีเสียงเป็นของตัวเอง เล่นกับคูบิตและเอคโคได้เลยในเบราว์เซอร์',
    locale: 'th_TH',
    image: '/share-th.jpg',
    alt: "คูบิตถืออีเต้อหน้าเตาหลอมในเกม Let's Dig",
    path: '/',
    notice: 'ผลงานแฮกกาธอนของทีม Tipjai ใช้ KUB Mainnet และ Testnet มาสคอตเป็นของ KUB Chain และ ElevenLabs',
    fallback: 'ถ้าเกมไม่เปิด ลองเปิดลิงก์นี้ใน Chrome หรือ Safari',
    replay: 'ดูรอบเล่นจริง',
  },
  en: {
    title: "Let's Dig",
    description: 'Listen for ore, dig deeper and forge a pickaxe with a sound of its own. Play with Kubit and Echo right in your browser.',
    locale: 'en_US',
    image: '/share-en.jpg',
    alt: "Kubit holding a pickaxe beside the glowing forge in Let's Dig.",
    path: '/en',
    notice: 'An independent Tipjai hackathon game on KUB Mainnet and Testnet. The mascots belong to KUB Chain and ElevenLabs.',
    fallback: 'If the game won’t open, try this link in Chrome or Safari.',
    replay: 'Watch a recorded lap',
  },
} as const

type Language = keyof typeof linkMeta

/** Run on either the Vite shell or a previously localized copy. */
export function localizedShell(html: string, lang: Language, origin: string, paths: Readonly<Record<string,string>>) {
  if (origin && (!origin.startsWith('https://') || new URL(origin).origin !== origin)) throw Error('Expected an HTTPS origin')
  const file = (path: string) => {
    const value = paths[path]
    if (!/^\/[a-zA-Z0-9][a-zA-Z0-9.-]+$/.test(value)) throw Error('Missing share asset ' + path)
    return value
  }
  const meta = linkMeta[lang]
  const card = origin + file(meta.image)
  const url = origin + meta.path
  const other = linkMeta[lang === 'th' ? 'en' : 'th']
  const tags = [
    '<meta name="description" content="' + meta.description + '">',
    '<title>' + meta.title + '</title>',
    '<link rel="canonical" href="' + url + '">',
    '<link rel="describedby" type="application/json" href="' + origin + '/project.json">',
    '<link rel="describedby" type="text/plain" title="Project guide" href="' + origin + '/llms.txt">',
    '<script type="application/ld+json">' + JSON.stringify({
      '@context':'https://schema.org','@type':'VideoGame',name:meta.title,url,image:card,
      description:meta.description,inLanguage:['en','th'],genre:['Rhythm','Arcade'],
      author:{'@type':'Organization',name:'Tipjai'},isAccessibleForFree:true,
      gamePlatform:'Web browser',subjectOf:origin+'/project.json',
    }).replaceAll('<','\\u003c') + '</script>',
    '<link rel="alternate" hreflang="th" href="' + origin + linkMeta.th.path + '">',
    '<link rel="alternate" hreflang="en" href="' + origin + linkMeta.en.path + '">',
    '<link rel="apple-touch-icon" sizes="180x180" href="' + file('/apple-touch.png') + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="' + meta.locale + '">',
    '<meta property="og:locale:alternate" content="' + other.locale + '">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:title" content="' + meta.title + '">',
    '<meta property="og:description" content="' + meta.description + '">',
    '<meta property="og:image" content="' + card + '">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:type" content="image/jpeg">',
    '<meta property="og:image:alt" content="' + meta.alt + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + meta.title + '">',
    '<meta name="twitter:description" content="' + meta.description + '">',
    '<meta name="twitter:image" content="' + card + '">',
    '<meta name="twitter:image:alt" content="' + meta.alt + '">',
  ].join('\n    ')
  const fallback = '<section id="opening-help"><h1>' + meta.title + '</h1><p>' + meta.fallback + '</p>' +
    '<a href="' + file('/lap.mp4') + '">' + meta.replay + '</a><small>' + meta.notice + '</small></section>'
  const head = /<meta name="description"[^>]*>[\s\S]*?(?=\s*<link rel="license")/
  const help = /<section id="opening-help">[\s\S]*?<\/section>/
  if (!head.test(html) || !help.test(html)) throw Error('Missing link or fallback markup')
  return html.replace(/(<html\b[^>]*?\blang=")(?:th|en)"/, '$1' + lang + '"')
    .replace(head, tags).replace(help, fallback)
}
