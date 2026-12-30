import { useState } from 'react'

export interface Pt { key: string; label: string; value: number; title?: string }
/** One series, one colour. Hover or focus a column to read its value. */
export function Columns({ data, fmt, height = 170, max }: { data: Pt[]; fmt: (n: number) => string; height?: number; max?: number }) {
  const [on, set] = useState<number | null>(null)
  const top = max ?? (Math.max(...data.map((d) => d.value), 1) * 1.08)
  const every = Math.ceil(data.length / 8)
  const cur = on === null ? null : data[on]
  return (
    <figure onMouseLeave={() => set(null)}>
      <figcaption className="num mb-2 h-5 text-[14px] text-mute">{cur ? <><span className="font-semibold text-ink">{fmt(cur.value)}</span> · {cur.title ?? cur.label}</> : 'Point at a bar for the exact figure'}</figcaption>
      <div className="relative flex items-end gap-[2px] border-b border-line pr-11" style={{ height }}>
        {[0.5, 1].map((f) => <div key={f} className="pointer-events-none absolute inset-x-0 border-t border-line/60" style={{ bottom: `${(f / (max ? 1 : 1.08)) * 100}%` }}><span className="num absolute right-0 -top-4.5 bg-surface pl-1 text-xs text-mute">{fmt((top * f) / (max ? 1 : 1.08))}</span></div>)}
        {data.map((d, i) => (
          <button key={d.key} aria-label={`${d.title ?? d.label}: ${fmt(d.value)}`} onMouseEnter={() => set(i)} onFocus={() => set(i)} onBlur={() => set(null)} className="relative flex h-full min-w-0 flex-1 items-end justify-center">
            <span className="w-full max-w-7 rounded-t bg-s1 transition-opacity" style={{ height: `${Math.min(100, (d.value / top) * 100)}%`, minHeight: d.value ? 2 : 0, opacity: on === null || on === i ? 1 : 0.4 }} />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[2px] pr-11 text-xs text-mute" aria-hidden>{data.map((d, i) => <span key={d.key} className="min-w-0 flex-1 text-center whitespace-nowrap">{i % every === 0 ? <span className="inline-block -mx-4">{d.label}</span> : ''}</span>)}</div>
    </figure>
  )
}

/** Ranked list with bars, for "which one is biggest" questions. */
export function Bars({ data, fmt }: { data: { label: string; value: number; note?: string }[]; fmt: (n: number) => string }) {
  const top = Math.max(...data.map((d) => d.value), 1)
  return (
    <ul className="space-y-3">{data.map((d) => (
      <li key={d.label}>
        <div className="mb-1 flex justify-between gap-3"><span className="truncate">{d.label}{d.note && <span className="text-mute"> · {d.note}</span>}</span><span className="num font-medium">{fmt(d.value)}</span></div>
        <div className="h-2 rounded bg-sunk"><div className="h-2 rounded bg-s1" style={{ width: `${(Math.max(0, d.value) / top) * 100}%` }} /></div>
      </li>))}
    </ul>
  )
}

const SERIES = ['bg-s1', 'bg-s2', 'bg-s3', 'bg-s4']
/** Parts of a whole over time. Each part keeps its colour everywhere it appears. */
export function Stacked({ data, parts, fmt, height = 180 }: { data: { key: string; label: string; values: number[] }[]; parts: string[]; fmt: (n: number) => string; height?: number }) {
  const [on, set] = useState<number | null>(null)
  const totals = data.map((d) => d.values.reduce((a, b) => a + b, 0))
  const top = Math.max(...totals, 1) * 1.08, every = Math.ceil(data.length / 8)
  const shown = on === null ? parts.map((_, i) => data.reduce((t, d) => t + d.values[i], 0)) : data[on].values
  return (
    <figure onMouseLeave={() => set(null)}>
      <figcaption className="num mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px]"><span className="font-semibold">{on === null ? `All ${data.length} days` : data[on].label}: {fmt(shown.reduce((a, b) => a + b, 0))}</span>
        {parts.map((p, i) => <span key={p} className="flex items-center gap-1.5 text-mute"><i className={`size-2.5 rounded-[3px] ${SERIES[i]}`} />{p} <span className="text-ink">{fmt(shown[i])}</span></span>)}</figcaption>
      <div className="relative flex items-end gap-[2px] border-b border-line pr-11 sm:gap-[3px]" style={{ height }}>
        {[0.5, 1].map((f) => <div key={f} className="pointer-events-none absolute inset-x-0 border-t border-line/60" style={{ bottom: `${(f / 1.08) * 100}%` }}><span className="num absolute -top-4.5 right-0 text-xs text-mute">{fmt((top * f) / 1.08)}</span></div>)}
        {data.map((d, i) => (
          <button key={d.key} aria-label={`${d.label}: ${parts.map((p, k) => `${p} ${fmt(d.values[k])}`).join(', ')}`} onMouseEnter={() => set(i)} onFocus={() => set(i)} onBlur={() => set(null)} className="relative flex h-full min-w-0 flex-1 items-end justify-center">
            <span className="flex w-full max-w-8 flex-col-reverse gap-[2px] overflow-hidden rounded-t transition-opacity" style={{ height: `${(totals[i] / top) * 100}%`, opacity: on === null || on === i ? 1 : 0.4 }}>{d.values.map((v, k) => v > 0 && <span key={k} className={SERIES[k]} style={{ flex: `${v} 0 0` }} />)}</span>
          </button>))}
      </div>
      <div className="mt-1.5 flex gap-[2px] pr-11 text-xs text-mute sm:gap-[3px]" aria-hidden>{data.map((d, i) => <span key={d.key} className="min-w-0 flex-1 text-center whitespace-nowrap">{i % every === 0 ? <span className="-mx-4 inline-block">{d.label}</span> : ''}</span>)}</div>
    </figure>
  )
}
