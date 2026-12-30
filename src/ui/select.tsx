'use client'
import clsx from 'clsx'
import { Check, ChevronDown, Search } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { t as tr } from '../i18n'
import { Popover } from './popover'

/** What is saved, what people read, and an optional short note shown on the right. A plain string is all of it. */
export type Option = string | [value: string, label: string, note?: string]
const LONG = 12
const parts = (o: Option) => (typeof o === 'string' ? { v: o, l: o, note: undefined } : { v: o[0], l: o[1], note: o[2] })

interface Props { value: string; onChange: (v: string) => void; options: Option[]; className?: string; disabled?: boolean; 'aria-label'?: string }
/** A dropdown that looks the same everywhere. Long lists get a search box; on a phone it opens from the bottom. */
export function Select({ value, onChange, options, className, disabled, ...p }: Props) {
  const ref = useRef<HTMLButtonElement>(null), id = useId(), [open, setOpen] = useState<string | null>(null)
  const list = options.map(parts), now = list.find((o) => o.v === value) ?? list[0]
  const longest = list.reduce((a, o) => (o.l.length > a.length ? o.l : a), '')
  const keys = (e: KeyboardEvent) => {
    if (open !== null || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen('') } else if (e.key.length === 1 && e.key !== ' ') { e.preventDefault(); setOpen(e.key) }
  }
  return <>
    <button {...p} ref={ref} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open !== null} aria-controls={open !== null ? id : undefined} disabled={disabled} onClick={() => setOpen('')} onKeyDown={keys}
      className={clsx('field flex items-center gap-2 text-left', open !== null && 'border-brand ring-2 ring-brand/25', className)}>
      {/* The hidden copy keeps the width steady, whichever option is chosen. */}
      <span className="min-w-0 flex-1"><span className="block truncate">{now?.l}</span><span aria-hidden className="invisible block h-0 overflow-hidden whitespace-nowrap">{longest}</span></span>
      <ChevronDown size={17} aria-hidden className={clsx('shrink-0 transition-transform', open !== null ? 'rotate-180 text-brand' : 'text-mute')} />
    </button>
    {open !== null && <Popover anchor={ref} role="presentation" className="p-1.5" onClose={() => setOpen(null)}><List id={id} label={p['aria-label']} list={list} value={now?.v} typed={open} close={() => setOpen(null)} pick={(v) => { setOpen(null); if (v !== value) onChange(v) }} /></Popover>}
  </>
}

function List({ id, label, list, value, typed, close, pick }: { id: string; label?: string; list: ReturnType<typeof parts>[]; value?: string; typed: string; close: () => void; pick: (v: string) => void }) {
  const long = list.length > LONG, box = useRef<HTMLDivElement>(null), ahead = useRef({ text: '', at: 0 })
  const starts = (text: string) => list.findIndex((o) => tr(o.l).toLowerCase().startsWith(text.toLowerCase()) || o.l.toLowerCase().startsWith(text.toLowerCase()))
  const [q, setQ] = useState(long ? typed : ''), [on, setOn] = useState(() => { const t = typed && !long ? starts(typed) : -1; return t >= 0 ? t : typed ? 0 : Math.max(0, list.findIndex((o) => o.v === value)) })
  const t = q.trim().toLowerCase(), show = t ? list.filter((o) => `${o.l} ${tr(o.l)} ${o.note ?? ''}`.toLowerCase().includes(t)) : list, at = Math.min(on, show.length - 1)
  useEffect(() => { box.current?.querySelector(`[data-n="${at}"]`)?.scrollIntoView({ block: 'nearest' }) }, [at])
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + 8, PageUp: at - 8, Home: 0, End: show.length - 1 }[e.key]
    if (to !== undefined && !(long && (e.key === 'Home' || e.key === 'End'))) { e.preventDefault(); setOn(Math.max(0, Math.min(show.length - 1, to))) }
    else if (e.key === 'Enter' || (e.key === ' ' && !long)) { e.preventDefault(); if (show[at]) pick(show[at].v) }
    else if (e.key === 'Tab') { e.stopPropagation(); close() }
    else if (!long && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const a = ahead.current; a.text = Date.now() - a.at < 700 ? a.text + e.key : e.key; a.at = Date.now()
      const n = starts(a.text); if (n >= 0) setOn(n)
    }
  }
  const active = at >= 0 ? `${id}-${at}` : undefined
  return (
    <div onKeyDown={keys} className="flex max-h-[min(20rem,60dvh)] flex-col">
      {long && <div className="relative mb-1.5 shrink-0"><Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" /><input data-first="" className="field !h-9.5 !pl-9" role="combobox" aria-expanded aria-controls={id} aria-activedescendant={active} aria-label="Search the list" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setOn(0) }} /></div>}
      <div ref={box} id={id} role="listbox" aria-label={label ?? 'Options'} tabIndex={-1} data-first={long ? undefined : ''} aria-activedescendant={long ? undefined : active} className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain outline-none">
        {show.map((o, i) => { const mine = o.v === value; return (
          <div key={o.v} id={`${id}-${i}`} data-n={i} data-value={o.v} role="option" aria-selected={mine} onMouseMove={() => i !== at && setOn(i)} onClick={() => pick(o.v)}
            className={clsx('flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 md:min-h-9.5', mine ? 'bg-brand-soft font-semibold text-brand' : i === at && 'bg-sunk', mine && i === at && 'ring-1 ring-brand/40 ring-inset')}>
            <span className="min-w-0 flex-1">{o.l}</span>{o.note && <span className="shrink-0 text-[14px] font-normal text-mute">{o.note}</span>}<Check size={17} aria-hidden className={clsx('shrink-0', !mine && 'invisible')} />
          </div>) })}
        {!show.length && <p className="px-3 py-4 text-center text-mute">Nothing matches</p>}
      </div>
    </div>
  )
}

/** A text box that offers names already saved, and still accepts a new one. */
export function Suggest({ value, onChange, options, ...p }: { value: string; onChange: (v: string) => void; options: string[]; placeholder?: string }) {
  const id = useId(), [open, setOpen] = useState(false), [on, setOn] = useState(-1)
  const t = value.trim().toLowerCase(), exact = options.some((o) => o.toLowerCase() === t), show = (exact || !t ? options : options.filter((o) => o.toLowerCase().includes(t))).slice(0, 8), up = open && show.length > 0
  const pick = (v: string) => { onChange(v); setOpen(false); setOn(-1) }
  return (
    <span className="relative block">
      <input {...p} className="field !pr-9" role="combobox" aria-autocomplete="list" aria-expanded={up} aria-controls={id} aria-activedescendant={up && on >= 0 ? `${id}-${on}` : undefined} autoComplete="off" value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setOn(-1) }} onClick={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); if (show.length) setOn((on + (e.key === 'ArrowDown' ? 1 : show.length) + (on < 0 && e.key === 'ArrowUp' ? 1 : 0)) % show.length) }
          else if (up && e.key === 'Enter' && on >= 0) { e.preventDefault(); pick(show[on]) } else if (up && e.key === 'Escape') { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setOpen(false) }
        }} />
      <ChevronDown size={17} aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-mute" />
      {up && <span id={id} role="listbox" aria-label="Suggestions" className="absolute inset-x-0 top-full z-10 mt-1.5 block max-h-64 space-y-0.5 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-[0_12px_32px_rgb(16_34_46/0.18)]">
        {show.map((o, i) => <span key={o} id={`${id}-${i}`} role="option" aria-selected={o.toLowerCase() === t} onMouseMove={() => setOn(i)} onMouseDown={(e) => { e.preventDefault(); pick(o) }} className={clsx('flex min-h-9.5 cursor-pointer items-center rounded-xl px-3 py-1.5', o.toLowerCase() === t ? 'bg-brand-soft font-semibold text-brand' : i === on && 'bg-sunk')}>{o}</span>)}
      </span>}
    </span>
  )
}
