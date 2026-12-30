/** @jsxImportSource react */
import type { Metadata } from 'next'
import Calendar from '@/screens/Calendar'

export const metadata: Metadata = { title: 'Calendar', description: 'Bookings by room and date.' }
export default function Page() {
  return <Calendar />
}
