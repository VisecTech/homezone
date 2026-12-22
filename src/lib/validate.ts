// Pure input checks for an entry, shared by create and edit. No I/O here, so it is unit-testable.
export const KINDS = ['shift', 'leave', 'event'] as const
export type Kind = (typeof KINDS)[number]

export type EntryInput = {
  kind: Kind
  title: string
  personId: string | null
  startsOn: string
  endsOn: string
  startTime: string | null
  endTime: string | null
  colour: number
  note: string
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
// Control characters (incl. NUL, which Postgres text rejects with a 500) are refused outright.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isDate(s: unknown): s is string {
  if (typeof s !== 'string' || !DATE.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  const y = Number(s.slice(0, 4))
  return y >= 1900 && y <= 2100 && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5)
}

export function parseEntry(raw: unknown): { ok: true; value: EntryInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Expected an object' }
  const r = raw as Record<string, unknown>
  const kind = r.kind
  if (typeof kind !== 'string' || !(KINDS as readonly string[]).includes(kind)) return { ok: false, error: 'Unknown entry type' }
  const title = typeof r.title === 'string' ? r.title.trim() : ''
  if (title.length < 1 || title.length > 80) return { ok: false, error: 'Title must be 1 to 80 characters' }
  if (CONTROL.test(title)) return { ok: false, error: 'Title contains characters that cannot be saved' }
  const personId = r.personId == null || r.personId === '' ? null : r.personId
  if (personId !== null && (typeof personId !== 'string' || !UUID.test(personId))) return { ok: false, error: 'Unknown person' }
  if (!isDate(r.startsOn) || !isDate(r.endsOn)) return { ok: false, error: 'Dates must be YYYY-MM-DD' }
  const span = daysBetween(r.startsOn, r.endsOn)
  if (span < 0) return { ok: false, error: 'End date is before start date' }
  if (span > 366) return { ok: false, error: 'An entry can span at most a year' }
  const st = r.startTime == null || r.startTime === '' ? null : r.startTime
  const et = r.endTime == null || r.endTime === '' ? null : r.endTime
  if ((st === null) !== (et === null)) return { ok: false, error: 'Give both a start and an end time, or neither' }
  if (st !== null && (typeof st !== 'string' || !TIME.test(st) || typeof et !== 'string' || !TIME.test(et)))
    return { ok: false, error: 'Times must be HH:MM' }
  const colour = r.colour == null ? 0 : r.colour
  if (typeof colour !== 'number' || !Number.isInteger(colour) || colour < 0 || colour > 7) return { ok: false, error: 'Unknown colour' }
  const note = r.note == null ? '' : r.note
  if (typeof note !== 'string' || note.length > 500) return { ok: false, error: 'Note must be at most 500 characters' }
  if (CONTROL.test(note.replace(/[\n\r\t]/g, ''))) return { ok: false, error: 'Note contains characters that cannot be saved' }
  return {
    ok: true,
    value: { kind: kind as Kind, title, personId, startsOn: r.startsOn, endsOn: r.endsOn, startTime: st as string | null, endTime: et as string | null, colour, note: note.trim() },
  }
}
