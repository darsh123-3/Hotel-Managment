/** @jsxImportSource react */
import type { Metadata } from 'next'
import Events from '@/screens/Events'

export const metadata: Metadata = { title: 'Events', description: 'Halls, functions and quotations.' }
export default function Page() {
  return <Events />
}
