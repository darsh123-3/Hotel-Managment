import type { NextConfig } from 'next'

const secure = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Only this site may use the Bluetooth and USB receipt printers.
  { key: 'Permissions-Policy', value: 'bluetooth=(self), serial=(self), camera=(), microphone=(), geolocation=()' },
]

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  images: { formats: ['image/avif', 'image/webp'] },
  experimental: { optimizePackageImports: ['lucide-react'] },
  headers: async () => [
    { source: '/:path*', headers: secure },
    // The booking page may be shown inside the hotel's own website. Everything else may not be framed.
    { source: '/((?!book).*)', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
    { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
  ],
}
export default config
