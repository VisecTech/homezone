import 'server-only'
import { firstNameOf } from './auth'

export type Member = { id: string; firstName: string }

// The people in the viewer's household. Mealie's /api/households/members needs the
// "manage household" permission (ordinary members get 403: found 22 Dec with a test
// account), so ask for the whole group, which any member may read, and keep only the
// viewer's own household here, on the server.
export async function householdMembers(token: string, householdId: string): Promise<Member[] | null> {
  try {
    const res = await fetch(`${process.env.MEALIE_URL ?? 'http://127.0.0.1:9100'}/api/groups/members?perPage=500`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { items?: Array<Record<string, unknown>> }
    return (body.items ?? [])
      .filter((u) => String(u.householdId) === householdId)
      .map((u) => ({ id: String(u.id), firstName: firstNameOf(String(u.fullName ?? ''), String(u.username ?? 'Someone')) }))
  } catch {
    return null
  }
}
