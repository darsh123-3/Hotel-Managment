/** @jsxImportSource react */
import type { Metadata } from 'next'
import Books from '@/screens/Books'

export const metadata: Metadata = { title: 'Account books', description: 'Ledgers, vouchers and balance sheet.' }
export default function Page() {
  return <Books />
}
