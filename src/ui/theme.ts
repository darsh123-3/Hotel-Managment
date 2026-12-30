import { useEffect } from 'react'
import { create } from 'zustand'

export type Theme = 'light' | 'dark'
const start = (): Theme => { if (typeof window === 'undefined') return 'light'; const s = localStorage.getItem('hms-theme'); return s === 'dark' || s === 'light' ? s : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' }
export const useTheme = create<{ theme: Theme; set: (t: Theme) => void }>((set) => ({ theme: start(), set: (theme) => { localStorage.setItem('hms-theme', theme); set({ theme }) } }))
/** Puts the chosen theme on the page. Used once, by the frame around the screens. */
export function useApplyTheme() {
  const theme = useTheme((s) => s.theme)
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark') }, [theme])
  return theme
}
