import { useSyncExternalStore } from 'react'

const waiting = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined
const minute = () => Math.floor(Date.now() / 6e4)
/** Wakes everyone at the start of each minute, so all clocks and "5 min ago" labels change together. */
const tick = () => { for (const f of waiting) f(); timer = setTimeout(tick, 6e4 - (Date.now() % 6e4) + 20) }
function subscribe(f: () => void) {
  waiting.add(f)
  timer ??= setTimeout(tick, 6e4 - (Date.now() % 6e4) + 20)
  return () => { waiting.delete(f); if (!waiting.size) { clearTimeout(timer); timer = undefined } }
}
/** The present moment, refreshed every minute. */
export const useNow = () => useSyncExternalStore(subscribe, minute, () => 0) * 6e4
