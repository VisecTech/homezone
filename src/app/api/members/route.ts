import { gate } from '@/lib/guard'
import { householdMembers } from '@/lib/members'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Members of the viewer's household, each with their colour (their saved shift colour, or a
// distinct default by position so people differ before anyone has picked one).
export async function GET(request: Request) {
  const g = await gate(request)
  if ('error' in g) return g.error
  const members = await householdMembers(g.token, g.viewer.householdId)
  if (!members) return Response.json({ error: 'Could not read your household right now' }, { status: 502 })
  const ids = members.map((m) => m.id)
  const prefs = ids.length ? await sql`select user_id::text as id, shift_colour from user_prefs where user_id = any(${ids}::uuid[])` : []
  const saved = new Map(prefs.map((p) => [String(p.id), Number(p.shift_colour)]))
  const DEFAULTS = [4, 1, 7, 0, 2, 6, 3, 5] // orange, teal, purple, blue, green, pink, amber, red
  return Response.json({
    me: g.viewer.userId,
    members: members.map((m, i) => ({ ...m, colour: saved.get(m.id) ?? DEFAULTS[i % 8], hasColour: saved.has(m.id) })),
  })
}
