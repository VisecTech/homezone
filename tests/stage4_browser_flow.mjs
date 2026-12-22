// Click-through in a real browser: add an event, see it, edit it, delete it. Desktop and phone.
import { chromium } from 'playwright-core'
const token = process.env.HZ_TOKEN, BASE = 'http://127.0.0.1:3091/planner'
const exe = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell`
const browser = await chromium.launch({ executablePath: exe })
let fails = 0
const check = (name, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${d ? `  [${d}]` : ''}`) }
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop'
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 900 }, isMobile: phone, hasTouch: phone, timezoneId: 'Australia/Sydney' })
  await ctx.addCookies([{ name: 'mealie.access_token', value: token, domain: '127.0.0.1', path: '/' }])
  const page = await ctx.newPage()
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const root = page.locator(phone ? '.phone' : '.desk')
  const title = `Flow test ${tag} ${Date.now() % 100000}`
  await root.locator(phone ? 'button.fab' : 'button:has-text("+ Add entry")').click()
  const dlg = page.getByRole('dialog', { name: 'Add to Daily Planner' })
  await dlg.getByRole('button', { name: 'Event', exact: true }).click()
  await dlg.getByLabel('Title').fill(title)
  await dlg.getByRole('button', { name: 'Everyone' }).click()
  await dlg.getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(800)
  check(`${tag}: add dialog closes after save`, await dlg.count() === 0, errs.join(' | '))
  const item = root.locator(`button:has-text("${title}")`).first()
  check(`${tag}: new entry shows on the planner`, await item.count() === 1)
  await item.click()
  const det = page.getByRole('dialog', { name: 'Entry details' })
  check(`${tag}: details say "Added by HomeZone"`, (await det.textContent()).includes('Added by') && (await det.textContent()).includes('HomeZone'))
  await det.getByRole('button', { name: 'Edit' }).click()
  const ed = page.getByRole('dialog', { name: 'Edit entry' })
  await ed.getByLabel('Title').fill(title + ' edited')
  await ed.getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(800)
  check(`${tag}: edit saved and shown`, await root.locator(`button:has-text("${title} edited")`).count() === 1)
  await root.locator(`button:has-text("${title} edited")`).first().click()
  await page.getByRole('dialog', { name: 'Entry details' }).getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog', { name: 'Entry details' }).getByRole('button', { name: 'Yes, delete' }).click()
  await page.waitForTimeout(800)
  check(`${tag}: deleted entry gone`, await root.locator(`button:has-text("${title}")`).count() === 0)
  // someone else's entry: no Edit button
  await root.locator('button:has-text("Swim lesson")').first().click()
  const other = page.getByRole('dialog', { name: 'Entry details' })
  check(`${tag}: another person's entry has no Edit, shows lock note`, await other.getByRole('button', { name: 'Edit' }).count() === 0 && (await other.textContent()).includes('Only Test can edit'))
  check(`${tag}: no page or console errors`, errs.length === 0, errs.join(' | '))
  await ctx.close()
}
await browser.close()
process.exit(fails ? 1 : 0)
