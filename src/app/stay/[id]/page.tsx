/** @jsxImportSource react */
import type { Metadata } from 'next'
import GuestPortal from '@/screens/GuestPortal'
import { Ready } from '@/ui/Ready'
import { PageSkeleton } from '@/ui/skeletons'

// A private link for one guest. It must never appear in search results or leak through the Referer header.
export const metadata: Metadata = { title: 'Your stay', robots: { index: false, follow: false }, referrer: 'no-referrer' }
export default function Page() {
  return <Ready fallback={<PageSkeleton />}><GuestPortal /></Ready>
}
