import { gate } from '@/lib/guard'
import { getShiftColour, setShiftColour } from '@/lib/entries'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const g = await gate(request)
  if ('error' in g) return g.error
  return Response.json({ shiftColour: await getShiftColour(g.viewer), firstName: g.viewer.firstName })
}

export async function PUT(request: Request) {
  const g = await gate(request)
  if ('error' in g) return g.error
  const body = (await request.json().catch(() => null)) as { shiftColour?: unknown } | null
  const c = body?.shiftColour
  if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c > 7) return Response.json({ error: 'Unknown colour' }, { status: 400 })
  await setShiftColour(g.viewer, c)
  return Response.json({ shiftColour: c })
}
