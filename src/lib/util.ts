import type { ISODate } from '../types'

export const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12)

const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => iso(new Date())
const utc = (d: ISODate) => { const [y, m, day] = d.split('-').map(Number); return Date.UTC(y, m - 1, day) }
export const addDays = (d: ISODate, n: number): ISODate => new Date(utc(d) + n * 864e5).toISOString().slice(0, 10)
export const diffDays = (a: ISODate, b: ISODate) => Math.round((utc(b) - utc(a)) / 864e5)
export const dateRange = (from: ISODate, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i))
export const weekday = (d: ISODate) => new Date(utc(d)).getUTCDay()

const f = (opt: Intl.DateTimeFormatOptions) => { const x = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...opt }); return (d: ISODate) => (d ? x.format(new Date(utc(d))) : '') }
export const fmtDate = f({ day: 'numeric', month: 'short' })
export const fmtDateY = f({ day: 'numeric', month: 'short', year: 'numeric' })
export const fmtDay = f({ weekday: 'short' })
export const fmtLong = f({ weekday: 'long', day: 'numeric', month: 'long' })
export const fmtTime = (ts: number) => new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
export const fmtTs = (ts: number) => `${fmtDate(iso(new Date(ts)))}, ${fmtTime(ts)}`
/** "20:00" as people say it: "8:00 pm". */
export const fmtClock = (t: string) => { const [h, m] = t.split(':').map(Number); return Number.isNaN(h) ? t : `${h % 12 || 12}:${pad(m || 0)} ${h < 12 ? 'am' : 'pm'}` }
export const ago = (ts: number) => {
  const m = Math.max(0, Math.round((Date.now() - ts) / 6e4))
  return m < 1 ? 'just now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d`
}
/** As above, for a moment in the past: "just now" or "5 min ago". */
export const since = (ts: number) => { const a = ago(ts); return a === 'just now' ? a : `${a} ago` }

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
export const sum = <T,>(a: T[], fn: (x: T) => number) => a.reduce((t, x) => t + fn(x), 0)
export const inr = (n: number) => (n < 0 ? '−' : '') + '₹' + Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: n % 1 ? 2 : 0, minimumFractionDigits: n % 1 ? 2 : 0 })
export const inrShort = (n: number) => Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : Math.abs(n) >= 1000 ? `₹${(n / 1000).toFixed(n >= 1e4 ? 0 : 1)}k` : `₹${Math.round(n)}`
export const rs = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

const csvCell = (v: unknown) => {
  let s = String(v ?? '')
  if (typeof v !== 'number' && /^[=+\-@]/.test(s)) s = "'" + s // stop spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const toCsv = (cols: string[], rows: unknown[][]) => [cols, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
export function download(name: string, content: BlobPart, type = 'text/csv') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(type.startsWith('text') ? ['\ufeff', content] : [content], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
