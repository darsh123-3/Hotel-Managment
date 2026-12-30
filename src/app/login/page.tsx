/** @jsxImportSource react */
import type { Metadata } from 'next'
import Login from '@/screens/Login'
import { Ready } from '@/ui/Ready'
import { PageSkeleton } from '@/ui/skeletons'

export const metadata: Metadata = { title: 'Sign in', description: 'Staff sign-in for the hotel.', robots: { index: false } }
export default function Page() {
  return <Ready fallback={<PageSkeleton />}><Login /></Ready>
}
