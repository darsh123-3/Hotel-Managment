/** @jsxImportSource react */
import type { Metadata } from 'next'
import Stock from '@/screens/Stock'

export const metadata: Metadata = { title: 'Stock', description: 'Items, requests, purchases and suppliers.' }
export default function Page() {
  return <Stock />
}
