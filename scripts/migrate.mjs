// Applies db/NNN_*.sql in order, each once, each in its own transaction.
// Usage: DATABASE_URL=... node scripts/migrate.mjs  (refuses any database not named homezone_planner*)
import { readdirSync, readFileSync } from 'node:fs'
import postgres from 'postgres'

const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} })
const [{ db }] = await sql`select current_database() as db`
if (!db.startsWith('homezone_planner')) {
  console.error(`refusing to migrate database ${db}`)
  process.exit(1)
}
await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`
const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name))
const files = readdirSync(new URL('../db/', import.meta.url)).filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort()
for (const f of files) {
  if (done.has(f)) continue
  const body = readFileSync(new URL(`../db/${f}`, import.meta.url), 'utf8')
  await sql.begin(async (tx) => {
    await tx.unsafe(body)
    await tx`insert into schema_migrations (name) values (${f})`
  })
  console.log(`applied ${f}`)
}
console.log(`${db}: up to date (${files.length} migrations)`)
await sql.end()
