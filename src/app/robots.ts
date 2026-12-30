import type { MetadataRoute } from 'next'
import { siteUrl } from '@/server/hotel'

/** Only the public booking page is for search engines. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: ['/book', '/_next/', '/icon.svg'], disallow: '/' }, sitemap: `${siteUrl}/sitemap.xml` }
}
