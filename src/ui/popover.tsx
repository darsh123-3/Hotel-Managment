'use client'
import clsx from 'clsx'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useNarrow } from '../hooks/narrow'

/** Panels now open, oldest first. Only the last one listens to the keyboard, so a list inside the calendar closes on its own. */
const open: HTMLElement[] = []

/** A small panel attached to a field. On a phone it opens from the bottom instead. Without a width it is as wide as its field, or wider if the text needs it. */
export function Popover({ anchor, label, role = 'dialog', width, className = 'p-4', onClose, children }: { anchor: RefObject<HTMLElement | null>; label?: string; role?: 'dialog' | 'presentation'; width?: number; className?: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), narrow = useNarrow()
  const [at, setAt] = useState<{ left: number; top: number; min: number } | null>(null)
  const close = useRef(onClose); close.current = onClose
  useLayoutEffect(() => {
    if (narrow) return
    const place = () => {
      const a = anchor.current?.getBoundingClientRect(), el = box.current
      if (!a || !el) return
      const h = el.offsetHeight, w = width ?? Math.max(a.width, el.offsetWidth), below = a.bottom + 6
      const next = { left: Math.max(8, Math.min(a.left, innerWidth - w - 8)), top: below + h <= innerHeight - 8 ? below : Math.max(8, a.top - h - 6), min: a.width }
      setAt((old) => (old && old.left === next.left && old.top === next.top && old.min === next.min ? old : next))
    }
    place()
    const size = new ResizeObserver(place); size.observe(box.current!)
    addEventListener('resize', place); addEventListener('scroll', place, true)
    return () => { size.disconnect(); removeEventListener('resize', place); removeEventListener('scroll', place, true) }
  }, [anchor, narrow, width])
  // It can take focus only once it is placed and visible.
  const shown = narrow || !!at
  useEffect(() => { if (shown) (box.current!.querySelector<HTMLElement>('[data-first]') ?? box.current!).focus({ preventScroll: true }) }, [shown])
  useEffect(() => {
    const back = anchor.current, el = box.current!
    open.push(el)
    const key = (e: KeyboardEvent) => {
      if (open.at(-1) !== el) return
      if (e.key === 'Escape') { e.stopImmediatePropagation(); close.current() }
      if (e.key !== 'Tab' || role !== 'dialog') return
      const f = [...el.querySelectorAll<HTMLElement>('button')].filter((x) => !x.hasAttribute('disabled') && x.tabIndex >= 0)
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1)?.focus() } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0]?.focus() }
    }
    addEventListener('keydown', key, true)
    return () => { open.splice(open.indexOf(el), 1); removeEventListener('keydown', key, true); back?.focus({ preventScroll: true }) }
  }, [anchor, role])
  return createPortal(
    <div className={clsx('fixed inset-0 z-[60]', narrow && 'flex items-end bg-black/45')} onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose() } }}>
      <div ref={box} role={role} aria-modal={role === 'dialog' || undefined} aria-label={label} tabIndex={-1} style={narrow ? undefined : { position: 'fixed', width, minWidth: width ?? at?.min, maxWidth: 'min(24rem, calc(100vw - 1rem))', left: at?.left ?? 0, top: at?.top ?? 0, visibility: at ? 'visible' : 'hidden' }}
        className={clsx('bg-surface outline-none', className, narrow ? 'w-full rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]' : 'rounded-2xl border border-line shadow-[0_12px_32px_rgb(16_34_46/0.18)]')}>{children}</div>
    </div>, document.body)
}
