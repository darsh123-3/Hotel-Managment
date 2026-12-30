/** @jsxImportSource react */
import type { Metadata } from 'next'
import Guests from '@/screens/Guests'

export const metadata: Metadata = { title: 'Guests', description: 'Guest records, who is staying now, and companies.' }
export default function Page() {
  return <Guests />
}
