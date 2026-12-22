// Mealie's menu shows "Daily Planner" right under "Meal Planner", once, on desktop and phone, and it
// survives Mealie redrawing the page. Run after any Mealie upgrade:
//   HZ_TOKEN=<mealie token> node tests/menu_link_check.mjs [base]       (base default: public site)
// With MENU_JS=<file> the script is injected by the test instead of by nginx (pre-go-live).
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
const BASE = process.argv[2] || 'https://homezone.uplink.net.au'
const exe = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell`
const inject = process.env.MENU_JS ? readFileSync(process.env.MENU_JS, 'utf8') : null
const browser = await chromium.launch({ executablePath: exe })
let fails = 0
const check = (n, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? `  [${d}]` : ''}`) }
for (const [tag, vp] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp })
  await ctx.addCookies([{ name: 'mealie.access_token', value: process.env.HZ_TOKEN, url: BASE }])
  if (inject) await ctx.addInitScript({ content: `document.addEventListener('DOMContentLoaded',()=>{${inject}})` })
  const page = await ctx.newPage()
  const errs = []; page.on('pageerror', (e) => errs.push(e.message))
  await page.goto(`${BASE}/g/home`, { waitUntil: 'networkidle' })
  if (tag === 'phone') { const nav = page.locator('header button').first(); if (await nav.count()) await nav.click(); await page.waitForTimeout(500) }
  const order = async () => page.evaluate(() => [...document.querySelectorAll('a.v-list-item')].map((a) => a.getAttribute('href')))
  let hrefs = await order()
  const i = hrefs.indexOf('/household/mealplan/planner/view')
  check(`${tag}: Meal Planner link exists in Mealie's menu`, i >= 0)
  check(`${tag}: Daily Planner appears exactly once`, hrefs.filter((h) => h === '/planner').length === 1, hrefs.join(' '))
  check(`${tag}: it sits directly under Meal Planner`, hrefs[i + 1] === '/planner')
  check(`${tag}: it is labelled "Daily Planner"`, (await page.locator('a[href="/planner"] .v-list-item-title').allTextContents()).map((t) => t.trim()).includes('Daily Planner'))
  // Mealie redraws its menu on route changes: the link must come back, still once.
  await page.evaluate(() => { const a = document.querySelector('a[href="/shopping-lists"]'); a && a.click() })
  await page.waitForTimeout(1500)
  if (tag === 'phone') { const nav = page.locator('header button').first(); if (await nav.count()) await nav.click(); await page.waitForTimeout(500) }
  hrefs = await order()
  check(`${tag}: still there once after moving to Shopping Lists`, hrefs.filter((h) => h === '/planner').length === 1, hrefs.join(' '))
  check(`${tag}: no page errors`, errs.length === 0, errs.join(' | '))
  await ctx.close()
}
await browser.close(); process.exit(fails ? 1 : 0)
