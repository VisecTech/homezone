import 'server-only'
import { cookies } from 'next/headers'
import { viewerFromToken, type Viewer } from './auth'

// Every API call goes through here.
// - Signed in? Mealie must recognise the visitor's own token (fail closed).
// - Changes (POST/PUT/PATCH/DELETE) must come from this site, as JSON. Mealie's cookie is
//   SameSite=Lax, and every *.uplink.net.au site counts as the SAME site for Lax, so without
//   this any of those sites could forge a change that carries the login.
export const SITE_ORIGIN = process.env.PLANNER_ORIGIN ?? 'https://homezone.uplink.net.au'

export type Gate = { viewer: Viewer; token: string } | { error: Response }

const json = (status: number, error: string) => ({ error: Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } }) })

export async function gate(request: Request): Promise<Gate> {
  const method = request.method.toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = request.headers.get('origin')
    if (origin !== SITE_ORIGIN) return json(403, 'Changes must come from HomeZone itself')
    const ct = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (method !== 'DELETE' && ct !== 'application/json') return json(415, 'Send JSON')
  }
  const token = (await cookies()).get('mealie.access_token')?.value
  const viewer = await viewerFromToken(token)
  if (!viewer || !token) return json(401, 'Not signed in')
  return { viewer, token }
}
