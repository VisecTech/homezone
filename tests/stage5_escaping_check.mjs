// Typed text must render as text: an entry whose title/note are HTML must not create elements or run script.
import { chromium } from 'playwright-core'
const token = process.env.HZ_TOKEN, BASE = 'http://127.0.0.1:3091/planner'
const exe = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell`
const payload = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>'
const r = await fetch(`${BASE}/api/entries`, { method: 'POST', headers: { Cookie: `mealie.access_token=${token}`, Origin: BASE.replace('/planner', ''), 'Content-Type': 'application/json' },
  body: JSON.stringify({ kind: 'event', title: payload.slice(0, 80), personId: null, startsOn: '2026-12-22', endsOn: '2026-12-22', note: payload + ' [seed]' }) })
const { entry } = await r.json()
const browser = await chromium.launch({ executablePath: exe })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await ctx.addCookies([{ name: 'mealie.access_token', value: token, domain: '127.0.0.1', path: '/' }])
const page = await ctx.newPage()
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.locator('.desk button.item', { hasText: '<img' }).first().click()
await page.waitForTimeout(500)
const pwned = await page.evaluate(() => window.__pwned ?? 0)
const imgs = await page.locator('img[src="x"]').count()
const shown = await page.getByRole('dialog', { name: 'Entry details' }).textContent()
let fails = 0
const check = (n, ok) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n}`) }
check('typed HTML created no element', imgs === 0)
check('typed script did not run', pwned === 0)
check('typed HTML is shown as plain text', shown.includes('<img src=x'))
await fetch(`${BASE}/api/entries/${entry.id}`, { method: 'DELETE', headers: { Cookie: `mealie.access_token=${token}`, Origin: BASE.replace('/planner', '') } })
await browser.close(); process.exit(fails ? 1 : 0)
