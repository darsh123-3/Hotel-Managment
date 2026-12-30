/** @jsxImportSource react */
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Ready } from '@/ui/Ready'
import { Shell } from '@/ui/Shell'
import { ShellSkeleton } from '@/ui/skeletons'

export const metadata: Metadata = { robots: { index: false, follow: false } }
export default function StaffLayout({ children }: { children: ReactNode }) {
  return <Ready fallback={<ShellSkeleton />}><Shell>{children}</Shell></Ready>
}
