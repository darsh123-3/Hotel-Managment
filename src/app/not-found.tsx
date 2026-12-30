/** @jsxImportSource react */
import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } }
export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6 text-center">
      <div><h1 className="text-2xl font-semibold">Page not found</h1><p className="mt-1 mb-5 text-mute">The address may have changed.</p><Link href="/" className="inline-flex h-11 items-center rounded-xl bg-brand px-5 font-medium text-on-brand">Go to Today</Link></div>
    </main>
  )
}
