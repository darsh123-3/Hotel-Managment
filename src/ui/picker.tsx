import clsx from 'clsx'
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { t as tr } from '../i18n'
import { addDays, diffDays, fmtClock, fmtDateY, fmtDay, plural, today, weekday } from '../lib/util'
import { Button, Select } from './kit'
import { Popover } from './popover'

const Trigger = ({ box, icon: Icon, open, empty, says, disabled, className, onClick, children, ...p }: { box: RefObject<HTMLButtonElement | null>; icon: typeof Clock; open: boolean; empty: boolean; says: string; disabled?: boolean; className?: string; onClick: () => void; children: ReactNode; 'aria-label'?: string }) => (
  <button {...p} ref={box} type="button" disabled={disabled} aria-haspopup="dialog" aria-expanded={open} aria-description={says} onClick={onClick} className={clsx('field num @container flex items-center gap-2 text-left', open && 'border-brand ring-2 ring-brand/25', className)}>
    <Icon size={17} className={clsx('shrink-0', open ? 'text-brand' : 'text-mute')} aria-hidden /><span className={clsx('min-w-0 flex-1 truncate', empty && 'text-mute')}>{children}</span>
  </button>
)

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS: [string, string][] = [['Sun', 'Su'], ['Mon', 'Mo'], ['Tue', 'Tu'], ['Wed', 'We'], ['Thu', 'Th'], ['Fri', 'Fr'], ['Sat', 'Sa']]
const shiftMonth = (first: string, n: number) => { const [y, m] = first.split('-').map(Number), d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 10) }

interface DateProps { value: string; onChange: (v: string) => void; min?: string; max?: string; disabled?: boolean; className?: string; 'aria-label'?: string
  /** The other end of a stay. Shades the nights between and offers one-tap lengths. */
  from?: string
  /** Shows a way to empty the field. */
  optional?: boolean }
export function DateInput({ value, onChange, min, max, from, optional, disabled, className, ...p }: DateProps) {
  const ref = useRef<HTMLButtonElement>(null), [open, setOpen] = useState(false)
  return <>
    <Trigger {...p} box={ref} icon={CalendarDays} says={value ? `${fmtDay(value)}, ${fmtDateY(value)}` : tr('Choose a date')} open={open} empty={!value} disabled={disabled} className={className} onClick={() => setOpen(true)}>
      {value ? <><span className="hidden @[11.5rem]:inline">{fmtDay(value)}, </span>{fmtDateY(value)}</> : 'Choose a date'}
    </Trigger>
    {open && <Popover anchor={ref} label="Choose a date" width={332} onClose={() => setOpen(false)}><Month {...{ value, min, max, from, optional }} pick={(v) => { onChange(v); setOpen(false) }} /></Popover>}
  </>
}
function Month({ value, min, max, from, optional, pick }: Pick<DateProps, 'value' | 'min' | 'max' | 'from' | 'optional'> & { pick: (v: string) => void }) {
  const grid = useRef<HTMLDivElement>(null), now = today()
  const inside = (d: string) => (!min || d >= min) && (!max || d <= max)
  const start = value || (inside(now) ? now : min ?? max ?? now)
  const [cur, setCur] = useState(start), [moved, setMoved] = useState(false)
  const first = `${cur.slice(0, 7)}-01`, y = +cur.slice(0, 4), m = +cur.slice(5, 7)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i - weekday(first)))
  useEffect(() => { if (moved) grid.current?.querySelector<HTMLElement>(`[data-day="${cur}"]`)?.focus() }, [cur, moved])
  const go = (d: string) => { setMoved(true); setCur(min && d < min ? min : max && d > max ? max : d) }
  const month = (n: number) => { setMoved(false); const t = shiftMonth(first, n); setCur(min && t < min ? min : t) }
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday(cur), End: 6 - weekday(cur), PageUp: -28, PageDown: 28 }[e.key]
    if (step !== undefined) { e.preventDefault(); go(addDays(cur, step)) }
  }
  const years = Array.from({ length: Math.max(1, (max ? +max.slice(0, 4) : +now.slice(0, 4) + 5) - (min ? +min.slice(0, 4) : +now.slice(0, 4) - 5) + 1) }, (_, i) => String((min ? +min.slice(0, 4) : +now.slice(0, 4) - 5) + i))
  const quick: [string, string][] = from ? [1, 2, 3, 7].map((n) => [plural(n, 'night'), addDays(from, n)]) : [['Today', now], ['Tomorrow', addDays(now, 1)]]
  return <>
    <div className="mb-3 flex items-center gap-1.5">
      <Select aria-label="Month" className="!h-9 flex-1 font-medium" value={String(m)} onChange={(v) => month(+v - m)} options={MONTHS.map((x, i): [string, string] => [String(i + 1), x])} />
      <Select aria-label="Year" className="!h-9 !w-23 font-medium" value={String(y)} onChange={(v) => month((+v - y) * 12)} options={years.includes(String(y)) ? years : [String(y), ...years]} />
      <Button small kind="ghost" icon={ChevronLeft} aria-label="Earlier" disabled={!!min && first <= min} onClick={() => month(-1)} /><Button small kind="ghost" icon={ChevronRight} aria-label="Later" disabled={!!max && shiftMonth(first, 1) > max} onClick={() => month(1)} />
    </div>
    <div ref={grid} role="grid" aria-label={`${MONTHS[m - 1]} ${y}`} onKeyDown={keys} className="num">
      <div className="mb-1 grid grid-cols-7 text-center text-[13px] text-mute" aria-hidden>{DAYS.map(([d]) => <span key={d}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1">{cells.map((d) => {
        const off = !inside(d), on = d === value, edge = d === from, mid = !!from && !!value && d > from && d < value
        return <button key={d} type="button" data-day={d} data-first={d === cur ? '' : undefined} tabIndex={d === cur ? 0 : -1} disabled={off} aria-label={fmtDateY(d)} aria-pressed={on} onClick={() => pick(d)}
          className={clsx('relative flex h-10 items-center justify-center text-[15px] transition-colors', mid ? 'bg-brand-soft' : 'rounded-xl', on ? 'z-[1] rounded-xl bg-brand font-semibold text-on-brand' : edge ? 'rounded-xl bg-brand-soft font-semibold text-brand' : off ? 'text-mute/45' : d.slice(0, 7) === cur.slice(0, 7) ? 'hover:bg-sunk' : 'text-mute/70 hover:bg-sunk')}>
          {+d.slice(8)}{d === now && <span aria-hidden className={clsx('absolute bottom-1 size-1 rounded-full', on ? 'bg-on-brand' : 'bg-brand')} />}</button>
      })}</div>
    </div>
    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">{quick.filter(([, d]) => inside(d)).map(([l, d]) => <Button key={l} small onClick={() => pick(d)}>{l}</Button>)}{optional && value && <Button small kind="ghost" className="ml-auto" onClick={() => pick('')}>Clear</Button>}{from && value && diffDays(from, value) > 0 && <span className="ml-auto self-center text-[14px] text-mute">{plural(diffDays(from, value), 'night')}</span>}</div>
  </>
}

const two = (n: number) => String(n).padStart(2, '0')
/** Hour, minute, then done: three taps instead of scrolling two long lists. */
export function TimeInput({ value, onChange, optional, disabled, className, ...p }: { value: string; onChange: (v: string) => void; optional?: boolean; disabled?: boolean; className?: string; 'aria-label'?: string }) {
  const ref = useRef<HTMLButtonElement>(null), [open, setOpen] = useState(false)
  const [h, m] = (value || '12:00').split(':').map(Number), pm = h >= 12
  const set = (hh: number, mm: number) => onChange(`${two(hh)}:${two(mm)}`)
  const cell = (on: boolean) => clsx('num flex h-10 items-center justify-center rounded-xl font-medium transition-colors', on ? 'bg-brand text-on-brand' : 'hover:bg-sunk')
  return <>
    <Trigger {...p} box={ref} icon={Clock} says={value ? fmtClock(value) : tr('Choose a time')} open={open} empty={!value} disabled={disabled} className={className} onClick={() => setOpen(true)}>{value ? fmtClock(value) : 'Choose a time'}</Trigger>
    {open && <Popover anchor={ref} label="Choose a time" width={316} onClose={() => setOpen(false)}>
      <div className="mb-3 flex items-center justify-between"><span className="num font-display text-[26px] leading-none font-semibold">{value ? fmtClock(value) : '–'}</span>
        <div role="radiogroup" aria-label="Morning or evening" className="flex rounded-xl bg-sunk p-1">{(['am', 'pm'] as const).map((x) => <button key={x} type="button" role="radio" aria-checked={(x === 'pm') === pm && !!value} onClick={() => set((h % 12) + (x === 'pm' ? 12 : 0), m)} className={clsx('h-8 rounded-lg px-3 font-medium', (x === 'pm') === pm && value ? 'bg-surface text-brand shadow-sm' : 'text-mute')}>{x}</button>)}</div></div>
      <div className="mb-1 text-[13px] text-mute">Hour</div>
      <div role="group" aria-label="Hour" className="mb-3 grid grid-cols-6 gap-1">{[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((x) => { const on = !!value && h % 12 === x % 12; return <button key={x} type="button" data-first={on || (!value && x === 12) ? '' : undefined} aria-pressed={on} onClick={() => set((x % 12) + (pm ? 12 : 0), value ? m : 0)} className={cell(on)}>{x}</button> })}</div>
      <div className="mb-1 text-[13px] text-mute">Minute</div>
      <div role="group" aria-label="Minute" className="grid grid-cols-6 gap-1">{Array.from({ length: 12 }, (_, i) => i * 5).map((x) => { const on = !!value && Math.floor(m / 5) * 5 === x; return <button key={x} type="button" aria-pressed={on} onClick={() => set(h, x)} className={cell(on)}>{two(x)}</button> })}</div>
      <div className="mt-3 flex gap-2 border-t border-line pt-3">{optional && value && <Button small kind="ghost" onClick={() => { onChange(''); setOpen(false) }}>Clear</Button>}<Button small kind="primary" className="ml-auto px-5" onClick={() => setOpen(false)}>Done</Button></div>
    </Popover>}
  </>
}
