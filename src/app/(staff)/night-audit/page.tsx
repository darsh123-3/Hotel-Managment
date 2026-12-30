/** @jsxImportSource react */
import type { Metadata } from 'next'
import NightAudit from '@/screens/NightAudit'

export const metadata: Metadata = { title: 'Night audit', description: 'Close the hotel day.' }
export default function Page() {
  return <NightAudit />
}
