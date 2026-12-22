// Sign in through the real form, behind the nginx that rewrites Mealie's pages: must land signed in, STAY
// signed in after a reload, and the Daily Planner must see the same sign-in. Catches a page rewrite that
// renames Mealie's login cookie (review of 22f7941: nginx sub_filter ignores case).
//   PW=<admin password> node tests/signin_check.mjs [base]   (base default: public site)
import { chromium } from 'playwright-core'
const B = process.argv[2] || 'https://homezone.uplink.net.au', exe = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell`
const b = await chromium.launch({ executablePath: exe }); const ctx = await b.newContext(); const p = await ctx.newPage()
await p.goto(B + '/login', { waitUntil: 'networkidle' })
await p.locator('input[type=text],input[type=email]').first().fill('admin'); await p.locator('input[type=password]').fill(process.env.PW)
await p.locator('button:has-text("Login")').click(); await p.waitForTimeout(3000)
const cookies = (await ctx.cookies()).map((c) => c.name)
let fails = 0; const check = (n, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? `  [${d}]` : ''}`) }
check('after signing in, not left on the sign-in page', !/\/login/.test(new URL(p.url()).pathname), p.url())
check('only the real cookie name is used', cookies.includes('mealie.access_token') && !cookies.some((c) => /homezone\.access/i.test(c)), cookies.join(','))
await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1000)
check('still signed in after a reload', !/\/login/.test(new URL(p.url()).pathname), p.url())
await p.goto(B + '/planner', { waitUntil: 'networkidle' })
check('the Daily Planner sees the same sign-in', new URL(p.url()).pathname === '/planner', p.url())
await b.close(); process.exit(fails ? 1 : 0)
