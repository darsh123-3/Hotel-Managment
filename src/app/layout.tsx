/** @jsxImportSource react */
import type { Metadata, Viewport } from 'next'
import { Anek_Devanagari, Bricolage_Grotesque, Instrument_Sans } from 'next/font/google'
import type { ReactNode } from 'react'
import { siteUrl } from '@/server/hotel'
import { Toasts } from '@/ui/kit'
import './globals.css'

const sans = Instrument_Sans({ subsets: ['latin', 'latin-ext'], variable: '--f-sans', display: 'swap' })
const display = Bricolage_Grotesque({ subsets: ['latin', 'latin-ext'], variable: '--f-display', display: 'swap' })
// Only needed in Hindi and Marathi, so it is not loaded ahead of time.
const deva = Anek_Devanagari({ subsets: ['devanagari'], variable: '--f-deva', display: 'swap', preload: false })

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'Atithi Hotel Manager', template: '%s | Atithi' },
  description: 'Rooms, bookings, restaurant, events, stock and accounts for one hotel, in English, Hindi and Marathi.',
  applicationName: 'Atithi',
  appleWebApp: { capable: true, title: 'Atithi' },
  formatDetection: { telephone: false },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#13222b' }] }

// Before the first paint, so dark mode never flashes white.
const theme = `try{if((localStorage.getItem('hms-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark')document.documentElement.classList.add('dark')}catch{}`

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${deva.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body>{children}<Toasts /></body>
    </html>
  )
}
