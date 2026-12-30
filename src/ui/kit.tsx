'use client'
import clsx from 'clsx'
import { Search, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'mute' | 'brand'
const tones: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', info: 'bg-info-soft text-info', mute: 'bg-sunk text-mute', brand: 'bg-brand-soft text-brand',
}
export const Badge = ({ tone = 'mute', children }: { tone?: Tone; children: ReactNode }) =>
  <span className={clsx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13.5px] font-medium whitespace-nowrap', tones[tone])}>{children}</span>

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'plain' | 'ghost' | 'danger'; icon?: LucideIcon; small?: boolean }
export function Button({ kind = 'plain', icon: Icon, small, className, children, type = 'button', ...p }: BtnProps) {
  return (
    <button type={type} {...p} className={clsx(
      'inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap transition-colors disabled:opacity-50',
      small ? 'h-9 text-[14.5px]' : 'h-10.5', children ? (small ? 'px-2.5' : 'px-3.5') : small ? 'w-9' : 'w-10.5',
      kind === 'primary' && 'bg-brand text-on-brand hover:bg-brand-hi',
      kind === 'plain' && 'border border-line bg-surface hover:bg-sunk',
      kind === 'ghost' && 'text-mute hover:bg-sunk hover:text-ink',
      kind === 'danger' && 'bg-bad-soft text-bad hover:brightness-95', className)}>
      {Icon && <Icon size={small ? 15 : 18} className="shrink-0" aria-hidden />}{children}
    </button>
  )
}

export const Card = ({ title, action, children, className, pad = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) => (
  <section className={clsx('min-w-0 rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgb(16_34_46/0.04)]', className)}>
    {title && <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-4 pt-2.5 pb-1"><h2 className="text-[16.5px] font-semibold">{title}</h2>{action}</header>}
    <div className={pad ? 'p-4 pt-3' : 'scroll-x rounded-2xl'}>{children}</div>
  </section>
)

export const Page = ({ title, sub, actions, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) => (
  <div className="mx-auto max-w-[1500px] p-4 pb-24 md:p-6 lg:pb-8">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0"><h1 className="text-[26px] leading-tight font-semibold">{title}</h1>{sub && <p className="mt-0.5 text-mute">{sub}</p>}</div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
    {children}
  </div>
)

export const Field = ({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) => (
  <label className={clsx('block min-w-0', className)}><span className="mb-1 block text-[14px] font-medium text-mute">{label}</span>{children}{hint && <span className="mt-1 block text-[13.5px] text-mute">{hint}</span>}</label>
)
/** Search box with a one-tap way to empty it. */
export function SearchInput({ value, onChange, label, className, onEnter, ...p }: { value: string; onChange: (v: string) => void; label: string; className?: string; onEnter?: () => void; autoFocus?: boolean }) {
  return (
    <div className={clsx('relative', className)}>
      <Search size={17} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
      <input {...p} type="search" className="field !px-9.5" placeholder={label} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onEnter?.(); if (e.key === 'Escape' && value) { e.stopPropagation(); onChange('') } }} />
      {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="absolute top-1/2 right-1.5 flex size-7.5 -translate-y-1/2 items-center justify-center rounded-lg text-mute hover:bg-sunk hover:text-ink"><X size={16} /></button>}
    </div>
  )
}
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={clsx('field', className)} />
/** Number box that can be emptied while typing. */
/** Tapping a number selects it, so typing replaces it. `keepText` turns that off where the number is usually only adjusted. */
export function Num({ value, onChange, className, keepText, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: number; onChange: (n: number) => void; keepText?: boolean }) {
  const [s, set] = useState(String(value))
  useEffect(() => { if (Number(s || 0) !== value) set(String(value)) }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return <input type="number" inputMode="decimal" min={0} step="any" {...p} value={s} onFocus={(e) => { if (!keepText) e.target.select() }} onChange={(e) => { set(e.target.value); onChange(Number(e.target.value) || 0) }} className={clsx('field num', className)} />
}
export { Select, Suggest, type Option } from './select'
export const Check = ({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (b: boolean) => void }) => (
  <label className="flex cursor-pointer items-center gap-2.5 py-1"><input type="checkbox" className="size-4.5 shrink-0 accent-[var(--brand)]" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>
)

export function Tabs<K extends string>({ value, onChange, items }: { value: K; onChange: (k: K) => void; items: [K, ReactNode][] }) {
  const bar = useRef<HTMLDivElement>(null)
  // On a narrow screen the chosen tab may sit outside the visible part of the row.
  useEffect(() => { const b = bar.current, t = b?.querySelector<HTMLElement>('[aria-selected=true]'); if (b && t && (t.offsetLeft < b.scrollLeft || t.offsetLeft + t.offsetWidth > b.scrollLeft + b.clientWidth)) b.scrollLeft = t.offsetLeft - 24 }, [value])
  return (
    <div ref={bar} role="tablist" className="no-print relative flex max-w-full gap-1 overflow-x-auto rounded-xl bg-sunk p-1">
      {items.map(([k, l]) => <button key={k} role="tab" aria-selected={k === value} onClick={() => onChange(k)} className={clsx('h-8.5 shrink-0 rounded-lg px-3 font-medium whitespace-nowrap transition-colors', k === value ? 'bg-surface text-ink shadow-sm' : 'text-mute hover:text-ink')}>{l}</button>)}
    </div>
  )
}

/** Opens with the first field ready to type in. `calm` opens without choosing any field. */
export function Modal({ title, onClose, children, footer, wide, calm }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; calm?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose); close.current = onClose
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const el = box.current!
    ;((!calm && el.querySelector<HTMLElement>('[autofocus], .body input, .body textarea, .body button')) || el).focus()
    const key = (e: KeyboardEvent) => {
      if ([...document.querySelectorAll('[role=dialog]')].at(-1) !== el) return
      if (e.key === 'Escape') { e.stopPropagation(); close.current() }
      if (e.key === 'Tab') {
        const f = [...el.querySelectorAll<HTMLElement>('button,input,textarea,a[href]')].filter((x) => !x.hasAttribute('disabled'))
        if (e.shiftKey && [f[0], el].includes(document.activeElement as HTMLElement)) { e.preventDefault(); f.at(-1)?.focus() } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0]?.focus() }
      }
    }
    addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key); before?.focus?.() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal tabIndex={-1} aria-label={typeof title === 'string' ? title : undefined} className={clsx('flex max-h-[94dvh] w-full flex-col rounded-t-2xl bg-surface shadow-2xl outline-none sm:rounded-2xl', wide ? 'sm:max-w-4xl' : 'sm:max-w-lg')}>
        <header className="flex items-center justify-between gap-3 border-b border-line py-3 pr-3 pl-5"><h2 className="text-lg font-semibold">{title}</h2><Button kind="ghost" small icon={X} aria-label="Close" onClick={onClose} /></header>
        <div className="body min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>, document.body)
}

export const Empty = ({ icon: Icon, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) => (
  <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">{Icon && <Icon size={26} className="mb-1 text-mute" aria-hidden />}<p className="font-medium">{title}</p>{children && <div className="max-w-sm text-mute">{children}</div>}</div>
)
export type Hue = 'teal' | 'amber' | 'violet' | 'pink' | 'blue' | 'green'
export const HUES: Hue[] = ['teal', 'amber', 'violet', 'pink', 'blue', 'green']
export const soft: Record<Hue, string> = { teal: 'bg-teal-soft text-teal', amber: 'bg-amber-soft text-amber', violet: 'bg-violet-soft text-violet', pink: 'bg-pink-soft text-pink', blue: 'bg-blue-soft text-blue', green: 'bg-green-soft text-green' }
/** A number to know. Tapping it shows only the records behind it; `on` marks the one now showing. */
export function Stat({ label, value, note, hue, icon: Icon, on, onClick }: { label: string; value: ReactNode; note?: ReactNode; hue?: Hue; icon?: LucideIcon; on?: boolean; onClick?: () => void }) {
  const body = <><span className="flex w-full items-start justify-between gap-2 text-[14px] text-mute">{label}{Icon && <span className={clsx('-mt-0.5 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-lg', soft[hue ?? 'teal'])}><Icon size={18} aria-hidden /></span>}</span><span className="num block font-display text-[25px] leading-snug font-semibold">{value}</span>{note && <span className="block text-[14px] text-mute">{note}</span>}</>
  const look = 'min-w-0 rounded-2xl border bg-surface px-4 py-3 text-left shadow-[0_1px_2px_rgb(16_34_46/0.04)]'
  return onClick ? <button type="button" aria-pressed={on} onClick={onClick} className={clsx(look, 'transition hover:border-brand/50 hover:shadow-md', on ? 'border-brand ring-1 ring-brand' : 'border-line')}>{body}</button> : <div className={clsx(look, 'border-line')}>{body}</div>
}
/** Says which records are showing, with one tap to see all of them again. */
export const Showing = ({ children, onClear }: { children: ReactNode; onClear: () => void }) => <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-brand-soft px-4 py-2 text-brand"><span className="font-medium">{children}</span><Button small icon={X} onClick={onClear}>Show all</Button></div>

interface Toast { id: number; text: string; bad?: boolean }
const useToasts = create<{ list: Toast[] }>(() => ({ list: [] }))
let tid = 0
export function toast(text: string, bad = false) {
  const id = ++tid
  useToasts.setState((s) => ({ list: [...s.list.slice(-2), { id, text, bad }] }))
  setTimeout(() => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) })), bad ? 6000 : 3000)
}
export const Toasts = () => {
  const list = useToasts((s) => s.list)
  return <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 top-4 z-[70] flex flex-col items-center gap-2 px-4">{list.map((t) => <div key={t.id} role={t.bad ? 'alert' : 'status'} className={clsx('pointer-events-auto max-w-md rounded-lg px-4 py-2.5 font-medium shadow-lg', t.bad ? 'bg-bad-soft text-bad' : 'bg-nav text-white')}>{t.text}</div>)}</div>
}
/** Runs an action; shows its problem in plain words if it is refused. */
export function attempt<R>(fn: () => R, ok?: string): R | undefined {
  try { const r = fn(); if (ok) toast(ok); return r } catch (e) { toast(e instanceof Error ? e.message : 'Something went wrong', true); return undefined }
}
export async function attemptAsync(fn: () => Promise<unknown>, ok?: string) {
  try { await fn(); if (ok) toast(ok); return true } catch (e) {
    if (e instanceof DOMException && ['NotFoundError', 'AbortError'].includes(e.name)) return false // user closed the picker
    toast(e instanceof Error ? e.message : 'Something went wrong', true); return false
  }
}

export function ReasonDialog({ title, note, action, presets = [], onDone, onClose }: { title: string; note?: ReactNode; action: string; presets?: string[]; onDone: (r: string) => void; onClose: () => void }) {
  const [r, set] = useState(presets[0] ?? '')
  return (
    <Modal title={title} onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button kind="danger" disabled={!r.trim()} onClick={() => { onDone(r.trim()); onClose() }}>{action}</Button></>}>
      {note && <p className="mb-4 text-mute">{note}</p>}
      {presets.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{presets.map((p) => <Button key={p} small kind={p === r ? 'primary' : 'plain'} onClick={() => set(p)}>{p}</Button>)}</div>}
      <Field label="Reason (saved in the activity log)"><Input value={r} onChange={(e) => set(e.target.value)} /></Field>
    </Modal>
  )
}

/** True in a phone-width window. Follows rotation and resizing. */
export { useNarrow } from '../hooks/narrow'

/** Counts that also filter the list below them. */
export function FilterTiles<K extends string>({ label, value, onChange, items }: { label: string; value: K; onChange: (k: K) => void; items: { key: K; label: string; count: number; icon: LucideIcon; tint: string; ring: string }[] }) {
  return (
    <div role="group" aria-label={label} className={clsx('grid grid-cols-3 gap-2.5 sm:gap-3', items.length === 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-6')}>{items.map((i) => { const on = i.key === value; return (
      <button key={i.key} aria-pressed={on} onClick={() => onChange(i.key)} className={clsx('flex min-w-0 flex-col gap-2 rounded-2xl border-2 bg-surface p-3 text-left transition-[border-color,box-shadow] sm:flex-row sm:items-center sm:gap-3 sm:p-3.5', on ? `${i.ring} shadow-md` : 'border-transparent shadow-[0_0_0_1px_var(--line)] hover:shadow-[0_0_0_1px_var(--mute)]')}>
        <span className={clsx('flex size-9 shrink-0 items-center justify-center rounded-xl sm:size-11', i.tint)}><i.icon size={20} aria-hidden /></span>
        <span className="min-w-0"><span className="num block font-display text-[25px] leading-none font-semibold">{i.count}</span><span className={clsx('mt-1 block text-[14px] leading-tight', on ? 'font-medium text-ink' : 'text-mute')}>{i.label}</span></span>
      </button>) })}</div>
  )
}
/** Tick-off list, such as what to clean in a room. */
export function Checklist({ items, onToggle }: { items: { name: string; done: boolean }[]; onToggle?: (name: string, done: boolean) => void }) {
  return <ul className="space-y-0.5">{items.map((t) => <li key={t.name}><label className={clsx('flex items-center gap-2.5 rounded-lg py-1.5', onToggle && 'cursor-pointer hover:bg-sunk/60')}><input type="checkbox" className="size-4.5 shrink-0 accent-[var(--brand)]" checked={t.done} disabled={!onToggle} onChange={(e) => onToggle?.(t.name, e.target.checked)} /><span className={t.done ? 'text-mute line-through' : ''}>{t.name}</span></label></li>)}</ul>
}
/** Tap to choose any number of words. */
export function Chips({ options, value, onChange, label }: { options: string[]; value: string[]; onChange: (v: string[]) => void; label: string }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{options.map((o) => { const on = value.includes(o); return <button key={o} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])} className={clsx('h-9 rounded-full border px-3.5 text-[14.5px] font-medium transition-colors', on ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface hover:bg-sunk')}>{o}</button> })}</div>
}
export const Note = ({ tone = 'info', children }: { tone?: 'ok' | 'warn' | 'bad' | 'info'; children: ReactNode }) => <div className={clsx('rounded-xl px-3.5 py-2.5', tones[tone])}>{children}</div>
