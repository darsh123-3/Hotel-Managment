/** @jsxImportSource react */
import type { Metadata } from 'next'
import Pos from '@/screens/Pos'

export const metadata: Metadata = { title: 'Restaurant', description: 'Tables, orders and food bills.' }
export default function Page() {
  return <Pos />
}
