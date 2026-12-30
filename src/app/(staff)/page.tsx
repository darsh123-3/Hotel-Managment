/** @jsxImportSource react */
import type { Metadata } from 'next'
import Today from '@/screens/Today'

export const metadata: Metadata = { title: 'Today', description: 'What needs attention today: arrivals, departures, dues and alerts.' }
export default function Page() {
  return <Today />
}
