import { gate } from '@/lib/guard'
import { isDate, daysBetween } from '@/lib/validate'
import { listHolidays } from '@/lib/holidays'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const g = await gate(request)
  if ('error' in g) return g.error
  const u = new URL(request.url)
  const from = u.searchParams.get('from'), to = u.searchParams.get('to')
  if (!isDate(from) || !isDate(to)) return Response.json({ error: 'from and to must be YYYY-MM-DD' }, { status: 400 })
  const span = daysBetween(from, to)
  if (span < 0 || span > 100) return Response.json({ error: 'Ask for at most 100 days' }, { status: 400 })
  return Response.json(await listHolidays(g.viewer, from, to))
}
