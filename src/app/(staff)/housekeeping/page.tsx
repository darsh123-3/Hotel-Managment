/** @jsxImportSource react */
import type { Metadata } from 'next'
import Housekeeping from '@/screens/Housekeeping'

export const metadata: Metadata = { title: 'Housekeeping', description: 'Rooms to clean, repairs and lost items.' }
export default function Page() {
  return <Housekeeping />
}
