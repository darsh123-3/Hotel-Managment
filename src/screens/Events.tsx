'use client'
import clsx from 'clsx'
import { Clock, type LucideIcon, MapPin, PartyPopper, Plus, ReceiptText, Trash2, Users } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useLang } from '../i18n'
import type { EventFn, EventStatus, HotelEvent, Invoice, PayMode } from '../types'
import { eventBill, paidFor } from '../lib/billing'
import { addDays, dateRange, fmtDate, fmtDateY, fmtDay, inr, r2, uid, weekday } from '../lib/util'
import { useStore } from '../store'
import { attempt, Badge, Button, Card, Empty, Field, Input, Modal, Num, Page, Select, Tabs, type Tone } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { BillDialog } from '../ui/shared'
import { ModePick } from './StayDesk'

const ST: Record<EventStatus, [Tone, string]> = { enquiry: ['mute', 'Enquiry'], quoted: ['info', 'Quoted'], confirmed: ['ok', 'Confirmed'], completed: ['brand', 'Completed'], lost: ['bad', 'Lost'] }
export default function Events() {
  useLang()
  const s = useStore()
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [edit, setEdit] = useState<HotelEvent | null>(null), [pay, setPay] = useState<HotelEvent | null>(null), [inv, setInv] = useState<Invoice | null>(null)
  const hall = (id: string) => s.halls.find((h) => h.id === id)?.name ?? 'Hall'
  const blankFn = (date = addDays(s.businessDate, 7), hallId = s.halls[0]?.id ?? ''): EventFn => ({ id: uid(), name: 'Main event', hallId, date, slot: 'Evening', pax: 50, plateRate: 600, hallRate: s.halls.find((h) => h.id === hallId)?.rate ?? 0, menu: '' })
  const blank = (f = blankFn()): HotelEvent => ({ id: uid(), no: '', title: '', type: 'Wedding', contact: '', phone: '', status: 'enquiry', functions: [f], extras: [], discount: 0, notes: '', createdAt: Date.now() })
  const list = [...s.events].sort((a, b) => a.functions[0].date.localeCompare(b.functions[0].date))
  const quote = (e: HotelEvent): Invoice => { const b = eventBill(e, s.settings, hall); return { ...b, no: e.no, date: s.businessDate, ts: Date.now(), kind: 'event', refId: e.id, name: e.contact, phone: e.phone, provisional: true, paid: paidFor(s, e.id), meta: [['Event', e.title], ['Date', fmtDateY(e.functions[0].date)]] } }
  const days = dateRange(s.businessDate, 30)
  return (
    <Page title="Events" sub="Weddings, meetings and parties, from enquiry to final bill." actions={<><Tabs value={view} onChange={setView} items={[['list', 'List'], ['calendar', 'Hall calendar']]} /><Button kind="primary" icon={Plus} disabled={!s.halls.length} onClick={() => setEdit(blank())}>New event</Button></>}>
      {view === 'list' ? <Card pad={false}>{list.length ? <EventList list={list} hall={hall} onEdit={setEdit} onPay={setPay} onQuote={(e) => setInv(quote(e))} onBill={setInv} /> : <Empty icon={PartyPopper} title="No events yet" />}</Card>
        : <Card pad={false}><table className="tbl"><thead><tr><th>Date</th>{s.halls.map((h) => <th key={h.id}>{h.name}<div className="font-normal">up to {h.capacity}</div></th>)}</tr></thead><tbody>{days.map((d) => <tr key={d} className={clsx([0, 6].includes(weekday(d)) && 'bg-sunk/50')}><td className="whitespace-nowrap">{fmtDay(d)} {fmtDate(d)}</td>{s.halls.map((h) => { const hits = s.events.filter((e) => e.status !== 'lost').flatMap((e) => e.functions.filter((f) => f.hallId === h.id && f.date === d).map((f) => ({ e, f }))); return <td key={h.id}>{hits.length ? hits.map(({ e, f }) => <button key={f.id} onClick={() => setEdit(e)} className={clsx('mr-1 mb-1 rounded-md px-2 py-1 text-left text-[14px] font-medium', e.status === 'confirmed' ? 'bg-brand text-on-brand' : 'border border-dashed border-gold bg-warn-soft text-warn')}>{e.title}, {f.slot.toLowerCase()}</button>) : <button className="text-mute hover:text-brand hover:underline" onClick={() => setEdit(blank(blankFn(d, h.id)))}>Free</button>}</td> })}</tr>)}</tbody></table></Card>}
      {edit && <EventForm e={edit} blankFn={blankFn} onClose={() => setEdit(null)} />}
      {pay && <PayEvent e={pay} onClose={() => setPay(null)} />}
      {inv && <BillDialog inv={inv} onClose={() => setInv(null)} />}
    </Page>
  )
}

const TILE: Record<EventStatus, string> = { enquiry: 'bg-sunk text-mute', quoted: 'bg-info-soft text-info', confirmed: 'bg-ok-soft text-ok', completed: 'bg-brand-soft text-brand', lost: 'bg-bad-soft text-bad' }
/** One line per event when there is room. In a narrow window the amounts and buttons move to a second line, so nothing is cut off. */
function EventList({ list, hall, onEdit, onPay, onQuote, onBill }: { list: HotelEvent[]; hall: (id: string) => string; onEdit: (e: HotelEvent) => void; onPay: (e: HotelEvent) => void; onQuote: (e: HotelEvent) => void; onBill: (i: Invoice | null) => void }) {
  const s = useStore()
  return (
    <div className="@container">
      <ul className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 @min-[58rem]:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] @min-[58rem]:gap-x-6">
        {list.map((e) => {
          const total = eventBill(e, s.settings, hall).total, balance = r2(total - paidFor(s, e.id)), first = e.functions[0]
          return (
            <li key={e.id} className="col-span-full grid grid-cols-subgrid items-center gap-y-3 border-b border-line/70 px-4 py-4 last:border-b-0">
              <div className={clsx('w-20 self-start rounded-xl py-2 text-center', TILE[e.status])}><div className="text-[13px]">{fmtDay(first.date)}</div><div className="font-semibold whitespace-nowrap">{fmtDate(first.date)}</div></div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><button className="text-left text-[16px] font-semibold hover:underline" onClick={() => onEdit(e)}>{e.title}</button><Badge tone={ST[e.status][0]}>{ST[e.status][1]}</Badge></div>
                <div className="mt-0.5 text-mute">{e.type}, {e.contact}, {e.no}</div>
                {e.functions.map((f, i) => <div key={f.id} className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                  {i > 0 && <span className="font-medium">{fmtDate(f.date)}</span>}
                  <Detail icon={MapPin}>{hall(f.hallId)}</Detail><Detail icon={Clock}>{f.slot}</Detail><Detail icon={Users}>{f.pax} people</Detail>
                </div>)}
              </div>
              <div className="col-span-full flex flex-wrap items-center gap-x-8 gap-y-3 @min-[58rem]:contents">
                <Money label="Total" value={total} />
                <Money label="Balance" value={balance} strong={balance > 0 && e.status === 'confirmed'} />
                <div className="flex flex-wrap gap-2 sm:ml-auto sm:justify-end">
                  {e.status === 'confirmed' && <Button small onClick={() => onPay(e)}>Take payment</Button>}
                  {e.status === 'completed' ? <Button small icon={ReceiptText} onClick={() => onBill(s.invoices.find((i) => i.no === e.invoiceNo) ?? null)}>Bill</Button> : e.status !== 'lost' && <Button small onClick={() => onQuote(e)}>Quotation</Button>}
                  {e.status === 'confirmed' && <Button small kind="primary" onClick={() => { const i = attempt(() => s.invoiceEvent(e.id), 'Final bill created'); if (i) onBill(i) }}>Final bill</Button>}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
const Detail = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><Icon size={15} className="text-mute" aria-hidden />{children}</span>
const Money = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => <div className="@min-[58rem]:text-right"><div className="text-[13px] text-mute">{label}</div><div className={clsx('num whitespace-nowrap', strong ? 'font-semibold text-bad' : 'font-medium')}>{inr(value)}</div></div>

function PayEvent({ e, onClose }: { e: HotelEvent; onClose: () => void }) {
  const s = useStore()
  const [amount, set] = useState(0), [mode, setMode] = useState<PayMode>('bank')
  return <Modal title={`Payment for ${e.title}`} onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.addPayment({ refType: 'event', refId: e.id, mode, amount, ref: '', note: e.title }); return true }, 'Payment saved')) onClose() }}>Save payment</Button>}><div className="space-y-4"><Field label="Amount"><Num value={amount} onChange={set} /></Field><ModePick ota={false} value={mode} onChange={setMode} /></div></Modal>
}

function EventForm({ e: e0, blankFn, onClose }: { e: HotelEvent; blankFn: () => EventFn; onClose: () => void }) {
  const s = useStore()
  const [e, set] = useState(e0)
  const up = (p: Partial<HotelEvent>) => set((x) => ({ ...x, ...p }))
  const fn = (id: string, p: Partial<EventFn>) => up({ functions: e.functions.map((f) => (f.id === id ? { ...f, ...p } : f)) })
  const bill = eventBill(e, s.settings, () => '')
  const locked = e0.status === 'completed'
  return (
    <Modal wide title={e0.no ? e0.title : 'New event'} onClose={onClose} footer={<><div className="mr-auto self-center"><span className="num font-display text-xl font-semibold">{inr(bill.total)}</span> <span className="text-mute">with GST</span></div>{!locked && <Button kind="primary" onClick={() => { if (attempt(() => { s.saveEvent(e); return true }, 'Event saved')) onClose() }}>Save event</Button>}</>}>
      <fieldset disabled={locked} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3"><Field label="Event name" className="sm:col-span-2"><Input value={e.title} onChange={(x) => up({ title: x.target.value })} /></Field><Field label="Type"><Select value={e.type} onChange={(x) => up({ type: x })} options={s.settings.lists.eventTypes.includes(e.type) ? s.settings.lists.eventTypes : [e.type, ...s.settings.lists.eventTypes]} /></Field>
          <Field label="Contact person"><Input value={e.contact} onChange={(x) => up({ contact: x.target.value })} /></Field><Field label="Phone"><Input value={e.phone} onChange={(x) => up({ phone: x.target.value })} /></Field><Field label="Status"><Select value={e.status} onChange={(x) => up({ status: x as EventStatus })} options={(Object.keys(ST) as EventStatus[]).filter((k) => k !== 'completed' || locked).map((k): [string, string] => [k, ST[k][1]])} /></Field></div>
        <div><div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Functions</h3><Button small icon={Plus} onClick={() => up({ functions: [...e.functions, blankFn()] })}>Add function</Button></div>
          {e.functions.map((f) => <div key={f.id} className="mb-3 grid grid-cols-2 gap-3 rounded-xl border border-line p-3 sm:grid-cols-4">
            <Field label="Function"><Input value={f.name} onChange={(x) => fn(f.id, { name: x.target.value })} /></Field><Field label="Hall"><Select value={f.hallId} onChange={(x) => fn(f.id, { hallId: x, hallRate: s.halls.find((h) => h.id === x)!.rate })} options={s.halls.map((h): [string, string] => [h.id, `${h.name} (${h.capacity})`])} /></Field><Field label="Date"><DateInput value={f.date} onChange={(v) => v && fn(f.id, { date: v })} /></Field><Field label="Time of day"><Select value={f.slot} onChange={(x) => fn(f.id, { slot: x as EventFn['slot'] })} options={['Morning', 'Evening', 'Full day']} /></Field>
            <Field label="People"><Num value={f.pax} onChange={(pax) => fn(f.id, { pax })} /></Field><Field label="Price per plate"><Num value={f.plateRate} onChange={(plateRate) => fn(f.id, { plateRate })} /></Field><Field label="Hall charge"><Num value={f.hallRate} onChange={(hallRate) => fn(f.id, { hallRate })} /></Field><div className="flex items-end gap-2"><Field label="Menu" className="flex-1"><Input value={f.menu} onChange={(x) => { const m = s.setMenus.find((q) => q.name === x.target.value); fn(f.id, m ? { menu: m.name, plateRate: m.rate } : { menu: x.target.value }) }} /></Field>{e.functions.length > 1 && <Button kind="ghost" icon={Trash2} aria-label="Remove function" onClick={() => up({ functions: e.functions.filter((y) => y.id !== f.id) })} />}</div>{s.setMenus.length > 0 && <div className="col-span-full flex flex-wrap items-center gap-2"><span className="text-[14px] text-mute">Set menus</span>{s.setMenus.map((m) => <Button key={m.id} small title={m.items} kind={f.menu === m.name ? 'primary' : 'plain'} onClick={() => fn(f.id, { menu: m.name, plateRate: m.rate })}>{`${m.name} ${inr(m.rate)}`}</Button>)}</div>}{s.setMenus.some((m) => m.name === f.menu) && <p className="col-span-full -mt-1 text-[14px] text-mute">{s.setMenus.find((m) => m.name === f.menu)!.items}</p>}</div>)}</div>
        <div><div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">Extras</h3><Button small icon={Plus} onClick={() => up({ extras: [...e.extras, { id: uid(), desc: 'Decoration', amount: 0 }] })}>Add extra</Button></div>
          {e.extras.map((x) => <div key={x.id} className="mb-2 flex gap-2"><Input aria-label="Extra" value={x.desc} onChange={(v) => up({ extras: e.extras.map((y) => (y.id === x.id ? { ...y, desc: v.target.value } : y)) })} /><Num aria-label="Amount" className="!w-36" value={x.amount} onChange={(amount) => up({ extras: e.extras.map((y) => (y.id === x.id ? { ...y, amount } : y)) })} /><Button kind="ghost" icon={Trash2} aria-label="Remove extra" onClick={() => up({ extras: e.extras.filter((y) => y.id !== x.id) })} /></div>)}</div>
        <div className="grid gap-3 sm:grid-cols-[160px_1fr]"><Field label="Discount in rupees"><Num value={e.discount} onChange={(discount) => up({ discount })} /></Field><Field label="Notes"><Input value={e.notes} onChange={(x) => up({ notes: x.target.value })} /></Field></div>
      </fieldset>
    </Modal>
  )
}
