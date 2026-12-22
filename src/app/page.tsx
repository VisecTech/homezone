import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getViewer } from '@/lib/auth'
import Planner from './planner'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const viewer = await getViewer()
  if (!viewer) redirect('/signin')
  const t = (await cookies()).get('hzp_theme')?.value
  const theme = t === 'light' || t === 'dark' ? t : 'system'
  return <Planner firstName={viewer.firstName} household={viewer.household} initialTheme={theme} />
}
