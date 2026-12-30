import type { ReactNode } from 'react'
import type { Data, Stay } from '../types'
import { fmtDate, iso, r2, sum } from '../lib/util'

export type Cell = string | number
export interface Rep { cols: string[]; rows: Cell[][]; total?: Cell[]; chart?: ReactNode; note?: string }
/** `now`: shows today's position, so dates do not apply. `pick`: columns to offer as drop-down filters. */
export type Def = [key: string, label: string, make: (d: Data, a: string, b: string) => Rep, opt?: { now?: boolean; pick?: string[]; link?: string }]

export const g = (d: Data, id?: string) => d.guests.find((x) => x.id === id)
export const gname = (d: Data, id?: string) => g(d, id)?.name ?? ''
export const room = (d: Data, id?: string) => d.rooms.find((r) => r.id === id)?.number ?? '—'
export const inRange = (x: string, a: string, b: string) => x >= a && x <= b
export const day = (ts: number) => iso(new Date(ts))
export const R = Math.round
export const totals = (rows: Cell[][], label = 'Total'): Cell[] => rows[0]?.map((_, i) => (i === 0 ? label : rows.every((r) => typeof r[i] === 'number') ? r2(sum(rows, (r) => r[i] as number)) : '')) ?? []
export const span = (s: Stay) => `${fmtDate(s.checkIn)} to ${fmtDate(s.checkOut)}`
export const byNo = (x: Cell[], y: Cell[]) => String(x[0]).localeCompare(String(y[0]), 'en', { numeric: true })
/** Adds rows up by a key, in the order of the first number, largest first. */
export function groupBy<T>(list: T[], key: (x: T) => string, vals: ((x: T) => number)[], sort = 0): Cell[][] {
  const m = new Map<string, number[]>()
  for (const x of list) { const k = key(x), e = m.get(k) ?? vals.map(() => 0); vals.forEach((f, i) => { e[i] += f(x) }); m.set(k, e) }
  return [...m].map(([k, v]): Cell[] => [k, ...v.map(r2)]).sort((x, y) => (y[sort + 1] as number) - (x[sort + 1] as number))
}
