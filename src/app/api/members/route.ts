import { gate } from '@/lib/guard'
import { householdMembers } from '@/lib/members'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const g = await gate(request)
  if ('error' in g) return g.error
  const members = await householdMembers(g.token, g.viewer.householdId)
  if (!members) return Response.json({ error: 'Could not read your household right now' }, { status: 502 })
  return Response.json({ members, me: g.viewer.userId })
}
