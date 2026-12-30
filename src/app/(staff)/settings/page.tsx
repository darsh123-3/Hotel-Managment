/** @jsxImportSource react */
import type { Metadata } from 'next'
import Settings from '@/screens/Settings'

export const metadata: Metadata = { title: 'Settings', description: 'Hotel setup and your own preferences.' }
export default function Page() {
  return <Settings />
}
