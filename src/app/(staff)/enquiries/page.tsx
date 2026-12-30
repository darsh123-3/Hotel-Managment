/** @jsxImportSource react */
import type { Metadata } from 'next'
import Enquiries from '@/screens/Enquiries'

export const metadata: Metadata = { title: 'Enquiries', description: 'People who asked but have not booked.' }
export default function Page() {
  return <Enquiries />
}
