import { useSyncExternalStore } from 'react'

const phone = () => matchMedia('(width < 48rem)')
/** True on a phone-sized screen. */
export const useNarrow = () => useSyncExternalStore((f) => { const m = phone(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, () => phone().matches, () => false)
