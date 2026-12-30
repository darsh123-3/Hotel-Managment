/** @jsxImportSource react */
import type { Metadata } from 'next'
import Reports from '@/screens/Reports'

export const metadata: Metadata = { title: 'Reports', description: 'Every report, to print or open in Excel.' }
export default function Page() {
  return <Reports />
}
