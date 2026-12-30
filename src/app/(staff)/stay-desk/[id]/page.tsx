/** @jsxImportSource react */
import type { Metadata } from 'next'
import StayDesk from '@/screens/StayDesk'

export const metadata: Metadata = { title: 'Guest bill', description: 'Charges, payments and check-in for one stay.' }
export default function Page() {
  return <StayDesk />
}
