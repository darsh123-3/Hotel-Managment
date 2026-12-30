/** @jsxImportSource react */
import type { Metadata } from 'next'
import Rooms from '@/screens/Rooms'

export const metadata: Metadata = { title: 'Rooms', description: 'Every room and its status.' }
export default function Page() {
  return <Rooms />
}
