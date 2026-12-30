import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect } from 'react'

/** Opens another screen. */
export function useGo() {
  const router = useRouter()
  return useCallback((to: string) => router.push(to), [router])
}
/** The last part of the address, such as the booking in /stay-desk/<id>. Read from the address itself so a page saved for offline use works for every booking. */
export const usePathId = () => decodeURIComponent(usePathname().split('/')[2] ?? '')
/** The part of the address after "?", and a way to change it. Next.js keeps up with the History API, so tabs switch without asking the server. `push` adds a step, so Back returns here. */
export function useQuery() {
  const path = usePathname(), q = useSearchParams()
  const set = useCallback((next: Record<string, string>, push = false) => { const s = new URLSearchParams(next).toString(); history[push ? 'pushState' : 'replaceState'](null, '', s ? `${path}?${s}` : path) }, [path])
  return [q, set] as const
}
export function Redirect({ to }: { to: string }) {
  const router = useRouter()
  useEffect(() => router.replace(to), [router, to])
  return null
}
