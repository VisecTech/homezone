// Screenshots of every planner screen, light + dark, desktop + phone; records console errors and CSP blocks.
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
const token = process.env.HZ_TOKEN, BASE = process.env.HZP_BASE ?? 'http://127.0.0.1:3091/planner'
const exe = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell`
const browser = await chromium.launch({ executablePath: exe })
const problems = []
async function shot(name, { phone = false, scheme = 'dark', themeCookie, act } = {}) {
  const ctx = await browser.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    deviceScaleFactor: phone ? 2 : 1, colorScheme: scheme, isMobile: phone, hasTouch: phone,
    timezoneId: 'Australia/Sydney', locale: 'en-AU',
  })
  const u = new URL(BASE)
  const cookies = [{ name: 'mealie.access_token', value: token, domain: u.hostname, path: '/' }]
  if (themeCookie) cookies.push({ name: 'hzp_theme', value: themeCookie, domain: u.hostname, path: '/planner' })
  await ctx.addCookies(cookies)
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: console: ${m.text()}`) })
  page.on('pageerror', (e) => problems.push(`${name}: pageerror: ${e.message}`))
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP blocked ${e.violatedDirective} ${e.blockedURI}`)))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  if (act) await act(page)
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${name}.png`, fullPage: !phone })
  await ctx.close()
}
const D = (p, sel) => p.locator('.desk').locator(sel)
const P = (p, sel) => p.locator('.phone').locator(sel)
await shot('d-week-dark')
await shot('d-week-light', { scheme: 'light' })
await shot('d-week-cookie-light-on-dark-system', { scheme: 'dark', themeCookie: 'light' })
await shot('d-month-dark', { act: (p) => D(p, 'button:has-text("Month")').click() })
await shot('d-detail-locked', { act: (p) => D(p, 'button.item:has-text("Late shift")').first().click() })
await shot('d-detail-mine', { act: (p) => D(p, 'button.item:has-text("Day shift")').first().click() })
await shot('d-add-dark', { act: (p) => D(p, 'button:has-text("+ Add entry")').click() })
await shot('d-holiday-detail', { act: (p) => D(p, 'button.bar:has-text("Christmas Day")').click() })
await shot('p-week-dark', { phone: true })
await shot('p-week-light', { phone: true, scheme: 'light' })
await shot('p-month-dark', { phone: true, act: (p) => P(p, 'button[aria-label="Switch to month view"]').click() })
await shot('p-add-dark', { phone: true, act: (p) => P(p, 'button.fab').click() })
await shot('p-detail-locked', { phone: true, act: (p) => P(p, 'button.p-item:has-text("Swim lesson")').first().click() })
await shot('p-menu', { phone: true, act: (p) => P(p, 'button[aria-label="Menu"]').click() })
await browser.close()
console.log(problems.length ? problems.join('\n') : 'no console errors, no CSP blocks')
