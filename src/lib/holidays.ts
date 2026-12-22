import 'server-only'
import { sql } from './db'
import type { Viewer } from './auth'

export type HolidayOut = { kind: 'public' | 'school'; name: string; startsOn: string; endsOn: string }

export async function listHolidays(viewer: Viewer, from: string, to: string): Promise<{ region: string; division: string; holidays: HolidayOut[] }> {
  const [s] = await sql`select region, division from household_settings where household_id = ${viewer.householdId}`
  const region = (s?.region as string) ?? 'NSW'
  const division = (s?.division as string) ?? 'E'
  const rows = await sql`select kind, name, to_char(starts_on,'YYYY-MM-DD') as starts_on, to_char(ends_on,'YYYY-MM-DD') as ends_on
    from holidays where region = ${region} and starts_on <= ${to} and ends_on >= ${from}
      and (kind = 'public' or division = ${division})
    order by starts_on, kind`
  return {
    region, division,
    holidays: rows.map((r) => ({ kind: r.kind as 'public' | 'school', name: String(r.name), startsOn: String(r.starts_on), endsOn: String(r.ends_on) })),
  }
}
