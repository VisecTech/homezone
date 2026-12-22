import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import './globals.css'

export const metadata: Metadata = {
  title: 'Daily Planner · HomeZone',
  robots: { index: false, follow: false },
  icons: { icon: '/favicon.ico', apple: '/icons/apple-touch-icon.png' },
  manifest: '/manifest.webmanifest',
}
export const viewport: Viewport = { themeColor: '#E58325', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

// The saved theme is read on the server, so a dark-mode choice never flashes light first.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const t = (await cookies()).get('hzp_theme')?.value
  const theme = t === 'light' || t === 'dark' ? t : undefined
  return (
    <html lang="en-AU" data-theme={theme}>
      <body>{children}</body>
    </html>
  )
}
