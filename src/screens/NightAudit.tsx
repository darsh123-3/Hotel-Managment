'use client'
import { CircleAlert, CircleCheck, MoonStar, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import Link from 'next/link'
import { useLang } from '../i18n'
import type { AuditReport } from '../types'
import { DayRecords, type DayKind } from './DayRecords'
import { addDays, fmtDate, fmtLong, inr, plural, today } from '../lib/util'
import { useStore } from '../store'
import { attempt, Button, Card, Check, Page, Stat } from '../ui/kit'

export default function NightAudit() {
  useLang()
  const s = useStore()
  const bd = s.businessDate
  const late = s.stays.filter((x) => x.status === 'reserved' && x.checkIn <= bd)
  const [keep, setKeep] = useState<Set<string>>(new Set())
  const [rep, setRep] = useState<AuditReport | null>(null)
  const [look, setLook] = useState<{ kind: DayKind; date: string } | null>(null)
  const orders = s.orders.filter((o) => o.status === 'open')
  const house = s.stays.filter((x) => x.status === 'checkedin')
  const over = house.filter((x) => x.checkOut <= bd), noId = house.filter((x) => !s.guests.find((g) => g.id === x.guestId)?.idNumber)
  const shift = s.shifts.some((x) => !x.closedAt)
  const early = bd >= today() && new Date().getHours() < 20
  const items: { bad?: boolean; warn?: boolean; text: string; to?: string }[] = [
    orders.length ? { bad: true, text: `${plural(orders.length, 'food order')} still open. Close them first.`, to: '/pos' } : { text: 'All food orders are closed' },
    over.length ? { warn: true, text: `${plural(over.length, 'guest')} due out today still here. They will be charged one more night.`, to: '/' } : { text: 'Everyone due out has checked out' },
    noId.length ? { warn: true, text: `${plural(noId.length, 'guest')} without ID on file`, to: '/' } : { text: 'ID on file for every guest' },
    shift ? { warn: true, text: 'A cash shift is still open', to: '/accounts' } : { text: 'Cash shift closed' },
  ]
  return (
    <Page title="Night audit" sub={`Closes ${fmtLong(bd)}, charges tonight’s rooms and moves the hotel to ${fmtDate(addDays(bd, 1))}.`}>
      {rep && <section className="mb-6 rounded-xl border border-ok/30 bg-ok-soft p-4"><h2 className="mb-3 text-lg font-semibold text-ok">{fmtLong(rep.date)} is closed</h2><Report r={rep} open={(kind) => setLook({ kind, date: rep.date })} /></section>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Before you close"><ul className="space-y-3">{items.map((i) => <li key={i.text} className="flex items-start gap-3">{i.bad ? <CircleAlert size={19} className="mt-0.5 shrink-0 text-bad" /> : i.warn ? <TriangleAlert size={19} className="mt-0.5 shrink-0 text-warn" /> : <CircleCheck size={19} className="mt-0.5 shrink-0 text-ok" />}<span className="flex-1">{i.text}</span>{i.to && <Link className="text-brand underline" href={i.to}>Go there</Link>}</li>)}</ul></Card>
        <Card title={`Not arrived yet (${late.length})`}>{late.length ? <><p className="mb-2 text-mute">Ticked bookings are moved to tomorrow. The rest are marked no-show and their rooms released.</p>{late.map((x) => <Check key={x.id} checked={keep.has(x.id)} onChange={(b) => setKeep((k) => { const n = new Set(k); if (b) n.add(x.id); else n.delete(x.id); return n })} label={<>{s.guests.find((g) => g.id === x.guestId)?.name} <span className="text-mute">{x.source}</span></>} />)}</> : <p className="text-mute">Everyone expected has arrived.</p>}</Card>
      </div>
      {early && <p className="mt-5 rounded-lg bg-warn-soft px-4 py-3 text-warn">It is early to close today. Usually this is done after 8 pm, when arrivals are finished. It cannot be undone.</p>}
      <Button kind="primary" icon={MoonStar} className="mt-5 h-12 px-6" disabled={orders.length > 0} onClick={() => { const r = attempt(() => s.nightAudit(late.filter((x) => !keep.has(x.id)).map((x) => x.id)), 'Day closed'); if (r) { setRep(r); setKeep(new Set()) } }}>Close {fmtDate(bd)}: charge {plural(house.length, 'room')}</Button>
      <h2 className="mt-8 mb-3 text-lg font-semibold">Earlier days</h2>
      <Card pad={false}><table className="tbl"><thead><tr><th>Day</th><th>Closed by</th><th className="r">Rooms sold</th><th className="r">Room revenue</th><th className="r">Other revenue</th><th className="r">Collected</th></tr></thead><tbody>{[...s.audits].reverse().slice(0, 30).map((r) => <tr key={r.date}><td className="font-medium">{fmtDate(r.date)}</td><td>{r.by}</td>{([['sold', `${r.occupied} of ${r.rooms}`], ['rooms', inr(Math.round(r.roomRevenue))], ['other', inr(Math.round(r.otherRevenue))], ['paid', inr(Math.round(r.collections))]] as [DayKind, string][]).map(([kind, v]) => <td key={kind} className="r"><button className="underline decoration-line underline-offset-4 hover:text-brand hover:decoration-brand" onClick={() => setLook({ kind, date: r.date })}>{v}</button></td>)}</tr>)}</tbody></table></Card>
      {look && <DayRecords {...look} onClose={() => setLook(null)} />}
    </Page>
  )
}
const Report = ({ r, open }: { r: AuditReport; open: (k: DayKind) => void }) => <><div className="grid grid-cols-2 gap-3 text-ink lg:grid-cols-4"><Stat label="Rooms sold" value={`${r.occupied} of ${r.rooms}`} note={`${plural(r.posted, 'night')} charged`} onClick={() => open('sold')} /><Stat label="Room revenue" value={inr(Math.round(r.roomRevenue))} onClick={() => open('rooms')} /><Stat label="Other revenue" value={inr(Math.round(r.otherRevenue))} onClick={() => open('other')} /><Stat label="Collected" value={inr(Math.round(r.collections))} note={plural(r.noShows, 'no-show')} onClick={() => open('paid')} /></div>{r.warnings.length > 0 && <ul className="mt-3 list-disc pl-5 text-warn">{r.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}</>
