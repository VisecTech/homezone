import { gate } from '@/lib/guard'
import { parseEntry } from '@/lib/validate'
import { householdMembers } from '@/lib/members'
import { updateEntry, deleteEntry, entryExistsInHousehold, setShiftColour } from '@/lib/entries'

export const dynamic = 'force-dynamic'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const bad = (status: number, error: string) => Response.json({ error }, { status })
type Ctx = { params: Promise<{ id: string }> }

// The update/delete queries themselves only touch rows this viewer created in this household.
// The existence check below only chooses between two refusals; it cannot make a change happen.
async function refusal(viewer: Parameters<typeof entryExistsInHousehold>[0], id: string) {
  return (await entryExistsInHousehold(viewer, id))
    ? bad(403, 'Only the person who added this entry can change it')
    : bad(404, 'Entry not found')
}

export async function PATCH(request: Request, { params }: Ctx) {
  const g = await gate(request)
  if ('error' in g) return g.error
  const { id } = await params
  if (!UUID.test(id)) return bad(404, 'Entry not found')
  const parsed = parseEntry(await request.json().catch(() => null))
  if (!parsed.ok) return bad(400, parsed.error)
  let personName = 'Everyone'
  if (parsed.value.personId) {
    const members = await householdMembers(g.token, g.viewer.householdId)
    if (!members) return bad(502, 'Could not check your household right now')
    const m = members.find((x) => x.id === parsed.value.personId)
    if (!m) return bad(400, 'That person is not in your household')
    personName = m.firstName
  }
  const entry = await updateEntry(g.viewer, id, parsed.value, personName)
  if (!entry) return refusal(g.viewer, id)
  if (parsed.value.kind === 'shift') await setShiftColour(g.viewer, parsed.value.colour)
  return Response.json({ entry })
}

export async function DELETE(request: Request, { params }: Ctx) {
  const g = await gate(request)
  if ('error' in g) return g.error
  const { id } = await params
  if (!UUID.test(id)) return bad(404, 'Entry not found')
  if (await deleteEntry(g.viewer, id)) return new Response(null, { status: 204 })
  return refusal(g.viewer, id)
}
