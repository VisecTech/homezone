import type { NextConfig } from 'next'

// Served at homezone.uplink.net.au/planner, beside Mealie (which owns every other path).
const config: NextConfig = {
  basePath: '/planner',
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
    ]
  },
}
export default config
