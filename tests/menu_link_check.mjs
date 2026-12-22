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
// Branding: the sign-in page (signed out) and the app bar (signed in) say HomeZone and show the house.
const MEALIE_LOGO = 'M8.1,13.34L3.91'
for (const [tag, signedIn, path] of [['sign-in page', false, '/login'], ['signed-in app bar', true, '/g/home'], ['page with recipe icons', true, '/g/home/r/create/new'], ['404 page (no logo spot: only checks recipe icons are left alone)', true, '/no-such-page']]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  if (signedIn) await ctx.addCookies([{ name: 'mealie.access_token', value: process.env.HZ_TOKEN, url: BASE }])
  if (inject) await ctx.addInitScript({ content: `document.addEventListener('DOMContentLoaded',()=>{${inject}})` })
  const page = await ctx.newPage()
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const r = await page.evaluate((logo) => ({
    // knife-and-fork outside the sign-in logo and top bar = Mealie's recipe icon; must be left alone
    recipeIcons: [...document.querySelectorAll('svg path')].filter((p) => !p.closest('.v-card .icon-avatar, header, .v-app-bar')).filter((p) => (p.getAttribute('d') || '').startsWith(logo)).length,
    housesOutside: [...document.querySelectorAll('svg path')].filter((p) => !p.closest('.v-card .icon-avatar, header, .v-app-bar')).filter((p) => p.getAttribute('d') === 'M10,20V14H14V20H19V12H22L12,2L2,12H5V20H10Z').length,
    titles: [...document.querySelectorAll('.v-toolbar-title__placeholder, .v-toolbar-title')].map((t) => t.textContent.trim()),
    mealieLogo: [...document.querySelectorAll('svg path')].filter((p) => (p.getAttribute('d') || '').startsWith(logo)).length,
    house: [...document.querySelectorAll('svg path')].filter((p) => p.getAttribute('d') === 'M10,20V14H14V20H19V12H22L12,2L2,12H5V20H10Z').length,
  }), MEALIE_LOGO)
  check(`${tag}: no title says "Mealie"`, !r.titles.some((t) => /mealie/i.test(t)), r.titles.join(' | '))
  if (!tag.startsWith('404')) check(`${tag}: a title says "HomeZone"`, r.titles.some((t) => t.includes('HomeZone')), r.titles.join(' | '))
  check(`${tag}: no knife-and-fork left in the logo spots`, r.mealieLogo - r.recipeIcons === 0, `${r.mealieLogo - r.recipeIcons} found`)
  if (!tag.startsWith('404')) check(`${tag}: house logo shown`, r.house - r.housesOutside >= 1)
  check(`${tag}: recipe icons elsewhere NOT turned into houses`, r.housesOutside === 0, `${r.housesOutside} houses outside logo spots, ${r.recipeIcons} recipe icons kept`)
  if (!signedIn) await page.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => {})
  await ctx.close()
}
await browser.close(); process.exit(fails ? 1 : 0)
