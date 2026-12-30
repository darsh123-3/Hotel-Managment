/** @jsxImportSource react */
import type { Metadata } from 'next'
import Accounts from '@/screens/Accounts'

export const metadata: Metadata = { title: 'Cash and accounts', description: 'Cash shifts, expenses and company dues.' }
export default function Page() {
  return <Accounts />
}
