import 'server-only'
import { cookies } from 'next/headers'

// Who is signed in, as Mealie says. The planner holds no passwords: it forwards
// the visitor's own Mealie login token to Mealie's /api/users/self and trusts
// only Mealie's answer. Any failure means "not signed in" (fail closed).
export type Viewer = {
  userId: string
  fullName: string
  firstName: string
  householdId: string
  household: string
  groupId: string
}

const MEALIE = process.env.MEALIE_URL ?? 'http://127.0.0.1:9100'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function firstNameOf(fullName: string, fallback: string): string {
  // Names come from Mealie, not from us: drop control characters (a NUL makes Postgres refuse the row).
  const clean = (s: string) => s.replace(/[\u0000-\u001F\u007F]/g, ' ').trim()
  const first = clean(fullName).split(/\s+/)[0] || clean(fallback).split(/\s+/)[0] || 'Someone'
  return first.slice(0, 80) // the planner stores names in columns capped at 80
}

export async function viewerFromToken(token: string | undefined): Promise<Viewer | null> {
  if (!token || token.length > 4096) return null
  let res: Response
  try {
    res = await fetch(`${MEALIE}/api/users/self`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
  } catch {
    return null
  }
  if (!res.ok) return null
  let u: Record<string, unknown>
  try {
    u = (await res.json()) as Record<string, unknown>
  } catch {
    return null
  }
  const userId = String(u.id ?? '')
  const householdId = String(u.householdId ?? '')
  const groupId = String(u.groupId ?? '')
  if (!UUID.test(userId) || !UUID.test(householdId) || !UUID.test(groupId)) return null
  const fullName = String(u.fullName ?? u.username ?? '')
  return {
    userId,
    fullName,
    firstName: firstNameOf(fullName, String(u.username ?? 'Someone')),
    householdId,
    household: String(u.household ?? ''),
    groupId,
  }
}

export async function getViewer(): Promise<Viewer | null> {
  const jar = await cookies()
  return viewerFromToken(jar.get('mealie.access_token')?.value)
}
