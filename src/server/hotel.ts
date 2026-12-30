import 'server-only'
import type { RoomType, Settings } from '@/types'
import { seed } from '@/store/seed'

export interface HotelProfile { property: Settings['property']; booking: Settings['booking']; roomTypes: RoomType[] }

/**
 * What search engines and link previews may know about the hotel.
 * Until the backend exists this is the demo hotel. Afterwards, load it from the database here; no page has to change.
 */
export async function hotelProfile(): Promise<HotelProfile> {
  const { settings, roomTypes } = seed()
  return { property: settings.property, booking: settings.booking, roomTypes }
}
/** The public address, for search engines and share links. Your own setting comes first, then the address Vercel gives the site. */
const onVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (onVercel ? `https://${onVercel}` : 'http://localhost:5180')
