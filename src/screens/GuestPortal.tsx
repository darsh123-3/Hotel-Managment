'use client'
import clsx from 'clsx'
import { CircleCheck, Minus, Plus, Star, Wifi } from 'lucide-react'
import { useState } from 'react'
import { usePathId } from '../hooks/nav'
import { useLang } from '../i18n'
import type { Stay } from '../types'
import { paidFor, stayBill } from '../lib/billing'
import { upiLink } from '../lib/receipts'
import { since, fmtDate, inr, r2, sum } from '../lib/util'
import { useStore } from '../store'
import { attempt, Button, Card, Field, HUES, Input, soft, Select, Tabs, toast } from '../ui/kit'
import { TimeInput } from '../ui/picker'
import { LangSwitch } from '../ui/Lang'
import { ID_TYPES, Qr } from '../ui/shared'
import { Diet } from './Pos'

const ASK = ['Extra towels', 'Clean my room', 'Drinking water', 'Extra pillow', 'Something is broken', 'Wake-up call', 'Call a taxi', 'Collect laundry']
/** The guest's own page. Before arrival: online check-in. During the stay: bill, food and requests. After: feedback. */
export default function GuestPortal() {
  useLang()
  const id = usePathId()
  const s = useStore()
  const st = s.stays.find((x) => x.id === id)
  const g = s.guests.find((x) => x.id === st?.guestId)
  const p = s.settings.property
  if (!st || !g || ['cancelled', 'noshow'].includes(st.status)) return <div className="flex min-h-dvh items-center justify-center p-6 text-center"><div><h1 className="text-2xl font-semibold">This link is not active</h1><p className="mt-1 text-mute">Please call the hotel on {p.phone}.</p></div></div>
  const room = s.rooms.find((r) => r.id === st.roomId)
  return (
    <div className="min-h-dvh bg-bg"><header className="bg-linear-to-br from-nav to-nav-2 px-5 pt-5 pb-8 text-white"><div className="mx-auto mb-5 max-w-xl"><LangSwitch full onDark /></div><div className="mx-auto flex max-w-xl items-end justify-between"><div><p className="text-nav-ink">{p.name}</p><h1 className="text-[28px] leading-tight font-semibold">Welcome, {g.name.split(' ')[0]}</h1><p className="text-nav-ink">{fmtDate(st.checkIn)} to {fmtDate(st.checkOut)}</p></div>{st.status === 'checkedin' && <div className="rounded-xl rounded-t-3xl bg-gold px-4 pt-5 pb-2 font-display text-2xl font-semibold text-on-gold">{room?.number}</div>}</div></header>
      <main className="mx-auto max-w-xl space-y-4 p-4 pb-16">{st.status === 'reserved' ? <Pre st={st} /> : st.status === 'checkedin' ? <Staying st={st} /> : <Rate st={st} />}</main></div>
  )
}

function Pre({ st }: { st: Stay }) {
  const s = useStore()
  const g = s.guests.find((x) => x.id === st.guestId)!
  const [f, set] = useState({ idType: 'Aadhaar', idNumber: '', city: g.city, eta: st.eta, email: g.email })
  if (st.preCheckin) return <Card><div className="py-6 text-center"><CircleCheck size={38} className="mx-auto mb-2 text-ok" /><h2 className="text-xl font-semibold">You are all set</h2><p className="mt-1 text-mute">Show your ID card at the desk and collect your key. Rooms are ready from {s.settings.property.checkInTime}.</p></div></Card>
  return (
    <Card title="Check in online"><p className="mb-4 text-mute">Takes a minute, and saves you the form at the desk.</p><div className="grid grid-cols-2 gap-3"><Field label="ID type"><Select value={f.idType} onChange={(v) => set({ ...f, idType: v })} options={ID_TYPES} /></Field><Field label="ID number" hint={f.idType === 'Aadhaar' ? 'We keep only the last 4 digits' : undefined}><Input value={f.idNumber} onChange={(e) => set({ ...f, idNumber: e.target.value })} /></Field><Field label="Coming from"><Input value={f.city} onChange={(e) => set({ ...f, city: e.target.value })} /></Field><Field label="Arrival time"><TimeInput optional value={f.eta} onChange={(v) => set({ ...f, eta: v })} /></Field><Field label="Email for your bill" className="col-span-2"><Input type="email" value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} /></Field></div><Button kind="primary" className="mt-4 h-12 w-full" disabled={f.idNumber.trim().length < 4} onClick={() => attempt(() => s.preCheckin(st.id, f), 'Thank you, see you soon')}>Finish check-in</Button></Card>
  )
}

function Staying({ st }: { st: Stay }) {
  const s = useStore()
  const [tab, setTab] = useState<'ask' | 'food' | 'bill'>('ask')
  const [cart, setCart] = useState<Record<string, number>>({}), [text, setText] = useState('')
  const bill = stayBill(st, s.settings), paid = paidFor(s, st.id), due = r2(bill.total - paid)
  const menu = s.menu.filter((m) => m.active && !m.soldOut), cats = [...new Set(menu.map((m) => m.cat))]
  const total = sum(Object.entries(cart), ([k, n]) => n * (menu.find((m) => m.id === k)?.price ?? 0)), count = sum(Object.values(cart), (n) => n)
  const mine = s.requests.filter((r) => r.stayId === st.id).slice(0, 5)
  const ask = (t: string) => { s.addRequest(st.id, t); toast('Sent to our team') }
  const order = () => { if (attempt(() => { const o = s.openOrder({ type: 'room', stayId: st.id, customer: '', fromGuest: true }); for (const [k, n] of Object.entries(cart)) if (n) s.addItem(o, k, n); return true }, 'Order sent. We will confirm it shortly.')) setCart({}) }
  const bump = (k: string, d: number) => setCart((c) => ({ ...c, [k]: Math.max(0, (c[k] ?? 0) + d) }))
  const upi = due > 0 ? upiLink(s.settings, due, st.no) : ''
  return <>
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3"><Wifi size={18} className="text-brand" /><span>Wi-Fi: <b>{s.settings.property.wifi}</b></span><span className="ml-auto text-mute">Checkout by {s.settings.property.checkOutTime}</span></div>
    <Tabs value={tab} onChange={setTab} items={[['ask', 'Ask for something'], ['food', 'Order food'], ['bill', 'My bill']]} />
    {tab === 'ask' && <><div className="grid grid-cols-2 gap-2.5">{ASK.map((a, i) => <button key={a} onClick={() => ask(a)} className={`min-h-16 rounded-xl px-4 text-left font-medium hover:brightness-95 ${soft[HUES[i % HUES.length]]}`}>{a}</button>)}</div><form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { ask(text.trim()); setText('') } }}><Input aria-label="Something else" placeholder="Something else" value={text} onChange={(e) => setText(e.target.value)} /><Button kind="primary" type="submit">Send</Button></form>{mine.length > 0 && <Card title="Your requests" pad={false}><ul>{mine.map((r) => <li key={r.id} className="flex justify-between border-t border-line/70 px-4 py-2.5"><span>{r.text}</span><span className={r.status === 'done' ? 'text-ok' : 'text-mute'}>{r.status === 'done' ? 'Done' : `Sent ${since(r.ts)}`}</span></li>)}</ul></Card>}</>}
    {tab === 'food' && <>{cats.map((c) => <Card key={c} title={c} pad={false}><ul>{menu.filter((m) => m.cat === c).map((m) => <li key={m.id} className="flex items-center gap-3 border-t border-line/70 px-4 py-2.5"><Diet veg={m.veg} /><span className="flex-1 font-medium">{m.name}</span><span className="num text-mute">{inr(m.price)}</span>{cart[m.id] ? <span className="flex items-center gap-1.5"><Button small icon={Minus} aria-label="One less" onClick={() => bump(m.id, -1)} /><b className="num w-4 text-center">{cart[m.id]}</b><Button small icon={Plus} aria-label="One more" onClick={() => bump(m.id, 1)} /></span> : <Button small onClick={() => bump(m.id, 1)}>Add</Button>}</li>)}</ul></Card>)}{count > 0 && <div className="sticky bottom-3"><Button kind="primary" className="h-13 w-full shadow-lg" onClick={order}>Order {count} items, {inr(total)} plus GST</Button></div>}</>}
    {tab === 'bill' && <Card><ul className="num">{bill.lines.map((l, i) => <li key={i} className="flex justify-between gap-4 border-b border-line/70 py-2"><span>{l.desc}</span><span>{inr(l.amount)}</span></li>)}<li className="flex justify-between py-2"><span>GST</span><span>{inr(r2(bill.cgst + bill.sgst))}</span></li><li className="flex justify-between py-1 text-lg font-semibold"><span>Total so far</span><span>{inr(bill.total)}</span></li><li className="flex justify-between py-1"><span>Paid</span><span>{inr(paid)}</span></li><li className={clsx('flex justify-between py-1 font-semibold', due > 0 && 'text-bad')}><span>{due < 0 ? 'Credit' : 'To pay'}</span><span>{inr(Math.abs(due))}</span></li></ul>{upi && <div className="mt-4 flex flex-col items-center gap-3"><Qr value={upi} /><a href={upi} className="inline-flex h-11 items-center rounded-lg bg-brand px-5 font-medium text-on-brand">Pay {inr(due)} by UPI</a><p className="text-center text-mute">The desk confirms your payment before it shows here.</p></div>}</Card>}
  </>
}

function Rate({ st }: { st: Stay }) {
  const s = useStore()
  const fb = s.settings.feedback
  const [stars, set] = useState(0), [text, setText] = useState(''), [ans, setAns] = useState<Record<string, number>>({})
  const Stars = ({ v, on, size }: { v: number; on: (n: number) => void; size: number }) => <div role="radiogroup" aria-label="Rating" className="flex gap-1.5">{[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={n === v} aria-label={`${n} stars`} onClick={() => on(n)} className="text-gold"><Star size={size} fill={n <= v ? 'currentColor' : 'none'} /></button>)}</div>
  const links = [['Review us on Google', fb.googleUrl], ['Review us on TripAdvisor', fb.tripUrl]].filter(([, u]) => /^https?:\/\//.test(u))
  if (st.feedback) return <Card><div className="py-6 text-center"><CircleCheck size={38} className="mx-auto mb-2 text-ok" /><h2 className="text-xl font-semibold">Thank you for telling us</h2><p className="mt-1 text-mute">Book directly next time for our best price.</p>{links.length > 0 && <div className="mt-4 flex flex-col gap-2">{links.map(([l, u]) => <a key={l} href={u} target="_blank" rel="noreferrer" className="rounded-xl bg-brand px-4 py-3 font-medium text-on-brand">{l}</a>)}</div>}<a href="/book" className="mt-3 inline-block font-medium text-brand underline">Book again</a></div></Card>
  return <Card title="How was your stay?"><Stars v={stars} on={set} size={38} />{fb.questions.length > 0 && <div className="mt-5 space-y-3 border-t border-line pt-4">{fb.questions.map((q) => <div key={q} className="flex flex-wrap items-center justify-between gap-2"><span>{q}</span><Stars v={ans[q] ?? 0} on={(n) => setAns({ ...ans, [q]: n })} size={24} /></div>)}</div>}<Field label="What should we keep or fix?" className="mt-4"><textarea className="field" rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field><Button kind="primary" className="mt-4 h-12 w-full" disabled={!stars} onClick={() => s.feedback(st.id, stars, text, fb.questions.filter((q) => ans[q]).map((q) => ({ q, stars: ans[q] })))}>Send feedback</Button></Card>
}
