import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Atithi Hotel Manager', short_name: 'Atithi', start_url: '/', display: 'standalone', background_color: '#f4f7fb', theme_color: '#0b2b43',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  }
}
