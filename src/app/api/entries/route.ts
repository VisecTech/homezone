import { gate } from '@/lib/guard'
import { parseEntry, isDate, daysBetween } from '@/lib/validate'
import { householdMembers } from '@/lib/members'
import { listEntries, createEntry, setShiftColour } from '@/lib/entries'

export const dynamic = 'force-dynamic'
const bad = (status: number, error: string) => Response.json({ error }, { status })

export async function GET(request: Request) {
  const g = await gate(request)
  if ('error' in g) return g.error
  const u = new URL(request.url)
  const from = u.searchParams.get('from'), to = u.searchParams.get('to')
  if (!isDate(from) || !isDate(to)) return bad(400, 'from and to must be YYYY-MM-DD')
  const span = daysBetween(from, to)
  if (span < 0 || span > 100) return bad(400, 'Ask for at most 100 days')
  return Response.json({ entries: await listEntries(g.viewer, from, to) })
}

export async function POST(request: Request) {
  const g = await gate(request)
  if ('error' in g) return g.error
  const parsed = parseEntry(await request.json().catch(() => null))
  if (!parsed.ok) return bad(400, parsed.error)
  let personName = 'Everyone'
  if (parsed.value.personId) {
    const members = await householdMembers(g.token, g.viewer.householdId)
    if (!members) return bad(502, 'Could not check your household right now')
    const m = members.find((x) => x.id === parsed.value.personId)
    if (!m) return bad(400, 'That person is not in your household')
    personName = m.firstName
  }
  const entry = await createEntry(g.viewer, parsed.value, personName)
  if (parsed.value.kind === 'shift') await setShiftColour(g.viewer, parsed.value.colour)
  return Response.json({ entry }, { status: 201 })
}
