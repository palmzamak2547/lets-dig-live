# Let's Dig

[Play the four-note challenge](https://lets-dig.palmzamak2547.workers.dev/?song=k37888936-s481659466-u&lang=en) or [start a new round](https://lets-dig.palmzamak2547.workers.dev/?song=mainnet&lang=en).

Strike the anvil four times. Watch the gems, repeat the melody, then dive and press Ping to find ore. No wallet required.

[Project guide](llms.txt), [game data](project.json), [JSON Schema](project.schema.json) and [source](https://github.com/palmzamak2547/lets-dig-live/tree/codex/source). Run `node scripts/check-project.mjs` for an offline replay.

[ทำนอง KUB Mainnet](https://lets-dig.palmzamak2547.workers.dev/?song=mainnet&lang=th) และ [โจทย์อ้างอิง](https://lets-dig.palmzamak2547.workers.dev/?song=k37888936-s481659466-u&lang=th)

[เล่นเกม](https://lets-dig.palmzamak2547.workers.dev) และ [ลองทำนองจาก KUB Testnet](https://lets-dig.palmzamak2547.workers.dev/?song=live)

[Play in English](https://lets-dig.palmzamak2547.workers.dev/en)

## อยากแก้เกม เริ่มตรงนี้

**[เปิดโค้ดเกม](https://github.com/palmzamak2547/lets-dig-live/tree/codex/source)** และ [คู่มือทีมภาษาไทย](https://github.com/palmzamak2547/lets-dig-live/blob/codex/source/CONTRIBUTING.md)

ใช้ Node.js 24 และ Git เปิดเทอร์มินัลแล้วรันสามบรรทัดนี้ได้เลย ไม่ต้องใช้คีย์

```sh
git clone -b codex/source https://github.com/palmzamak2547/lets-dig-live.git lets-dig
cd lets-dig
npm run team
```

ถ้าโคลนสาขานี้มาแล้ว ให้ตรวจงานค้างด้วย `git status` เมื่อพร้อมจึงใช้ `git fetch origin` แล้ว `git switch codex/source` เลือกฐาน Pull Request เป็น `codex/source`

## Release files

This branch supplies the Cloudflare production site and browser checks. Its public files are content addressed.
A game by Tipjai. Mascots belong to KUB Chain and ElevenLabs.
The melody uses public Mainnet data. A duet needs a confirmed Mainnet receipt. Pick requests stay in a separate local Testnet queue.

The game authors and brand owners retain their rights. Third-party license information is linked from the game.
