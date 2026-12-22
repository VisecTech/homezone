import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

// For Uptime Kuma: 200 only when the database answers AND Mealie (which signs people in) answers.
export async function GET() {
  const checks: Record<string, boolean> = { db: false, mealie: false }
  try {
    const [r] = await sql`select 1 as ok`
    checks.db = r?.ok === 1
  } catch {}
  try {
    const res = await fetch(`${process.env.MEALIE_URL ?? 'http://127.0.0.1:9100'}/api/app/about`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    checks.mealie = res.ok
  } catch {}
  const ok = checks.db && checks.mealie
  return Response.json({ ok, ...checks }, { status: ok ? 200 : 503 })
}
