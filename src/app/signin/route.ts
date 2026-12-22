// Mealie's sign-in page lives outside /planner, so it cannot be reached with
// next/navigation's redirect (which adds the basePath). A raw Location header can.
// No ?redirect=: Mealie would route /planner inside its own app and show its 404.
export const dynamic = 'force-dynamic'

export function GET() {
  return new Response(null, { status: 303, headers: { Location: '/login', 'Cache-Control': 'no-store' } })
}
