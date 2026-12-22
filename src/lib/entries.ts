import 'server-only'
import { sql } from './db'
import type { EntryInput } from './validate'
import type { Viewer } from './auth'

export type EntryOut = {
  id: string; kind: string; title: string; personId: string | null; personName: string
  startsOn: string; endsOn: string; startTime: string | null; endTime: string | null
  colour: number; note: string; addedBy: string; addedAt: string; canEdit: boolean
}

type Row = Record<string, unknown>
const toOut = (r: Row, viewer: Viewer): EntryOut => ({
  id: String(r.id), kind: String(r.kind), title: String(r.title),
  personId: (r.person_id as string | null) ?? null, personName: String(r.person_name),
  startsOn: String(r.starts_on), endsOn: String(r.ends_on),
  startTime: r.start_time ? String(r.start_time).slice(0, 5) : null,
  endTime: r.end_time ? String(r.end_time).slice(0, 5) : null,
  colour: Number(r.colour), note: String(r.note),
  addedBy: String(r.created_by_name), addedAt: new Date(String(r.created_at)).toISOString(),
  canEdit: String(r.created_by) === viewer.userId,
})

const COLS = sql`id, kind, title, person_id, person_name, to_char(starts_on,'YYYY-MM-DD') as starts_on,
  to_char(ends_on,'YYYY-MM-DD') as ends_on, start_time, end_time, colour, note, created_by, created_by_name, created_at`

// Every query below is pinned to the viewer's household; edits and deletes also to the viewer as creator.
export async function listEntries(viewer: Viewer, from: string, to: string): Promise<EntryOut[]> {
  const rows = await sql`select ${COLS} from entries
    where household_id = ${viewer.householdId} and starts_on <= ${to} and ends_on >= ${from}
    order by starts_on, start_time nulls first, created_at`
  return rows.map((r) => toOut(r, viewer))
}

export async function createEntry(viewer: Viewer, e: EntryInput, personName: string): Promise<EntryOut> {
  const [r] = await sql`insert into entries
    (household_id, kind, title, person_id, person_name, starts_on, ends_on, start_time, end_time, colour, note, created_by, created_by_name)
    values (${viewer.householdId}, ${e.kind}, ${e.title}, ${e.personId}, ${personName}, ${e.startsOn}, ${e.endsOn},
            ${e.startTime}, ${e.endTime}, ${e.colour}, ${e.note}, ${viewer.userId}, ${viewer.firstName})
    returning ${COLS}`
  return toOut(r, viewer)
}

export async function updateEntry(viewer: Viewer, id: string, e: EntryInput, personName: string): Promise<EntryOut | null> {
  const [r] = await sql`update entries set kind = ${e.kind}, title = ${e.title}, person_id = ${e.personId},
      person_name = ${personName}, starts_on = ${e.startsOn}, ends_on = ${e.endsOn}, start_time = ${e.startTime},
      end_time = ${e.endTime}, colour = ${e.colour}, note = ${e.note}, updated_at = now()
    where id = ${id} and household_id = ${viewer.householdId} and created_by = ${viewer.userId}
    returning ${COLS}`
  return r ? toOut(r, viewer) : null
}

export async function deleteEntry(viewer: Viewer, id: string): Promise<boolean> {
  const rows = await sql`delete from entries
    where id = ${id} and household_id = ${viewer.householdId} and created_by = ${viewer.userId} returning id`
  return rows.length === 1
}

// Tells "not yours" apart from "not there" for the error message only; never widens what can change.
export async function entryExistsInHousehold(viewer: Viewer, id: string): Promise<boolean> {
  const rows = await sql`select 1 from entries where id = ${id} and household_id = ${viewer.householdId}`
  return rows.length === 1
}

export async function getShiftColour(viewer: Viewer): Promise<number> {
  const [r] = await sql`select shift_colour from user_prefs where user_id = ${viewer.userId}`
  return r ? Number(r.shift_colour) : 0
}

export async function setShiftColour(viewer: Viewer, colour: number): Promise<void> {
  await sql`insert into user_prefs (user_id, shift_colour) values (${viewer.userId}, ${colour})
    on conflict (user_id) do update set shift_colour = excluded.shift_colour, updated_at = now()`
}
