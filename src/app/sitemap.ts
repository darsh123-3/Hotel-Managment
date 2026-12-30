import type { MetadataRoute } from 'next'
import { siteUrl } from '@/server/hotel'

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${siteUrl}/book`, changeFrequency: 'daily', priority: 1 }]
}
