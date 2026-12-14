import type { Page } from 'playwright-core'

// The first forge stays in demonstration until the player confirms.
export async function confirmForge(page:Page,confirm=()=>page.keyboard.press('Space')){
  const ready=page.locator('#hud[data-score="3"] .dock [data-do="strike"]')
  if(!await ready.isVisible())return
  await page.waitForTimeout(530)
  await confirm()
  await page.locator('#hud[data-score="0"]').waitFor({timeout:4000})
}
