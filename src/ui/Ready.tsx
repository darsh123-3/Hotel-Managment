'use client'
import { useSyncExternalStore, type ReactNode } from 'react'
import { initLang } from '../i18n'
import { useStore } from '../store'

// Saved data and the chosen language live in the browser, so the server sends `fallback` and the real screen follows.
let ready = false
const waiting = new Set<() => void>()
if (typeof window !== 'undefined') {
  const loaded = new Promise<void>((ok) => { if (useStore.persist.hasHydrated()) ok(); else { const off = useStore.persist.onFinishHydration(() => { off(); ok() }) } })
  void Promise.all([loaded, initLang()]).then(() => { ready = true; for (const f of waiting) f() })
  if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js')
}
const subscribe = (f: () => void) => { waiting.add(f); return () => { waiting.delete(f) } }

export function Ready({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return useSyncExternalStore(subscribe, () => ready, () => false) ? children : fallback
}
