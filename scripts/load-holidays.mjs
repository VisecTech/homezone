// Replace one region's holidays from a reviewed file: node scripts/load-holidays.mjs db/holidays/nsw.json
// All-or-nothing: every row is checked first, then the region is swapped in one transaction.
import { readFileSync } from 'node:fs'
import postgres from 'postgres'

const file = process.argv[2]
const data = JSON.parse(readFileSync(file, 'utf8'))
const DATE = /^\d{4}-\d{2}-\d{2}$/
const fail = (m) => { console.error(`load-holidays: ${m}`); process.exit(1) }
if (!/^[A-Z]{2,3}$/.test(data.region ?? '')) fail('bad region')
const rows = data.holidays ?? []
if (rows.length < 10) fail(`only ${rows.length} rows: refusing to replace a region with so little`)
for (const h of rows) {
  if (!['public', 'school'].includes(h.kind)) fail(`bad kind ${h.kind}`)
  if (!DATE.test(h.startsOn) || !DATE.test(h.endsOn) || h.endsOn < h.startsOn) fail(`bad dates ${JSON.stringify(h)}`)
  if ((h.kind === 'school') !== ['E', 'W'].includes(h.division)) fail(`bad division ${JSON.stringify(h)}`)
}
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} })
const [{ db }] = await sql`select current_database() as db`
if (!db.startsWith('homezone_planner')) fail(`refusing database ${db}`)
await sql.begin(async (tx) => {
  await tx`delete from holidays where region = ${data.region}`
  for (const h of rows) {
    await tx`insert into holidays (region, kind, division, name, starts_on, ends_on, source)
      values (${data.region}, ${h.kind}, ${h.division}, ${h.name}, ${h.startsOn}, ${h.endsOn}, ${data.sources[h.kind]})`
  }
})
console.log(`${db}: ${data.region} now has ${rows.length} holidays (built ${data.built})`)
await sql.end()
