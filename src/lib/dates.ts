// Calendar dates as 'YYYY-MM-DD' strings, computed in UTC so a day is never shifted by a time zone.
export type Ymd = string

const toDate = (d: Ymd) => new Date(`${d}T00:00:00Z`)
const fromDate = (x: Date): Ymd => x.toISOString().slice(0, 10)

export function addDays(d: Ymd, n: number): Ymd {
  const x = toDate(d); x.setUTCDate(x.getUTCDate() + n); return fromDate(x)
}
export function diffDays(a: Ymd, b: Ymd): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 864e5)
}
/** Monday of the week containing d (Australian weeks start on Monday). */
export function weekStart(d: Ymd): Ymd {
  const dow = (toDate(d).getUTCDay() + 6) % 7
  return addDays(d, -dow)
}
export function monthStart(d: Ymd): Ymd { return `${d.slice(0, 7)}-01` }
export function addMonths(d: Ymd, n: number): Ymd {
  const x = toDate(monthStart(d)); x.setUTCMonth(x.getUTCMonth() + n); return fromDate(x)
}
/** The 6 x 7 grid of days shown for the month containing d, starting on a Monday. */
export function monthGrid(d: Ymd): Ymd[] {
  const first = weekStart(monthStart(d))
  return Array.from({ length: 42 }, (_, i) => addDays(first, i))
}
/** Today in the browser's own time zone. */
export function todayLocal(): Ymd {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', ...opts })
const fDow = fmt({ weekday: 'short' }), fDayMonth = fmt({ day: 'numeric', month: 'short' }), fLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
const fMonthYear = fmt({ month: 'long', year: 'numeric' }), fShort = fmt({ weekday: 'short', day: 'numeric', month: 'short' })
export const dow = (d: Ymd) => fDow.format(toDate(d))
export const dayNum = (d: Ymd) => String(Number(d.slice(8)))
export const dayMonth = (d: Ymd) => fDayMonth.format(toDate(d))
export const longDay = (d: Ymd) => fLong.format(toDate(d))
export const shortDay = (d: Ymd) => fShort.format(toDate(d))
export const monthYear = (d: Ymd) => fMonthYear.format(toDate(d))
/** "21 – 27 December 2026", or across months "28 December 2026 – 3 January 2027". */
export function weekLabel(start: Ymd): string {
  const end = addDays(start, 6)
  const f = fmt({ day: 'numeric', month: 'long', year: 'numeric' })
  if (start.slice(0, 7) === end.slice(0, 7)) return `${dayNum(start)} – ${f.format(toDate(end))}`
  return `${f.format(toDate(start))} – ${f.format(toDate(end))}`
}
export function inRange(d: Ymd, from: Ymd, to: Ymd) { return d >= from && d <= to }
