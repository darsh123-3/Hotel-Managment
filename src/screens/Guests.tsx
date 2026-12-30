'use client'
import { Building2, Cake, Contact, Plus, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useLang } from '../i18n'
import type { Company, Guest, PayMode, Stay } from '../types'
import { paidFor } from '../lib/billing'
import { companyDue } from '../lib/insights'
import { waLink } from '../lib/receipts'
import { addDays, fmtDate, inr, sum, uid } from '../lib/util'
import { useStore } from '../store'
import { attempt, Badge, Button, Card, Check, Empty, Field, Input, Modal, Num, Page, Select, Tabs } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { StayBadge } from '../ui/shared'
import { useUi } from '../ui/Shell'
import { MateForm, ModePick } from './StayDesk'

export default function Guests() {
  useLang()
  const s = useStore()
  const [tab, setTab] = useState<'guests' | 'house' | 'companies'>('guests'), [q, setQ] = useState('')
  const [g, setG] = useState<Guest | null>(null), [c, setC] = useState<Company | null>(null), [pay, setPay] = useState<Company | null>(null)
  const stats = useMemo(() => { const m = new Map<string, { n: number; spent: number; last: string }>(); const paid = new Map<string, number>(); for (const p of s.payments) paid.set(p.refId, (paid.get(p.refId) ?? 0) + p.amount); for (const x of s.stays) if (['checkedout', 'checkedin'].includes(x.status)) { const e = m.get(x.guestId) ?? { n: 0, spent: 0, last: '' }; e.n++; e.spent += paid.get(x.id) ?? 0; if (x.checkIn > e.last) e.last = x.checkIn; m.set(x.guestId, e) } return m }, [s.stays, s.payments])
  const t = q.toLowerCase()
  const list = s.guests.filter((x) => !t || [x.name, x.phone, x.city, x.email].some((v) => v.toLowerCase().includes(t))).sort((a, b) => (stats.get(b.id)?.spent ?? 0) - (stats.get(a.id)?.spent ?? 0))
  const soon = new Set(Array.from({ length: 8 }, (_, i) => addDays(s.businessDate, i).slice(5)))
  const bdays = s.guests.filter((x) => x.dob && soon.has(x.dob.slice(5))).slice(0, 5)
  return (
    <Page title="Guests and companies" actions={tab === 'companies' && <Button kind="primary" icon={Plus} onClick={() => setC({ id: uid(), name: '', kind: 'corporate', gstin: '', contact: '', phone: '', creditLimit: 50000, discountPct: 0 })}>Add company</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-3"><Tabs value={tab} onChange={setTab} items={[['guests', 'Guests'], ['house', `Staying now ${s.stays.filter((x) => x.status === 'checkedin').length}`], ['companies', 'Companies and agents']]} />{tab === 'guests' && <Input className="sm:w-72" placeholder="Name, phone or city" aria-label="Filter guests" value={q} onChange={(e) => setQ(e.target.value)} />}</div>
      {tab === 'house' ? <InHouse onGuest={setG} /> : tab === 'guests' ? <>
        {bdays.length > 0 && <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-warn-soft px-4 py-2.5 text-warn"><Cake size={17} /> Birthdays this week: {bdays.map((x) => <a key={x.id} className="underline" target="_blank" rel="noreferrer" href={waLink(x.phone, `Happy birthday ${x.name}! Warm wishes from all of us at ${s.settings.property.name}.`)}>{x.name} ({fmtDate(s.businessDate.slice(0, 4) + x.dob!.slice(4))})</a>)}</p>}
        <Card pad={false}>{list.length ? <table className="tbl stack"><thead><tr><th>Guest</th><th>City</th><th className="r">Stays</th><th className="r">Spent</th><th>Last stay</th></tr></thead><tbody>{list.slice(0, 100).map((x) => { const v = stats.get(x.id); return <tr key={x.id} className="cursor-pointer hover:bg-sunk/60" onClick={() => setG(x)}><td><button className="font-medium">{x.name}</button> {x.vip && <Badge tone="warn">VIP</Badge>} {x.blocked && <Badge tone="bad">Do not host</Badge>}<div className="text-[14px] text-mute">{x.phone}</div></td><td data-label="City">{x.city}</td><td className="r" data-label="Stays">{v?.n ?? 0}</td><td className="r" data-label="Spent">{inr(Math.round(v?.spent ?? 0))}</td><td data-label="Last stay">{v?.last && fmtDate(v.last)}</td></tr> })}</tbody></table> : <Empty icon={Contact} title="No guests found" />}</Card></>
        : <Card pad={false}>{s.companies.length ? <table className="tbl stack"><thead><tr><th>Company</th><th>Contact</th><th className="r">Discount</th><th className="r">Owes you</th><th className="r">Credit limit</th><th /></tr></thead><tbody>{s.companies.map((x) => { const due = companyDue(s, x.id); return <tr key={x.id}><td><button className="font-medium hover:underline" onClick={() => setC(x)}>{x.name}</button><div className="text-[14px] text-mute">{x.kind === 'agent' ? 'Travel agent' : 'Company'}{x.gstin && `, ${x.gstin}`}</div></td><td data-label="Contact">{x.contact}<div className="text-[14px] text-mute">{x.phone}</div></td><td className="r" data-label="Discount">{x.discountPct}%</td><td className="r font-medium" data-label="Owes you">{inr(due)}</td><td className="r" data-label="Credit limit">{inr(x.creditLimit)}</td><td className="r">{due > 0 && <Button small onClick={() => setPay(x)}>Receive payment</Button>}</td></tr> })}</tbody></table> : <Empty icon={Building2} title="No companies yet">Add companies that book often to give them credit and a fixed discount.</Empty>}</Card>}
      {g && <GuestForm g={g} onClose={() => setG(null)} />}
      {c && <CompanyForm c={c} onClose={() => setC(null)} />}
      {pay && <Receive c={pay} onClose={() => setPay(null)} />}
    </Page>
  )
}
/** Everyone in the hotel tonight, with the people whose details are still missing. */
function InHouse({ onGuest }: { onGuest: (g: Guest) => void }) {
  const s = useStore()
  const [q, setQ] = useState(''), [city, setCity] = useState(''), [co, setCo] = useState(''), [add, setAdd] = useState<Stay | null>(null)
  const rows = s.stays.filter((x) => x.status === 'checkedin').map((st) => { const list = [st.guestId, ...(st.mates ?? [])].map((id) => s.guests.find((g) => g.id === id)!).filter(Boolean); return { st, list, room: s.rooms.find((r) => r.id === st.roomId)?.number ?? '', co: s.companies.find((c) => c.id === st.companyId)?.name ?? '', missing: Math.max(0, st.adults + st.children - list.length) } }).sort((a, b) => a.room.localeCompare(b.room, 'en', { numeric: true }))
  const uniq = (l: string[]) => [...new Set(l.filter(Boolean))].sort(), t = q.trim().toLowerCase()
  const show = rows.filter((r) => (!co || r.co === co) && (!city || r.list.some((g) => g.city === city)) && (!t || r.room.includes(t) || r.st.no.toLowerCase().includes(t) || r.list.some((g) => `${g.name} ${g.phone}`.toLowerCase().includes(t))))
  const people = sum(rows, (r) => r.st.adults + r.st.children), gap = sum(rows, (r) => r.missing)
  return <>
    <div className="mb-4 flex flex-wrap items-end gap-3"><Field label="Name, room or booking" className="w-full sm:w-60"><Input value={q} onChange={(e) => setQ(e.target.value)} /></Field><Field label="City"><Select className="!w-40" value={city} onChange={(v) => setCity(v)} options={[['', 'All'], ...uniq(rows.flatMap((r) => r.list.map((g) => g.city)))]} /></Field><Field label="Company"><Select className="!w-44" value={co} onChange={(v) => setCo(v)} options={[['', 'All'], ...uniq(rows.map((r) => r.co))]} /></Field><span className="ml-auto self-center text-mute">{`${people} people in ${rows.length} rooms`}</span></div>
    {gap > 0 && <p className="mb-4 rounded-xl bg-warn-soft px-4 py-2.5 text-warn">{`${gap} people have no name or ID saved yet. The police register needs them.`}</p>}
    <Card pad={false}>{show.length ? <table className="tbl stack"><thead><tr><th>Room</th><th>Guests</th><th>From</th><th>Company</th><th>Until</th><th /></tr></thead><tbody>{show.map(({ st, list, room, co: c, missing }) => <tr key={st.id}><td><Link href={`/stay-desk/${st.id}`} className="font-display text-lg font-semibold hover:underline">{room}</Link><div className="text-[14px] text-mute">{st.no}</div></td><td className="min-w-52"><ul className="space-y-1.5">{list.map((g) => <li key={g.id}><button className="font-medium hover:underline" onClick={() => onGuest(g)}>{g.name}</button> {g.vip && <Badge tone="warn">VIP</Badge>} {!g.idNumber && <Badge tone="bad">No ID</Badge>}<div className="text-[14px] text-mute">{[g.phone, g.email].filter(Boolean).join(', ')}</div></li>)}{missing > 0 && <li className="text-warn">{`${missing} more to add`}</li>}</ul></td><td data-label="From">{[list[0]?.city, list[0]?.nationality].filter(Boolean).join(', ')}</td><td data-label="Company">{c || '—'}</td><td data-label="Until" className="whitespace-nowrap">{fmtDate(st.checkOut)}</td><td className="r"><Button small kind={missing > 0 ? 'primary' : 'plain'} icon={UserPlus} onClick={() => setAdd(st)}>Add guest</Button></td></tr>)}</tbody></table> : <Empty icon={Contact} title="No guests found" />}</Card>
    {add && <MateForm st={add} onClose={() => setAdd(null)} />}
  </>
}
function Receive({ c, onClose }: { c: Company; onClose: () => void }) {
  const s = useStore(); const [a, set] = useState(companyDue(s, c.id)), [m, setM] = useState<PayMode>('bank')
  return <Modal title={`Payment from ${c.name}`} onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.addPayment({ refType: 'company', refId: c.id, mode: m, amount: a, ref: '', note: c.name }); return true }, 'Payment saved')) onClose() }}>Save payment</Button>}><div className="space-y-4"><Field label="Amount"><Num value={a} onChange={set} /></Field><ModePick ota={false} value={m} onChange={setM} /></div></Modal>
}
function CompanyForm({ c, onClose }: { c: Company; onClose: () => void }) {
  const s = useStore(); const [f, set] = useState(c); const up = (p: Partial<Company>) => set({ ...f, ...p })
  return <Modal title={c.name || 'New company'} onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.saveCompany(f); return true }, 'Company saved')) onClose() }}>Save company</Button>}><div className="grid grid-cols-2 gap-3"><Field label="Name" className="col-span-2"><Input value={f.name} onChange={(e) => up({ name: e.target.value })} /></Field><Field label="Type"><Select value={f.kind} onChange={(v) => up({ kind: v as Company['kind'] })} options={[['corporate', 'Company'], ['agent', 'Travel agent']]} /></Field><Field label="GSTIN"><Input value={f.gstin} maxLength={15} onChange={(e) => up({ gstin: e.target.value.toUpperCase() })} /></Field><Field label="Contact person"><Input value={f.contact} onChange={(e) => up({ contact: e.target.value })} /></Field><Field label="Phone"><Input value={f.phone} onChange={(e) => up({ phone: e.target.value })} /></Field><Field label="Credit limit"><Num value={f.creditLimit} onChange={(creditLimit) => up({ creditLimit })} /></Field><Field label="Room discount %"><Num max={100} value={f.discountPct} onChange={(discountPct) => up({ discountPct })} /></Field></div></Modal>
}
function GuestForm({ g, onClose }: { g: Guest; onClose: () => void }) {
  const s = useStore(); const [f, set] = useState(g); const up = (p: Partial<Guest>) => set({ ...f, ...p })
  const stays = s.stays.filter((x) => x.guestId === g.id).sort((a, b) => b.checkIn.localeCompare(a.checkIn))
  const newBooking = useUi((u) => u.newBooking)
  return (
    <Modal wide title={g.name} onClose={onClose} footer={<><Button className="mr-auto" onClick={() => { onClose(); newBooking({ guestId: g.id }) }}>Book again</Button><Button kind="primary" onClick={() => { if (attempt(() => { s.saveGuest(f); return true }, 'Guest saved')) onClose() }}>Save guest</Button></>}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="grid grid-cols-2 content-start gap-3"><Field label="Name" className="col-span-2"><Input value={f.name} onChange={(e) => up({ name: e.target.value })} /></Field><Field label="Phone"><Input value={f.phone} onChange={(e) => up({ phone: e.target.value })} /></Field><Field label="Email"><Input value={f.email} onChange={(e) => up({ email: e.target.value })} /></Field><Field label="City"><Input value={f.city} onChange={(e) => up({ city: e.target.value })} /></Field><Field label="ID number"><Input value={f.idNumber ?? ''} placeholder={f.idType ?? 'Aadhaar'} disabled /></Field><Field label="Nationality"><Input value={f.nationality} onChange={(e) => up({ nationality: e.target.value })} /></Field><Field label="Address" className="col-span-2"><Input value={f.address ?? ''} onChange={(e) => up({ address: e.target.value })} /></Field><Field label="Birthday"><DateInput optional min="1920-01-01" max={s.businessDate} value={f.dob ?? ''} onChange={(v) => up({ dob: v })} /></Field><Field label="Gender"><Select value={f.gender ?? ''} onChange={(v) => up({ gender: v })} options={[['', 'Not set'], 'Male', 'Female', 'Other']} /></Field><Field label="Likes and needs" className="col-span-2"><Input placeholder="High floor, Jain food" value={f.preferences} onChange={(e) => up({ preferences: e.target.value })} /></Field><Field label="Private notes" className="col-span-2"><textarea className="field" rows={2} value={f.notes} onChange={(e) => up({ notes: e.target.value })} /></Field><Check label="VIP guest" checked={f.vip} onChange={(vip) => up({ vip })} /><Check label="Do not host again" checked={f.blocked} onChange={(blocked) => up({ blocked })} /></div>
        <div><h3 className="mb-2 font-semibold">Stay history</h3>{stays.length ? <ul>{stays.map((x) => <li key={x.id} className="flex items-center justify-between gap-2 border-b border-line/70 py-2"><Link href={`/stay-desk/${x.id}`} onClick={onClose} className="hover:underline">{fmtDate(x.checkIn)} to {fmtDate(x.checkOut)}<span className="text-mute">, room {s.rooms.find((r) => r.id === x.roomId)?.number ?? '—'}</span></Link><span className="num flex items-center gap-2">{inr(Math.round(paidFor(s, x.id)))}<StayBadge s={x.status} /></span></li>)}</ul> : <p className="text-mute">No stays yet.</p>}<p className="num mt-3 text-mute">Total paid {inr(Math.round(sum(stays, (x) => paidFor(s, x.id))))}</p></div>
      </div>
    </Modal>
  )
}
