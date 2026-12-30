/** @jsxImportSource react */
import type { Metadata } from 'next'
import Kitchen from '@/screens/Kitchen'

export const metadata: Metadata = { title: 'Kitchen screen', description: 'Dishes to cook, oldest first.' }
export default function Page() {
  return <Kitchen />
}
