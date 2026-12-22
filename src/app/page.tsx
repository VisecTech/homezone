import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const viewer = await getViewer()
  if (!viewer) redirect('/signin')
  return (
    <main>
      <h1>Daily Planner</h1>
      <p data-testid="viewer">Signed in as {viewer.firstName} · household {viewer.household}</p>
    </main>
  )
}
