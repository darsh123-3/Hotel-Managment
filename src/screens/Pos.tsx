'use client'
import clsx from 'clsx'
import { Armchair, ArrowLeft, BedDouble, CalendarClock, CalendarPlus, CircleCheck, ClipboardPen, ConciergeBell, CookingPot, Layers, MessageSquareText, Minus, Plus, Printer, ReceiptText, ShoppingBag, Trash2, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useQuery } from '../hooks/nav'
import { useLang } from '../i18n'
import type { Invoice, MenuItem, Order, PayMode } from '../types'
import { orderBill, orderItems, orderStage, type OrderStage } from '../lib/billing'
import { sectionsOf } from '../lib/stock'
import { printerReady } from '../lib/printer'
import { invoiceReceipt, kotReceipt, whereOf } from '../lib/receipts'
import { ago, fmtClock, fmtDate, inr, r2, uid } from '../lib/util'
import { me, useStore } from '../store'
import { type Option, attempt, Badge, Button, Card, Empty, Field, FilterTiles, HUES, Input, Modal, Note, soft, Num, Page, ReasonDialog, SearchInput, Select, Tabs, toast } from '../ui/kit'
import { DateInput, TimeInput } from '../ui/picker'
import { BillDialog, PrinterButtons, printDoc } from '../ui/shared'
import { MyRequests, waitingFor } from './AskItems'
import { DishForm, newDish } from './DishForm'
import { ModePick } from './StayDesk'

/** What the waiter should do next, in the same words and colours everywhere. */
const STAGE: Record<OrderStage, { label: string; icon: LucideIcon; card: string; ink: string }> = {
  empty: { label: 'No dishes yet', icon: ClipboardPen, card: 'border-blue/25 bg-blue-soft/70', ink: 'text-mute' },
  new: { label: 'Not sent to kitchen', icon: ClipboardPen, card: 'border-blue/25 bg-blue-soft/70', ink: 'text-blue' },
  cooking: { label: 'Being cooked', icon: CookingPot, card: 'border-blue/25 bg-blue-soft/70', ink: 'text-blue' },
  ready: { label: 'Food ready', icon: ConciergeBell, card: 'border-green/35 bg-green-soft/70', ink: 'text-green' },
  bill: { label: 'Take bill', icon: ReceiptText, card: 'border-amber bg-amber-soft ring-1 ring-amber', ink: 'text-amber' },
}
const StageLine = ({ o }: { o: Order }) => { const x = STAGE[orderStage(o)]; return <div className={clsx('mt-1 flex items-center gap-1.5 font-semibold', x.ink)}><x.icon size={16} className="shrink-0" aria-hidden />{x.label}</div> }
type Show = 'all' | 'free' | 'cooking' | 'ready' | 'bill' | 'booked'
export default function Pos() {
  useLang()
  const s = useStore()
  const [qs, setQs] = useQuery()
  const [oid, setOid] = useState<string | null>(null), [out, setOut] = useState('all')
  const [dlg, setDlg] = useState<'room' | 'book' | { dish: MenuItem } | null>(null)
  const [inv, setInv] = useState<Invoice | null>(null)
  const openFor = (o: Parameters<typeof s.openOrder>[0]) => { const id = attempt(() => s.openOrder({ outletId: out === 'all' ? undefined : out, ...o })); if (id) setOid(id) }
  useEffect(() => {
    const sid = qs.get('stay'); if (!sid) return
    setQs({})
    const ex = s.orders.find((o) => o.status === 'open' && o.stayId === sid)
    if (ex) setOid(ex.id); else openFor({ type: 'room', stayId: sid, customer: '' })
  }, [qs]) // eslint-disable-line react-hooks/exhaustive-deps
  const order = s.orders.find((o) => o.id === oid && o.status === 'open')
  const open = s.orders.filter((o) => o.status === 'open')
  const house = s.stays.filter((x) => x.status === 'checkedin')
  const roomOf = (id?: string) => s.rooms.find((r) => r.id === s.stays.find((x) => x.id === id)?.roomId)?.number
  const booked = s.tableBookings.filter((b) => b.date === s.businessDate && b.status === 'booked')
  const tab = (qs.get('tab') ?? 'tables') as 'tables' | 'menu' | 'items', team = sectionsOf(s, 'restaurant'), asked = waitingFor(s, team), edits = canEditMenu()
  const inOutlet = (id?: string) => out === 'all' || (id ?? s.outlets[0]?.id) === out
  const tables = s.tables.filter((t) => inOutlet(t.outletId)).map((t) => ({ t, o: open.find((x) => x.tableId === t.id), b: booked.filter((x) => x.tableId === t.id).sort((x, y) => x.time.localeCompare(y.time))[0] }))
  const away = open.filter((o) => o.type !== 'table' && inOutlet(o.outletId))
  const is: Record<Show, (o?: Order, b?: unknown) => boolean> = { all: () => true, free: (o) => !o, cooking: (o) => !!o && ['empty', 'new', 'cooking'].includes(orderStage(o)), ready: (o) => !!o && orderStage(o) === 'ready', bill: (o) => !!o && orderStage(o) === 'bill', booked: (o, b) => !o && !!b }
  const show = (Object.hasOwn(is, qs.get('show') ?? '') ? qs.get('show') : 'all') as Show
  const tile = (key: Show, label: string, icon: LucideIcon, tint: string, ring: string) => ({ key, label, icon, tint, ring, count: tables.filter((x) => is[key](x.o, x.b)).length + (['ready', 'bill', 'cooking'].includes(key) ? away.filter((o) => is[key](o)).length : 0) })
  const seen = tables.filter((x) => is[show](x.o, x.b)), out2 = show === 'free' || show === 'booked' ? [] : away.filter((o) => is[show](o))
  return (
    <>
      {order ? <Ticket o={order} back={() => { if (!order.items.length) attempt(() => s.closeOrder(order.id, 'cancelled', 'Empty')); setOid(null) }} onBill={setInv} /> : (
        <Page title="Restaurant" sub={`${open.length} open orders`} actions={<><span className="max-md:hidden"><PrinterButtons /></span>{edits && <Button icon={Plus} onClick={() => setDlg({ dish: newDish(s.menu[0]?.cat) })}>Add menu item</Button>}<Button icon={CalendarPlus} onClick={() => setDlg('book')}>Reserve table</Button><Button icon={BedDouble} onClick={() => setDlg('room')}>Room service</Button><Button kind="primary" icon={ShoppingBag} onClick={() => openFor({ type: 'takeaway', customer: '' })}>Takeaway</Button></>}>
          <div className="mb-5 flex flex-wrap gap-3"><Tabs value={tab} onChange={(t) => setQs(t === 'tables' ? {} : { tab: t })} items={[['tables', 'Tables and orders'], ['menu', 'Menu'], ['items', asked ? `Items we need ${asked}` : 'Items we need']]} />{tab === 'tables' && s.outlets.length > 1 && <Tabs value={out} onChange={setOut} items={[['all', 'All outlets'], ...s.outlets.map((o): [string, string] => [o.id, o.name])]} />}</div>
          {tab === 'items' && <MyRequests sections={team} />}
          {tab === 'menu' && <MenuList onEdit={edits ? (dish) => setDlg({ dish }) : undefined} />}
          {tab === 'tables' && <>
          <div className="mb-6"><FilterTiles label="Show tables" value={show} onChange={(k) => setQs(k === 'all' || k === show ? {} : { show: k })} items={[
            tile('all', 'All tables', Layers, 'bg-sunk text-ink', 'border-ink/60'), tile('free', 'Free', Armchair, 'bg-teal-soft text-teal', 'border-teal'), tile('cooking', 'Being served', CookingPot, 'bg-blue-soft text-blue', 'border-blue'),
            tile('ready', 'Food ready', ConciergeBell, 'bg-green-soft text-green', 'border-green'), tile('bill', 'Take bill', ReceiptText, 'bg-amber-soft text-amber', 'border-amber'), tile('booked', 'Reserved', CalendarClock, 'bg-violet-soft text-violet', 'border-violet')]} /></div>
          {out2.length > 0 && <section className="mb-6"><h2 className="mb-2 text-[16px] font-semibold text-mute">Room service and takeaway</h2><div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">{out2.map((o) => <button key={o.id} onClick={() => setOid(o.id)} className={clsx('rounded-xl border p-3 text-left hover:shadow-md', STAGE[orderStage(o)].card)}><div className="flex justify-between"><span className="font-display text-lg font-semibold">{whereOf(s, o)}</span>{o.fromGuest && o.items.some((i) => i.kot === null) && <Badge tone="warn">New from guest</Badge>}</div><div className="num mt-1">{inr(orderBill(o, s.settings).total)}</div><div className="text-[14px] text-mute">{ago(o.openedAt)}</div>{o.type === 'room' && orderStage(o) === 'bill' ? <div className={clsx('mt-1 flex items-center gap-1.5 font-semibold', STAGE.bill.ink)}><ReceiptText size={16} className="shrink-0" aria-hidden />Add to room bill</div> : <StageLine o={o} />}</button>)}</div></section>}
          {!seen.length && !out2.length && <Empty icon={CircleCheck} title="Nothing here right now"><Button className="mt-3" onClick={() => setQs({})}>Show all tables</Button></Empty>}
          {[...new Set(seen.map((x) => x.t.area))].map((area) => <section key={area} className="mb-6"><h2 className="mb-2 text-[16px] font-semibold text-mute">{area}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">{seen.filter((x) => x.t.area === area).map(({ t, o, b }) => (
              <button key={t.id} onClick={() => (o ? setOid(o.id) : openFor({ type: 'table', tableId: t.id, customer: b && soon(b.time, s.settings.tableMinutes) ? b.name : '' }))} className={clsx('flex min-h-28 flex-col rounded-xl border p-3 text-left hover:shadow-md [&>div]:w-full', o ? STAGE[orderStage(o)].card : b ? 'border-violet/30 bg-violet-soft/70' : 'border-line bg-surface')}>
                <div className="flex items-baseline justify-between"><span className="font-display text-xl font-semibold">{t.name}</span><span className="text-[13.5px] text-mute">{t.seats} seats</span></div>
                {o ? <><div className="mt-2 flex items-baseline justify-between gap-2"><span className="num text-lg font-semibold">{inr(orderBill(o, s.settings).total)}</span><span className="text-[13.5px] text-mute">{ago(o.openedAt)}</span></div><StageLine o={o} /></> : <div className="mt-3 text-mute">{b ? <span className="font-medium text-violet">{`${fmtClock(b.time)}, ${b.name}`}</span> : 'Free'}</div>}
              </button>))}</div></section>)}</>}
        </Page>)}
      {dlg && typeof dlg === 'object' && <DishForm dish={dlg.dish} onClose={() => setDlg(null)} />}
      {dlg === 'room' && <Modal title="Room service for" onClose={() => setDlg(null)}>{house.length ? <div className="grid grid-cols-2 gap-2">{house.map((x) => <button key={x.id} onClick={() => { setDlg(null); openFor({ type: 'room', stayId: x.id, customer: '' }) }} className="rounded-lg border border-line px-3 py-2 text-left hover:bg-sunk"><b className="font-display">{roomOf(x.id)}</b> <span className="text-mute">{s.guests.find((g) => g.id === x.guestId)?.name}</span></button>)}</div> : <Empty title="No guests are staying now" />}</Modal>}
      {dlg === 'book' && <TableBook onClose={() => setDlg(null)} />}
      {inv && <BillDialog inv={inv} onClose={() => setInv(null)} />}
    </>
  )
}

/** Kitchen and front desk staff read the menu. The restaurant and the manager change it. */
const canEditMenu = () => ['owner', 'manager', 'restaurant'].includes(me()?.role ?? '')
function MenuList({ onEdit }: { onEdit?: (m: MenuItem) => void }) {
  const s = useStore(), [q, setQ] = useState(''), t = q.trim().toLowerCase()
  const list = s.menu.filter((m) => !t || `${m.name} ${m.cat}`.toLowerCase().includes(t)), cats = [...new Set(list.map((m) => m.cat))].sort()
  return <>
    <div className="mb-4 flex flex-wrap items-center gap-3"><SearchInput className="w-full sm:w-72" label="Find a dish" value={q} onChange={setQ} />{onEdit && <Button kind="primary" icon={Plus} className="ml-auto" onClick={() => onEdit(newDish(cats[0] ?? s.menu[0]?.cat, q.trim()))}>Add menu item</Button>}</div>
    {!list.length && <Empty icon={UtensilsCrossed} title="No dish matches" />}
    <div className="grid items-start gap-4 lg:grid-cols-2">{cats.map((c) => <Card key={c} title={c} pad={false}><ul>{list.filter((m) => m.cat === c).map((m) => <li key={m.id} className="flex items-center gap-2.5 border-t border-line/70 px-4 py-2.5"><Diet veg={m.veg} /><span className={clsx('min-w-0 flex-1 font-medium', !m.active && 'text-mute')}>{m.name} {!m.active ? <Badge>Hidden</Badge> : m.soldOut && <Badge tone="warn">Finished</Badge>}</span><span className="num">{inr(m.price)}</span>{onEdit && <Button small onClick={() => onEdit(m)}>Edit</Button>}</li>)}</ul></Card>)}</div>
  </>
}

function Ticket({ o, back, onBill }: { o: Order; back: () => void; onBill: (i: Invoice) => void }) {
  const s = useStore()
  const cats = [...new Set(s.menu.filter((m) => m.active).map((m) => m.cat))]
  const [cat, setCat] = useState('All'), [q, setQ] = useState(''), [veg, setVeg] = useState(false)
  const [dlg, setDlg] = useState<null | 'pay' | 'room' | 'cancel' | 'nc' | 'disc' | 'dish' | { note: string } | { voidId: string }>(null)
  const [mode, setMode] = useState<PayMode>('upi'), [pct, setPct] = useState(o.discountPct), [note, setNote] = useState('')
  const fresh = o.items.filter((i) => i.kot === null), sent = o.items.filter((i) => i.kot !== null)
  const bill = orderBill(o, s.settings)
  const close = () => setDlg(null)
  const hue = (c: string) => HUES[cats.indexOf(c) % HUES.length]
  const menu = s.menu.filter((m) => m.active && (cat === 'All' || m.cat === cat) && (!veg || m.veg) && (!q || m.name.toLowerCase().includes(q.toLowerCase())))
  const send = () => {
    const r = attempt(() => s.sendKot(o.id)); if (!r) return
    toast(`KOT ${r.kot} sent to the kitchen screen`)
    if (s.settings.printer.autoKot && printerReady()) for (const station of new Set(r.items.map((i) => i.station))) void printDoc(kotReceipt(o, r.items.filter((i) => i.station === station), `${whereOf(s, o)}`, r.kot, me()?.name ?? ''))
  }
  const reprint = () => { const last = Math.max(...sent.map((i) => i.kot!)); void printDoc(kotReceipt(o, sent.filter((i) => i.kot === last && i.status !== 'void'), whereOf(s, o), last, me()?.name ?? '')) }
  const settle = () => { const inv = attempt(() => s.settleOrder(o.id, mode, ''), 'Bill settled'); if (inv) { if (s.settings.printer.autoBill && printerReady()) void printDoc(invoiceReceipt(inv, s.settings)); else onBill(inv); back() } }
  const house = s.stays.filter((x) => x.status === 'checkedin')
  const stage = orderStage(o), going = sent.filter((i) => i.status !== 'void' && i.status !== 'served')
  const serve = (ids: string[]) => attempt(() => s.itemStatus(o.id, ids, 'served'))
  const draft = (): Invoice => ({ ...bill, no: o.no, date: s.businessDate, ts: Date.now(), kind: 'order', refId: o.id, name: o.customer, phone: '', provisional: true, paid: 0, meta: [['Order', whereOf(s, o)]] })
  return (
    <div className="flex min-h-full flex-col lg:h-full lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col p-4 md:p-5 lg:min-h-0">
        <div className="mb-3 flex flex-wrap items-center gap-2"><Button icon={ArrowLeft} onClick={back}>Tables</Button><h1 className="font-display text-xl font-semibold">{whereOf(s, o)}</h1><span className="text-mute">Order {o.no}</span><SearchInput className="ml-auto w-full sm:w-56" label="Find a dish" value={q} onChange={setQ} /><Button aria-pressed={veg} kind={veg ? 'primary' : 'plain'} onClick={() => setVeg(!veg)}>Veg only</Button></div>
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1">{['All', ...cats].map((c) => <button key={c} aria-pressed={c === cat} onClick={() => setCat(c)} className={clsx('h-9 shrink-0 rounded-full border px-3.5 font-medium', c === cat ? 'border-brand bg-brand text-on-brand' : c === 'All' ? 'border-line bg-surface' : `border-transparent ${soft[hue(c)]}`)}>{c}</button>)}</div>
        <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2.5 overflow-y-auto pb-2 sm:grid-cols-3 xl:grid-cols-4">{menu.map((m) => { const n = fresh.find((i) => i.menuId === m.id)?.qty; return (
          <button key={m.id} disabled={m.soldOut} onClick={() => attempt(() => s.addItem(o.id, m.id))} className={clsx('disabled:bg-sunk disabled:text-mute relative flex min-h-22 flex-col justify-between overflow-hidden rounded-xl border bg-surface p-3 pt-4 text-left active:scale-[.98]', n ? 'border-brand' : 'border-line hover:bg-sunk/60')}>
            <span aria-hidden className={clsx('absolute inset-x-0 top-0 h-1.5 bg-current', soft[hue(m.cat)].split(' ')[1])} />
            <span className="flex gap-2 font-medium"><Diet veg={m.veg} />{m.name}</span><span className="num text-mute">{inr((o.outletId && m.prices?.[o.outletId]) || m.price)}{m.soldOut && <span className="ml-2 font-medium">Finished</span>}</span>{n && <span className="num absolute right-2 bottom-2 rounded-md bg-brand px-2 text-on-brand">{n}</span>}</button>) })}
          {!menu.length && <div className="col-span-full py-10 text-center text-mute">No dish matches.{canEditMenu() && <div className="mt-3"><Button icon={Plus} onClick={() => setDlg('dish')}>Add menu item</Button></div>}</div>}</div>
      </div>
      <aside className="flex w-full flex-col border-t border-line bg-surface lg:w-96 lg:border-t-0 lg:border-l">
        <div className="flex items-end gap-3 border-b border-line p-4">{s.settings.lists.stewards.length > 0 && <Field label="Steward" className="flex-1"><Select value={o.steward ?? ''} onChange={(v) => s.setOrder(o.id, { steward: v || undefined, pax: o.pax })} options={[['', 'Not set'], ...s.settings.lists.stewards]} /></Field>}{o.type !== 'takeaway' && <Field label="People" className="w-24"><Num value={o.pax ?? 0} onChange={(pax) => s.setOrder(o.id, { steward: o.steward, pax: Math.floor(pax) })} /></Field>}</div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {!o.items.length && <Empty icon={UtensilsCrossed} title="Tap dishes to add them" />}
          {fresh.length > 0 && <><h2 className="mb-1 font-semibold">New</h2><ul className="mb-4">{fresh.map((i) => <li key={i.id} className="flex items-center gap-2 border-b border-line/70 py-2"><div className="min-w-0 flex-1"><div className="font-medium">{i.name}</div>{i.note && <div className="text-[14px] text-warn">{i.note}</div>}</div><Button small kind="ghost" icon={MessageSquareText} aria-label={`Note for ${i.name}`} onClick={() => { setNote(i.note); setDlg({ note: i.id }) }} /><Button small icon={Minus} aria-label="One less" onClick={() => s.addItem(o.id, i.menuId, -1)} /><span className="num w-5 text-center font-semibold">{i.qty}</span><Button small icon={Plus} aria-label="One more" onClick={() => s.addItem(o.id, i.menuId)} /></li>)}</ul></>}
          {sent.length > 0 && <><div className="mb-1 flex items-center justify-between"><h2 className="font-semibold">Sent to kitchen</h2><span className="flex">{going.length > 1 && <Button small kind="ghost" onClick={() => serve(going.map((i) => i.id))}>All served</Button>}<Button small kind="ghost" icon={Printer} onClick={reprint}>Print KOT</Button></span></div><ul>{sent.map((i) => <li key={i.id} className={clsx('flex items-center gap-2 border-b border-line/70 py-2', i.status === 'void' && 'text-mute line-through')}><span className="num w-6 font-semibold">{i.qty}×</span><div className="min-w-0 flex-1">{i.name}{i.status !== 'void' && i.status !== 'served' && <> <Badge tone={i.status === 'ready' ? 'ok' : i.status === 'cooking' ? 'info' : 'mute'}>{i.status === 'new' ? 'Waiting' : i.status === 'cooking' ? 'Cooking' : 'Ready'}</Badge></>}{i.status === 'served' && <span className="block text-[13.5px] text-ok">Served</span>}</div>{i.status !== 'void' && i.status !== 'served' && <Button small kind={i.status === 'ready' ? 'primary' : 'plain'} aria-label={`${i.name} is served`} onClick={() => serve([i.id])}>Served</Button>}<span className="num">{inr(i.qty * i.price)}</span>{i.status !== 'void' && <Button small kind="ghost" icon={Trash2} aria-label={`Cancel ${i.name}`} onClick={() => setDlg({ voidId: i.id })} />}</li>)}</ul></>}
        </div>
        <div className="border-t border-line p-4">
          {stage === 'bill' && <div role="status" className="mb-3 flex items-center gap-2.5 rounded-xl bg-amber-soft px-3.5 py-2.5 font-semibold text-amber"><ReceiptText size={19} className="shrink-0" aria-hidden />{o.stayId ? 'Everything is served. Add it to the room bill.' : 'Everything is served. Take the bill to the guest.'}</div>}
          <dl className="num space-y-0.5 [&>div]:flex [&>div]:justify-between"><div className="text-mute"><dt>Food{o.discountPct > 0 && ` (${o.discountPct}% off)`}</dt><dd>{inr(bill.taxable)}</dd></div><div className="text-mute"><dt>GST {s.settings.tax.food}%</dt><dd>{inr(r2(bill.cgst + bill.sgst))}</dd></div><div className="font-display text-xl font-semibold"><dt>Total</dt><dd>{inr(bill.total)}</dd></div></dl>
          {fresh.length > 0 ? <Button kind="primary" icon={CookingPot} className="mt-3 h-12 w-full" onClick={send}>Send to kitchen</Button> : <div className="mt-3 grid grid-cols-2 gap-2"><Button kind="primary" className="h-12" disabled={!orderItems(o).length} onClick={() => setDlg('pay')}>Take payment</Button><Button className="h-12" icon={BedDouble} disabled={!orderItems(o).length} onClick={() => (o.stayId ? attempt(() => { s.postOrder(o.id, o.stayId!); back() }, 'Added to the room bill') : setDlg('room'))}>Add to room</Button></div>}
          {sent.length > 0 && <div className="mt-2 flex flex-wrap justify-between"><Button small kind="ghost" icon={ReceiptText} disabled={fresh.length > 0} onClick={() => onBill(draft())}>Show bill</Button><Button small kind="ghost" onClick={() => setDlg('disc')}>Discount</Button><Button small kind="ghost" onClick={() => setDlg('nc')}>No charge</Button><Button small kind="ghost" onClick={() => setDlg('cancel')}>Cancel order</Button></div>}
        </div>
      </aside>
      {dlg === 'dish' && <DishForm dish={newDish(cat === 'All' ? cats[0] : cat, q.trim())} onClose={close} onSaved={() => setQ('')} />}
      {dlg === 'pay' && <Modal title={`Payment ${inr(bill.total)}`} onClose={close} footer={<Button kind="primary" onClick={settle}>Settle {inr(bill.total)}</Button>}><ModePick ota={false} value={mode} onChange={setMode} /></Modal>}
      {dlg === 'room' && <Modal title="Add to which room?" onClose={close}><div className="grid grid-cols-2 gap-2">{house.map((x) => <button key={x.id} className="rounded-lg border border-line px-3 py-2 text-left hover:bg-sunk" onClick={() => attempt(() => { s.postOrder(o.id, x.id); back() }, 'Added to the room bill')}><b className="font-display">{s.rooms.find((r) => r.id === x.roomId)?.number}</b> <span className="text-mute">{s.guests.find((g) => g.id === x.guestId)?.name}</span></button>)}</div></Modal>}
      {dlg === 'disc' && <Modal title="Discount" onClose={close} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.discountOrder(o.id, pct); return true })) close() }}>Apply</Button>}><Field label="Percent off"><Num max={100} value={pct} onChange={setPct} /></Field></Modal>}
      {(dlg === 'cancel' || dlg === 'nc') && <ReasonDialog title={dlg === 'nc' ? 'Make this order free?' : 'Cancel this order?'} note="The owner sees this in the activity log." action={dlg === 'nc' ? 'Make it free' : 'Cancel order'} presets={dlg === 'nc' ? s.settings.lists.freeReasons : ['Guest left', 'Wrong order']} onClose={close} onDone={(r) => { attempt(() => s.closeOrder(o.id, dlg === 'nc' ? 'nc' : 'cancelled', r), 'Order closed'); back() }} />}
      {dlg && typeof dlg === 'object' && 'voidId' in dlg && <ReasonDialog title="Cancel this dish?" note="It was already sent to the kitchen." action="Cancel dish" presets={['Guest changed mind', 'Wrong dish', 'Not available']} onClose={close} onDone={(r) => attempt(() => s.voidItem(o.id, dlg.voidId, r), 'Dish cancelled')} />}
      {dlg && typeof dlg === 'object' && 'note' in dlg && <Modal title="Note for the kitchen" onClose={close} footer={<Button kind="primary" onClick={() => { s.noteItem(o.id, dlg.note, note); close() }}>Save note</Button>}><div className="mb-3 flex flex-wrap gap-2">{['Less spicy', 'Extra spicy', 'No onion or garlic', 'Jain', 'Less oil', 'No ice'].map((n) => <Button small key={n} onClick={() => setNote(n)}>{n}</Button>)}</div><Input aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} /></Modal>}
    </div>
  )
}
/** Indian veg / non-veg food mark. */
export const Diet = ({ veg }: { veg: boolean }) => <span role="img" aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'} className={clsx('mt-1 flex size-3.5 shrink-0 items-center justify-center border-[1.5px]', veg ? 'border-green-700' : 'border-red-700')}><span className={clsx('size-1.5', veg ? 'rounded-full bg-green-700' : 'bg-red-700 [clip-path:polygon(50%_0,100%_100%,0_100%)]')} /></span>

const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3)
/** The booking is for about now, so whoever sits down is that guest. */
const soon = (time: string, within: number) => { const d = new Date(); return Math.abs(mins(time) - d.getHours() * 60 - d.getMinutes()) < within }
const nextHalf = () => { const d = new Date(), m = Math.min(23 * 60 + 30, Math.ceil((d.getHours() * 60 + d.getMinutes() + 1) / 30) * 30); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }

function TableBook({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const [f, set] = useState({ name: '', phone: '', date: s.businessDate, time: nextHalf(), pax: 2, tableId: '' })
  const list = s.tableBookings.filter((b) => b.date >= s.businessDate && b.status === 'booked').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const near = list.filter((b) => b.date === f.date && Math.abs(mins(b.time) - mins(f.time)) < s.settings.tableMinutes), taken = near.find((b) => b.tableId === f.tableId)
  const tname = (id?: string) => s.tables.find((t) => t.id === id)?.name
  const save = () => { const b = attempt(() => s.saveTableBooking({ ...f, id: uid(), tableId: f.tableId || undefined, status: 'booked' })); if (b) { toast(`Table ${tname(b.tableId)} is reserved for ${b.name}`); onClose() } }
  return (
    <Modal title="Reserve a table" onClose={onClose} footer={<Button kind="primary" disabled={!!taken} onClick={save}>Reserve</Button>}>
      <div className="grid grid-cols-2 gap-3"><Field label="Name"><Input value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field><Field label="Phone"><Input value={f.phone} onChange={(e) => set({ ...f, phone: e.target.value })} /></Field><Field label="Date"><DateInput min={s.businessDate} value={f.date} onChange={(v) => set({ ...f, date: v })} /></Field><Field label="Time"><TimeInput value={f.time} onChange={(v) => set({ ...f, time: v })} /></Field><Field label="People"><Num value={f.pax} onChange={(pax) => set({ ...f, pax })} /></Field><Field label="Table"><Select value={f.tableId} onChange={(v) => set({ ...f, tableId: v })} options={[['', 'Any free table'], ...s.tables.map((t): Option => [t.id, t.name, near.some((b) => b.tableId === t.id) ? 'Booked' : `${t.seats} seats`])]} /></Field></div>
      {taken && <div className="mt-4"><Note tone="bad">{`${tname(taken.tableId)} is already booked at ${fmtClock(taken.time)} for ${taken.name}. Choose another table or time.`}</Note></div>}
      {list.length > 0 && <Card title="Coming up" className="mt-5" pad={false}><ul>{list.map((b) => <li key={b.id} className="flex items-center justify-between border-t border-line/70 px-4 py-2"><span><span className="font-medium">{b.name}</span><span className="block text-[14px] text-mute">{`${b.date === s.businessDate ? 'Today' : fmtDate(b.date)}, ${fmtClock(b.time)}, ${b.pax} people`}{b.tableId ? `, ${tname(b.tableId)}` : ', no table yet'}</span></span><Button small kind="ghost" onClick={() => s.saveTableBooking({ ...b, status: 'cancelled' })}>Cancel</Button></li>)}</ul></Card>}
    </Modal>
  )
}
