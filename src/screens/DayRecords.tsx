import { ReceiptText } from 'lucide-react'
import type { ReactNode } from 'react'
import { useGo } from '../hooks/nav'
import { chargeNet } from '../lib/billing'
import { paidBy } from '../lib/insights'
import { fmtDate, fmtTime, inr, r2, sum } from '../lib/util'
import { useStore } from '../store'
import { Empty, Modal } from '../ui/kit'
import { payName } from '../ui/shared'

export interface Rec { id: string; a: ReactNode; b?: ReactNode; end?: ReactNode; onClick?: () => void }
/** The records behind a number. Tap one to open it. */
export function Records({ title, note, rows, total, empty = 'Nothing recorded', onClose }: { title: string; note?: ReactNode; rows: Rec[]; total?: ReactNode; empty?: string; onClose: () => void }) {
  return (
    <Modal calm title={title} onClose={onClose}>
      {note && <p className="mb-3 text-mute">{note}</p>}
      {rows.length ? <ul className="-mx-2">{rows.map((r) => { const body = <><span className="min-w-0 flex-1"><span className="block font-medium">{r.a}</span>{r.b && <span className="block text-[14px] text-mute">{r.b}</span>}</span><span className="num shrink-0 text-right font-medium">{r.end}</span></>; return <li key={r.id} className="border-t border-line/70 first:border-t-0">{r.onClick ? <button onClick={r.onClick} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-sunk/70">{body}</button> : <div className="flex items-center gap-3 px-2 py-2.5">{body}</div>}</li> })}</ul> : <Empty icon={ReceiptText} title={empty} />}
      {total !== undefined && rows.length > 0 && <div className="num mt-2 flex justify-between border-t border-line pt-3 font-semibold"><span>Total</span><span>{total}</span></div>}
    </Modal>
  )
}

/** `sold`: rooms that were sold. `rooms`: every room, with what it earned. `other`: food and services. `paid`: money received. */
export type DayKind = 'sold' | 'rooms' | 'other' | 'paid'
export function DayRecords({ kind, date, onClose }: { kind: DayKind; date: string; onClose: () => void }) {
  const s = useStore(), go = useGo(), on = fmtDate(date)
  const open = (id: string) => () => { onClose(); go(`/stay-desk/${id}`) }
  const who = (id: string) => s.guests.find((g) => g.id === id)?.name, no = (id?: string) => s.rooms.find((r) => r.id === id)?.number
  if (kind === 'paid') {
    const list = s.payments.filter((p) => p.date === date && p.mode !== 'company').sort((a, b) => b.ts - a.ts)
    return <Records title={`Collected on ${on}`} rows={list.map((p) => ({ id: p.id, a: paidBy(s, p.refId), b: [fmtTime(p.ts), payName(p.mode), p.note].filter(Boolean).join(', '), end: <span className={p.amount < 0 ? 'text-bad' : ''}>{inr(p.amount)}</span>, onClick: s.stays.some((x) => x.id === p.refId) ? open(p.refId) : undefined }))} total={inr(r2(sum(list, (p) => p.amount)))} onClose={onClose} />
  }
  const charges = s.stays.flatMap((x) => x.charges.filter((c) => c.date === date && !c.voided).map((c) => ({ x, c, v: chargeNet(c) })))
  if (kind === 'other') {
    const extra = charges.filter((q) => q.c.kind !== 'room'), bills = s.invoices.filter((i) => i.date === date && i.kind !== 'stay')
    return <Records title={`Other income on ${on}`} note="Before GST." rows={[...extra.map(({ x, c, v }) => ({ id: c.id, a: c.desc, b: `${who(x.guestId)}, ${x.no}`, end: inr(v), onClick: open(x.id) })), ...bills.map((i) => ({ id: i.no, a: i.name || { order: 'Restaurant', event: 'Event', sale: 'Counter sale', stay: '' }[i.kind], b: i.no, end: inr(i.taxable) }))]} total={inr(r2(sum(extra, (q) => q.v) + sum(bills, (i) => i.taxable)))} onClose={onClose} />
  }
  const sold = charges.filter((q) => q.c.kind === 'room').map((q) => ({ ...q, room: s.shifted.filter((m) => m.stayId === q.x.id && m.date > date).sort((a, b) => a.ts - b.ts)[0]?.from || no(q.x.roomId) || '' })).sort((a, b) => a.room.localeCompare(b.room)), all = r2(sum(sold, (q) => q.v))
  const rows: Rec[] = sold.map(({ x, c, v, room }) => ({ id: c.id, a: `Room ${room}`, b: who(x.guestId), end: inr(v), onClick: open(x.id) }))
  if (kind === 'rooms') for (const r of s.rooms) if (!sold.some((q) => q.room === r.number)) rows.push({ id: r.id, a: `Room ${r.number}`, b: 'Not sold', end: inr(0) })
  return <Records title={kind === 'sold' ? `Rooms sold on ${on}` : `Every room on ${on}`} note={!sold.length ? undefined : kind === 'sold' ? `${inr(all)} from ${sold.length} rooms is ${inr(Math.round(all / sold.length))} a room, before GST.` : `${inr(all)} shared over all ${s.rooms.length} rooms is ${inr(Math.round(all / s.rooms.length))} each, before GST.`} rows={rows.sort((a, b) => String(a.a).localeCompare(String(b.a)))} total={inr(all)} empty="No rooms were sold" onClose={onClose} />
}
