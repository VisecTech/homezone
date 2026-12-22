// No visible "Mealie" anywhere (Paul 22 Dec: "remove all reference to mealie"). Visits the sign-in pages and
// every page reachable from HomeZone's menus (signed in, as admin), lists every visible mention, and FAILS
// on any except the lowercase technical file names admins need (database path, import file names).
//   HZ_TOKEN=<token> node tests/no_mealie_check.mjs [base]   (base default: public site)
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
const BASE = process.argv[2] || 'https://homezone.uplink.net.au', exe = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell`
const inject = process.env.MENU_JS ? readFileSync(process.env.MENU_JS, 'utf8') : null
const b = await chromium.launch({ executablePath: exe })
const found = new Map()
async function scan(ctx, path) {
  const p = await ctx.newPage(); await p.goto(BASE + path, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(600)
  const r = await p.evaluate(() => {
    const out = []
    if (/mealie/i.test(document.title)) out.push('TAB TITLE: ' + document.title)
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n
    while ((n = w.nextNode())) { const el = n.parentElement; if (el.closest('script,style')) continue; if (/mealie/i.test(n.nodeValue) && el.getClientRects().length) out.push('TEXT: ' + n.nodeValue.trim().slice(0, 100)) }
    for (const a of document.querySelectorAll('a[href]')) if (/mealie/i.test(a.href) && a.getClientRects().length) out.push('LINK: ' + (a.textContent.trim() || '(icon)') + ' -> ' + a.href)
    for (const i of document.querySelectorAll('input,textarea')) if (/mealie/i.test(i.placeholder || '')) out.push('PLACEHOLDER: ' + i.placeholder)
    for (const im of document.querySelectorAll('img')) if (/mealie/i.test(im.src + im.alt)) out.push('IMG: ' + im.src)
    return { out, links: [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href')) }
  })
  for (const o of r.out) { if (!found.has(o)) found.set(o, new Set()); found.get(o).add(path) }
  await p.close(); return r.links
}
const anon = await b.newContext(); if (inject) await anon.addInitScript({ content: `document.addEventListener('DOMContentLoaded',()=>{${inject}})` })
for (const path of ['/login', '/forgot-password', '/register', '/reset-password']) await scan(anon, path)
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); if (inject) await ctx.addInitScript({ content: `document.addEventListener('DOMContentLoaded',()=>{${inject}})` })
await ctx.addCookies([{ name: 'mealie.access_token', value: process.env.HZ_TOKEN, url: BASE }])
const seen = new Set(), queue = ['/g/home', '/user/profile', '/admin/site-settings', '/household/mealplan/planner/view', '/shopping-lists', '/no-such-page']
while (queue.length && seen.size < 70) {
  const path = queue.shift(); if (seen.has(path) || /\/r\/|logout|\/api\/|^\/planner/.test(path)) continue; seen.add(path)
  for (const l of await scan(ctx, path)) if (!seen.has(l.split('?')[0])) queue.push(l.split('?')[0])
}
for (const [k, v] of found) console.log(k, '   on', [...v].slice(0, 4).join(' '), v.size > 4 ? `(+${v.size - 4})` : '')
const ALLOWED = /^TEXT: (sqlite:\/\/\/\/app\/data\/mealie\.db|mealie\.zip|mealie_alpha)$/
const bad = [...found.keys()].filter((k) => !ALLOWED.test(k))
console.log('pages scanned:', seen.size + 4)
console.log(bad.length ? `FAIL ${bad.length} visible Mealie reference(s)` : 'PASS no visible Mealie references (technical file names allowed)')
await b.close(); process.exit(bad.length ? 1 : 0)
