/** @jsxImportSource react */
import type { Metadata } from 'next'
import Rates from '@/screens/Rates'

export const metadata: Metadata = { title: 'Rates and channels', description: 'Daily prices and booking channels.' }
export default function Page() {
  return <Rates />
}
