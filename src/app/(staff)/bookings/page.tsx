/** @jsxImportSource react */
import type { Metadata } from 'next'
import Bookings from '@/screens/Bookings'

export const metadata: Metadata = { title: 'Bookings', description: 'Upcoming, current and past bookings.' }
export default function Page() {
  return <Bookings />
}
