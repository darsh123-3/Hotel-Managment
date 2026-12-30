'use client'
import { ArrowLeftRight, ChefHat, ClipboardList, IndianRupee, Package, PackageMinus, PackagePlus, Plus, Trash2, TriangleAlert, Truck, Undo2, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { BuyLine, PayMode, Purchase, PurchaseOrder, Requisition, StockItem, StockMove, Supplier } from '../types'
import { inSections, inStore, MAIN, owedOn, runsStore, sectionsOf, supplierDue } from '../lib/stock'
import { addDays, fmtDate, fmtTs, inr, r2, sum, uid } from '../lib/util'
import { useQuery } from '../hooks/nav'
import { t as tr, useLang } from '../i18n'
import { me, useStore } from '../store'
import { attempt, Badge, Button, Card, Check, Chips, Empty, Field, type Hue, Input, Modal, Note, Num, Page, SearchInput, Select, Showing, Suggest, soft, Stat, Tabs } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { AskItems, Lines, NewItemNote, RequestBadge } from './AskItems'
import { ModePick } from './StayDesk'

const why: Record<StockMove['reason'], string> = { purchase: 'Purchase', sale: 'Used in food', issue: 'Given out', wastage: 'Wasted', count: 'Count correction', opening: 'Opening stock', made: 'Made here', used: 'Used to make', return: 'Sent back' }
type Tab = 'items' | 'orders' | 'purchases' | 'requests' | 'suppliers' | 'moves'
type Dlg = null | 'more' | 'buy' | 'ask' | 'move' | 'make' | 'open' | { item: StockItem } | { adjust: StockItem } | { pay: Purchase } | { back: Purchase } | { get: PurchaseOrder } | { give: Requisition } | { short: { itemId: string; qty: number }[] } | { supplier: Supplier }
export default function Stock() {
  useLang()
  const s = useStore()
  const [qs, setQs] = useQuery(), tab = (qs.get('tab') ?? 'items') as Tab, setTab = (t: Tab) => setQs({ tab: t })
  const [dlg, setDlg] = useState<Dlg>(null)
  const [q, setQ] = useState(''), [room, setRoom] = useState('all'), [team, setTeam] = useState('all')
  // Teams see their own items. Whoever runs the store sees everything.
  const role = me()?.role, buyer = runsStore(role), teams = sectionsOf(s, role), stock = buyer ? s.stock : s.stock.filter((i) => inSections(i, teams)), ids = new Set(stock.map((i) => i.id))
  const show = qs.get('show') ?? '', only = (t: Tab, k: string) => setQs(tab === t && show === k ? { tab: t } : { tab: t, show: k })
  const low = stock.filter((i) => i.qty <= i.min), owed = r2(sum(s.purchases, (p) => Math.max(0, owedOn(p))))
  const moves = s.moves.filter((m) => ids.has(m.itemId) || (buyer && !s.stock.some((i) => i.id === m.itemId))), waste = moves.filter((m) => m.reason === 'wastage'), wasted = sum(waste, (m) => -m.qty * m.cost)
  const lowDate = addDays(s.businessDate, 3), old = (i: StockItem) => !!i.batches?.some((b) => b.expiry <= lowDate), worth = (i: StockItem) => Math.max(0, i.qty) * i.cost
  const asks = s.requisitions.filter((r) => buyer || teams.includes(r.section))
  const obj = dlg && typeof dlg === 'object' ? dlg : null, close = () => setDlg(null)
  const name = (id: string) => s.stock.find((x) => x.id === id)?.name ?? '', sup = (id: string) => s.suppliers.find((x) => x.id === id)?.name ?? ''
  const waiting = s.purchaseOrders.filter((o) => o.status === 'open').length, asked = asks.filter((r) => r.status === 'open').length
  const t = q.trim().toLowerCase()
  const items = stock.filter((i) => (!t || `${i.name} ${i.code ?? ''} ${i.sections.join(' ')}`.toLowerCase().includes(t)) && (room === 'all' || inStore(i, room) > 0) && (team === 'all' || i.sections.includes(team)) && (show === 'low' ? i.qty <= i.min : show === 'value' ? worth(i) > 0 : show === 'expiring' ? old(i) : true))
    .sort((a, b) => (show === 'value' ? worth(b) - worth(a) : Number(b.qty <= b.min) - Number(a.qty <= a.min)) || a.name.localeCompare(b.name))
  const bills = s.purchases.filter((p) => show !== 'owed' || owedOn(p) > 0), moved = (show === 'wasted' ? waste : moves)
  const showing = tab === 'items' ? { low: 'Showing items that are running low', value: 'Showing items in stock, most valuable first', expiring: 'Showing items about to expire' }[show] : tab === 'purchases' && show === 'owed' ? 'Showing bills you still owe on' : tab === 'moves' && show === 'wasted' ? 'Showing only what was wasted' : undefined
  const more: [Dlg, LucideIcon, Hue, string, string][] = [
    ['move', ArrowLeftRight, 'blue', 'Move between stores', 'From the main store to the kitchen, bar or housekeeping'],
    ['make', ChefHat, 'amber', 'Make an item', 'Turn raw stock into something you keep, such as masala or curd'],
    ['open', PackagePlus, 'green', 'Opening stock', 'Enter what you already have when you start'],
    [{ item: blank() }, Plus, 'violet', 'New item', 'Add something you buy or keep'],
  ]
  return (
    <Page title="Stock" actions={<><Button icon={Plus} onClick={() => setDlg('more')}>More</Button><Button icon={ClipboardList} onClick={() => setDlg('ask')}>Ask for items</Button>{buyer && <Button kind="primary" icon={Truck} onClick={() => setDlg('buy')}>Buy stock</Button>}</>}>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat icon={Package} hue="teal" label="Stock value" value={inr(Math.round(sum(stock, worth)))} on={tab === 'items' && show === 'value'} onClick={() => only('items', 'value')} /><Stat icon={TriangleAlert} hue="amber" label="Running low" value={low.length} on={tab === 'items' && show === 'low'} onClick={() => only('items', 'low')} />{buyer ? <Stat icon={IndianRupee} hue="violet" label="Owed to suppliers" value={inr(owed)} on={tab === 'purchases' && show === 'owed'} onClick={() => only('purchases', 'owed')} /> : <Stat icon={ClipboardList} hue="violet" label="Requests waiting" value={asked} on={tab === 'requests'} onClick={() => setTab('requests')} />}<Stat icon={PackageMinus} hue="pink" label="Wasted so far" value={inr(Math.round(wasted))} on={tab === 'moves' && show === 'wasted'} onClick={() => only('moves', 'wasted')} /></div>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} items={([['items', 'Items'], ['orders', waiting ? `On order ${waiting}` : 'On order'], ['purchases', 'Bought'], ['requests', asked ? `Requests ${asked}` : 'Requests'], ['suppliers', 'Suppliers'], ['moves', 'Movement']] as [Tab, string][]).filter(([k]) => buyer || ['items', 'requests', 'moves'].includes(k))} /></div>
      {showing && <Showing onClear={() => setTab(tab)}>{showing}</Showing>}
      {tab === 'items' && <div className="mb-4 flex flex-wrap gap-3"><SearchInput className="w-full sm:w-64" label="Find an item" value={q} onChange={setQ} />{s.stores.length > 1 && <Select aria-label="Store" className="!w-auto" value={room} onChange={(v) => setRoom(v)} options={[['all', 'All stores'], ...s.stores.map((x): [string, string] => [x.id, x.name])]} />}{teams.length > 1 && <Select aria-label="Used by" className="!w-auto" value={team} onChange={(v) => setTeam(v)} options={[['all', 'All teams'], ...teams]} />}{buyer && <Button icon={Plus} className="ml-auto" onClick={() => setDlg({ item: blank() })}>Add new item</Button>}</div>}
      <Card pad={false}>
        {tab === 'items' && (items.length ? <table className="tbl stack"><thead><tr><th>Item</th><th className="r">In stock</th><th className="r">Reorder at</th><th className="r">Cost</th><th className="r">Value</th><th /></tr></thead><tbody>{items.map((i) => { const n = room === 'all' ? i.qty : inStore(i, room), soon = i.batches?.map((b) => b.expiry).sort()[0]; return <tr key={i.id}><td>{buyer ? <button className="font-medium hover:underline" onClick={() => setDlg({ item: i })}>{i.name}</button> : <span className="font-medium">{i.name}</span>}<div className="text-[14px] text-mute">{i.sections.join(', ')}{soon && soon <= lowDate && <span className="block text-bad">{`Use before ${fmtDate(soon)}`}</span>}</div></td><td className="r" data-label="In stock">{i.qty <= i.min && <Badge tone="warn">Low</Badge>} {n} {i.unit}</td><td className="r" data-label="Reorder at">{i.min}</td><td className="r" data-label="Cost">{inr(i.cost)}</td><td className="r" data-label="Value">{inr(Math.round(Math.max(0, n) * i.cost))}</td><td className="r"><Button small onClick={() => setDlg({ adjust: i })}>Use or adjust</Button></td></tr> })}</tbody></table> : <Empty icon={Package} title="No items here" />)}
        {buyer && tab === 'orders' && (s.purchaseOrders.length ? <table className="tbl stack"><thead><tr><th>Supplier</th><th>Items</th><th>Needed by</th><th className="r">Value</th><th>Status</th><th /></tr></thead><tbody>{[...s.purchaseOrders].reverse().map((o) => <tr key={o.id}><td className="font-medium">{sup(o.supplierId)}<div className="text-[14px] font-normal text-mute">{o.no}, {fmtDate(o.date)}</div></td><td>{o.items.map((i) => `${name(i.itemId)} × ${i.qty}`).join(', ')}{o.note && <div className="text-[14px] text-mute">{o.note}</div>}</td><td data-label="Needed by">{fmtDate(o.due)}</td><td className="r" data-label="Value">{inr(orderValue(o.items))}</td><td>{o.status === 'open' ? (o.items.some((i) => i.got) ? <Badge tone="info">Part received</Badge> : o.due < s.businessDate ? <Badge tone="bad">Late</Badge> : <Badge tone="warn">Waiting</Badge>) : o.status === 'received' ? <Badge tone="ok">Received</Badge> : <Badge>Cancelled</Badge>}</td><td className="r">{o.status === 'open' && buyer && <Button small kind="primary" onClick={() => setDlg({ get: o })}>Goods came</Button>}</td></tr>)}</tbody></table> : <Empty icon={Truck} title="No orders yet">Tap Buy stock and choose Order for later. Tick off here what arrives.</Empty>)}
        {buyer && tab === 'purchases' && (bills.length ? <table className="tbl stack"><thead><tr><th>Supplier</th><th>Items</th><th className="r">Total</th><th className="r">Balance</th><th /></tr></thead><tbody>{[...bills].sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no, 'en', { numeric: true })).map((p) => { const due = owedOn(p); return <tr key={p.id}><td className="font-medium">{sup(p.supplierId)}<div className="text-[14px] font-normal text-mute">{p.no}, {fmtDate(p.date)}{p.billNo && `, bill ${p.billNo}`}</div></td><td>{p.items.map((i) => `${name(i.itemId)} × ${i.qty}`).join(', ')}{!!p.returned && <div className="text-[14px] text-mute">{`${inr(p.returned)} sent back`}</div>}</td><td className="r" data-label="Total">{inr(p.total)}</td><td className="r" data-label="Balance">{due > 0 ? <span className="text-bad">{inr(due)}</span> : due < 0 ? <Badge tone="info">{`They owe ${inr(-due)}`}</Badge> : <Badge tone="ok">Paid</Badge>}</td><td className="r"><span className="inline-flex gap-2">{buyer && <Button small kind="ghost" icon={Undo2} onClick={() => setDlg({ back: p })}>Send back</Button>}{due > 0 && buyer && <Button small onClick={() => setDlg({ pay: p })}>Pay</Button>}</span></td></tr> })}</tbody></table> : <Empty icon={Package} title="No purchases yet" />)}
        {tab === 'requests' && (asks.length ? <table className="tbl stack"><thead><tr><th>For</th><th>Items</th><th>Status</th><th /></tr></thead><tbody>{[...asks].reverse().sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open')).map((r) => <tr key={r.id}><td className="font-medium">{r.section}<div className="text-[14px] font-normal text-mute">{r.no}, {fmtDate(r.date)}, {r.by}</div></td><td><Lines r={r} />{r.status === 'open' && r.items.some((i) => !i.itemId) && <div className="mt-1"><Badge tone="info">Has a new item</Badge></div>}{r.note && <div className="text-[14px] text-mute">{r.note}</div>}{r.reply && <div className="text-[14px] text-info">{`The store says: ${r.reply}`}</div>}</td><td><RequestBadge r={r} /></td><td className="r">{r.status === 'open' && buyer && <Button small kind="primary" onClick={() => setDlg({ give: r })}>Answer</Button>}</td></tr>)}</tbody></table> : <Empty icon={ClipboardList} title="No requests yet">The kitchen, bar and housekeeping can ask the main store for what they need.</Empty>)}
        {buyer && tab === 'suppliers' && <><table className="tbl stack"><thead><tr><th>Supplier</th><th>Phone</th><th>GSTIN</th><th className="r">Owed</th><th /></tr></thead><tbody>{s.suppliers.map((x) => <tr key={x.id}><td className="font-medium">{x.name}</td><td>{x.phone || '—'}</td><td>{x.gstin || '—'}</td><td className="r" data-label="Owed">{inr(supplierDue(s, x.id))}</td><td className="r">{buyer && <Button small onClick={() => setDlg({ supplier: x })}>Edit</Button>}</td></tr>)}</tbody></table>{buyer && <div className="border-t border-line p-4"><Button small icon={Plus} onClick={() => setDlg({ supplier: { id: uid(), name: '', phone: '', gstin: '' } })}>Add supplier</Button></div>}</>}
        {tab === 'moves' && (moved.length ? <table className="tbl"><thead><tr><th>When</th><th>Item</th><th>Reason</th><th className="r">Change</th><th className="r">Value</th><th>By</th></tr></thead><tbody>{[...moved].sort((a, b) => b.ts - a.ts).slice(0, 150).map((m) => <tr key={m.id}><td>{fmtTs(m.ts)}</td><td>{name(m.itemId)}</td><td>{why[m.reason]}<div className="text-[14px] text-mute">{m.note}</div></td><td className="r">{m.qty > 0 && '+'}{m.qty}</td><td className="r">{inr(Math.abs(Math.round(m.qty * m.cost)))}</td><td>{m.by}</td></tr>)}</tbody></table> : <Empty icon={Package} title="No movement yet">Food sales, purchases and wastage appear here.</Empty>)}
      </Card>
      {dlg === 'more' && <Modal title="What do you want to do?" onClose={close}><ul className="space-y-2">{more.filter((m) => buyer || m[0] === 'move' || m[0] === 'make').map(([d, I, h, a, b]) => <li key={a}><button onClick={() => setDlg(d)} className="flex w-full items-center gap-3 rounded-xl border border-line p-3 text-left hover:border-brand"><span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${soft[h]}`}><I size={19} aria-hidden /></span><span><span className="block font-medium">{a}</span><span className="block text-[14px] text-mute">{b}</span></span></button></li>)}</ul></Modal>}
      {dlg === 'buy' && <Buy onClose={close} />}
      {dlg === 'ask' && <AskItems onClose={close} />}
      {obj && 'short' in obj && <Buy later start={obj.short} onClose={close} />}
      {dlg === 'move' && <MoveStock onClose={close} />}
      {dlg === 'make' && <Make onClose={close} />}
      {dlg === 'open' && <Opening onClose={close} />}
      {obj && 'item' in obj && <ItemForm i={obj.item} onClose={close} />}
      {obj && 'adjust' in obj && <Adjust i={obj.adjust} onClose={close} />}
      {obj && 'pay' in obj && <PayBill p={obj.pay} onClose={close} />}
      {obj && 'back' in obj && <SendBack p={obj.back} onClose={close} />}
      {obj && 'get' in obj && <Receive o={obj.get} onClose={close} />}
      {obj && 'give' in obj && <Give r={obj.give} onClose={close} onOrder={(rows) => setDlg({ short: rows })} />}
      {obj && 'supplier' in obj && <SupplierForm x={obj.supplier} onClose={close} />}
    </Page>
  )
}
const blank = (name = '', sections: string[] = [], unit = 'pc'): StockItem => ({ id: uid(), name, unit, qty: 0, min: 0, cost: 0, sections, taxRate: 5 })
const orderValue = (l: BuyLine[]) => r2(sum(l, (i) => i.qty * i.cost * (1 + (i.taxRate ?? 0) / 100)))

/** Rows of item and quantity, with price, GST and expiry when buying. */
interface Row { id: string; itemId: string; qty: number; cost: number; taxRate: number; expiry: string }
function useRows(first = true, start?: { itemId: string; qty: number }[]) {
  const s = useStore()
  const line = (): Row => ({ id: uid(), itemId: s.stock[0]?.id ?? '', qty: 1, cost: s.stock[0]?.cost ?? 0, taxRate: s.stock[0]?.taxRate ?? 0, expiry: '' })
  return useState<Row[]>(start ? start.map((x) => { const i = s.stock.find((y) => y.id === x.itemId); return { ...line(), itemId: x.itemId, qty: x.qty, cost: i?.cost ?? 0, taxRate: i?.taxRate ?? 0 } }) : first ? [line()] : [])
}
function Rows({ rows, set, buy, expiry, storeId, team }: { rows: Row[]; set: (f: (l: Row[]) => Row[]) => void; buy?: boolean; expiry?: boolean; storeId?: string; team?: string }) {
  const s = useStore(), [fresh, setFresh] = useState(false), choices = team ? s.stock.filter((x) => x.sections.includes(team)) : s.stock
  const up = (id: string, p: Partial<Row>) => set((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const pick = (id: string, itemId: string) => { const i = s.stock.find((x) => x.id === itemId); up(id, { itemId, cost: i?.cost ?? 0, taxRate: i?.taxRate ?? 0 }) }
  return <>
    {rows.map((i) => { const it = s.stock.find((x) => x.id === i.itemId); return <div key={i.id} className="mb-3 flex flex-wrap items-end gap-2 border-b border-line/70 pb-3">
      <Field label="Item" className="min-w-44 flex-1" hint={storeId && it ? `${inStore(it, storeId)} ${it.unit} here` : undefined}><Select value={i.itemId} onChange={(v) => pick(i.id, v)} options={choices.map((x): [string, string] => [x.id, `${tr(x.name)} (${tr(x.unit)})`])} /></Field>
      <Field label="Quantity" className="w-22"><Num value={i.qty} onChange={(qty) => up(i.id, { qty })} /></Field>
      {buy && <><Field label="Cost each" className="w-24"><Num value={i.cost} onChange={(cost) => up(i.id, { cost })} /></Field><Field label="GST %" className="w-18"><Num value={i.taxRate} onChange={(taxRate) => up(i.id, { taxRate })} /></Field></>}
      {expiry && <Field label="Use before (optional)" className="w-48"><DateInput optional min={s.businessDate} value={i.expiry} onChange={(v) => up(i.id, { expiry: v })} /></Field>}
      <Button kind="ghost" icon={Trash2} aria-label="Remove" onClick={() => set((l) => l.filter((x) => x.id !== i.id))} /></div> })}
    <div className="flex flex-wrap gap-2"><Button small icon={Plus} disabled={!choices.length} onClick={() => { const f = choices.find((x) => !rows.some((r) => r.itemId === x.id)) ?? choices[0]; set((l) => [...l, { id: uid(), itemId: f.id, qty: 1, cost: f.cost, taxRate: f.taxRate ?? 0, expiry: '' }]) }}>Add item</Button>{buy && <Button small kind="ghost" icon={PackagePlus} onClick={() => setFresh(true)}>It is not in the list</Button>}</div>
    {fresh && <ItemForm i={blank()} onSave={(i) => { s.saveStockItem(i); set((l) => [...l, { id: uid(), itemId: i.id, qty: 1, cost: i.cost, taxRate: i.taxRate ?? 0, expiry: '' }]) }} onClose={() => setFresh(false)} />}
  </>
}
const clean = (l: Row[]): BuyLine[] => l.map((i) => ({ itemId: i.itemId, qty: i.qty, cost: i.cost, taxRate: i.taxRate, expiry: i.expiry || undefined }))
function SupplierInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const s = useStore()
  return <Field label="Supplier"><Suggest value={value} onChange={onChange} options={s.suppliers.map((x) => x.name)} /></Field>
}
const Sum = ({ rows }: { rows: BuyLine[] }) => <div className="mr-auto self-center"><span className="num font-display text-xl font-semibold">{inr(orderValue(rows))}</span> <span className="text-mute">with GST</span></div>

/** The one way to buy: goods that are here go into stock with their bill, the rest is an order to receive later. */
function Buy({ later, start, onClose }: { later?: boolean; start?: { itemId: string; qty: number }[]; onClose: () => void }) {
  const s = useStore(), low = s.stock.filter((i) => i.qty <= i.min)
  const [when, setWhen] = useState<'now' | 'later'>(later ? 'later' : 'now')
  const [f, set] = useState({ supplier: '', billNo: '', paid: 0, mode: 'cash' as PayMode, due: addDays(s.businessDate, 2), note: '' }), [rows, setRows] = useRows(true, start)
  const save = () => attempt(() => {
    if (when === 'now') s.addPurchase({ supplier: f.supplier, billNo: f.billNo, paid: f.paid, mode: f.mode, items: clean(rows) })
    else s.saveOrder({ supplier: f.supplier, due: f.due, note: f.note, items: clean(rows).map((i) => ({ ...i, expiry: undefined })) })
    return true
  }, when === 'now' ? 'Purchase saved and stock updated' : 'Order saved')
  return (
    <Modal wide title="Buy stock" onClose={onClose} footer={<><Sum rows={clean(rows)} /><Button kind="primary" onClick={() => { if (save()) onClose() }}>{when === 'now' ? 'Add to stock' : 'Save order'}</Button></>}>
      <Tabs value={when} onChange={setWhen} items={[['now', 'Goods are here now'], ['later', 'Order for later']]} />
      <p className="mt-2 mb-5 text-mute">{when === 'now' ? 'Stock goes up as soon as you save, and the bill is recorded.' : 'Stock goes up when the goods come. Mark that under On order.'}</p>
      <div className={`mb-5 grid gap-3 ${when === 'now' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}><SupplierInput value={f.supplier} onChange={(supplier) => set({ ...f, supplier })} />
        {when === 'now' ? <Field label="Their bill number"><Input value={f.billNo} onChange={(e) => set({ ...f, billNo: e.target.value })} /></Field>
          : <><Field label="Needed by"><DateInput min={s.businessDate} value={f.due} onChange={(v) => v && set({ ...f, due: v })} /></Field><Field label="Note"><Input value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} /></Field></>}</div>
      {low.length > 0 && !start && <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-warn-soft px-4 py-2.5 text-warn"><span className="flex-1">{`${low.length} items are running low.`}</span><Button small onClick={() => setRows(low.map((i) => ({ id: uid(), itemId: i.id, qty: r2(Math.max(1, i.min * 2 - i.qty)), cost: i.cost, taxRate: i.taxRate ?? 0, expiry: '' })))}>Fill them in</Button></div>}
      <Rows rows={rows} set={setRows} buy expiry={when === 'now'} />
      {when === 'now' && <PaidNow f={f} set={(p) => set({ ...f, ...p })} />}
    </Modal>
  )
}
const PaidNow = ({ f, set }: { f: { paid: number; mode: PayMode }; set: (p: { paid?: number; mode?: PayMode }) => void }) => (
  <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-[180px_1fr] sm:items-end"><Field label="Paid now"><Num value={f.paid} onChange={(paid) => set({ paid })} /></Field>{f.paid > 0 && <ModePick ota={false} value={f.mode} onChange={(mode) => set({ mode })} />}</div>
)

function Receive({ o, onClose }: { o: PurchaseOrder; onClose: () => void }) {
  const s = useStore()
  const [f, set] = useState({ billNo: '', paid: 0, mode: 'cash' as PayMode })
  const [rows, setRows] = useState(o.items.filter((i) => i.got < i.qty).map((i) => ({ ...i, id: uid(), left: r2(i.qty - i.got), qty: r2(i.qty - i.got), taxRate: i.taxRate ?? 0, expiry: '' })))
  const up = (id: string, p: object) => setRows((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  return (
    <Modal wide title={`Goods for ${o.no}`} onClose={onClose} footer={<><Sum rows={clean(rows)} /><Button kind="danger" onClick={() => { if (attempt(() => { s.cancelOrder(o.id); return true }, 'Order closed')) onClose() }}>Close this order</Button><Button kind="primary" onClick={() => { if (attempt(() => { s.receiveOrder(o.id, { ...f, items: clean(rows) }); return true }, 'Purchase saved and stock updated')) onClose() }}>Save what came</Button></>}>
      <div className="mb-5 grid gap-3 sm:grid-cols-2"><Field label="Supplier"><Input disabled value={s.suppliers.find((x) => x.id === o.supplierId)?.name ?? ''} /></Field><Field label="Their bill number"><Input value={f.billNo} onChange={(e) => set({ ...f, billNo: e.target.value })} /></Field></div>
      {rows.map((i) => { const it = s.stock.find((x) => x.id === i.itemId); return <div key={i.id} className="mb-3 flex flex-wrap items-end gap-2 border-b border-line/70 pb-3"><div className="min-w-40 flex-1 pb-2"><div className="font-medium">{it?.name}</div><div className="text-[14px] text-mute">{`${i.left} ${it?.unit} to come`}</div></div><Field label="Came" className="w-22"><Num max={i.left} value={i.qty} onChange={(qty) => up(i.id, { qty })} /></Field><Field label="Cost each" className="w-24"><Num value={i.cost} onChange={(cost) => up(i.id, { cost })} /></Field><Field label="GST %" className="w-18"><Num value={i.taxRate} onChange={(taxRate) => up(i.id, { taxRate })} /></Field><Field label="Use before (optional)" className="w-48"><DateInput optional value={i.expiry} onChange={(v) => up(i.id, { expiry: v })} /></Field></div> })}
      <PaidNow f={f} set={(p) => set({ ...f, ...p })} />
    </Modal>
  )
}
function Give({ r, onClose, onOrder }: { r: Requisition; onClose: () => void; onOrder: (rows: { itemId: string; qty: number }[]) => void }) {
  const s = useStore(), live = s.requisitions.find((x) => x.id === r.id) ?? r
  const have = (id: string) => { const i = s.stock.find((x) => x.id === id); return i ? inStore(i) : 0 }, need = (i: Requisition['items'][number]) => r2(i.qty - i.given)
  const [q, set] = useState(live.items.map((i) => (i.itemId ? Math.max(0, Math.min(need(i), have(i.itemId))) : 0))), [keep, setKeep] = useState(true), [add, setAdd] = useState<number | null>(null), [reply, setReply] = useState('')
  const some = live.items.some((i) => i.given > 0)
  const link = (n: number, id: string) => { if (attempt(() => { s.linkAskedItem(r.id, n, id); return true }, 'Item matched')) set(q.map((x, k) => (k === n ? Math.max(0, Math.min(need(live.items[n]), have(id))) : x))) }
  const short = live.items.map((i, n) => ({ itemId: i.itemId, qty: r2(need(i) - (q[n] ?? 0)) })).filter((x) => x.qty > 0), fresh = live.items.some((i) => !i.itemId)
  if (add !== null) { const l = live.items[add]; return <ItemForm i={blank(l.name, [r.section], l.unit)} onSave={(item) => s.addAskedItem(r.id, add, item)} onClose={() => setAdd(null)} /> }
  return (
    <Modal title={`${r.no}, ${tr(r.section)}`} onClose={onClose} footer={<><Button kind="danger" className="mr-auto" onClick={() => { if (attempt(() => { s.answerRequest(r.id, null, false, reply); return true }, some ? 'Request closed' : 'Request refused')) onClose() }}>{some ? 'Close it' : 'Refuse'}</Button>{short.some((x) => x.itemId) && <Button icon={Truck} onClick={() => onOrder(short.filter((x) => x.itemId))}>Order what is short</Button>}<Button kind="primary" disabled={!q.some((n) => n > 0)} onClick={() => { if (attempt(() => { s.answerRequest(r.id, q, keep, reply); return true }, 'Stock given')) onClose() }}>Give stock</Button></>}>
      <div className="space-y-3">{r.note && <Note>{r.note}</Note>}{fresh && <NewItemNote />}</div>
      {live.items.map((i, n) => { const it = s.stock.find((x) => x.id === i.itemId); return <div key={n} className="flex flex-wrap items-center gap-3 border-b border-line/70 py-3"><div className="min-w-40 flex-1"><div className="font-medium">{it?.name ?? i.name}</div><div className="text-[14px] text-mute">{it ? (need(i) > 0 ? `Asked for ${need(i)} ${it.unit}, ${have(i.itemId)} in the main store` : 'All given') : `Asked for ${i.qty} ${i.unit}`}</div></div>{it ? need(i) > 0 && <Num aria-label="Give" className="!w-24" max={Math.min(need(i), have(i.itemId))} value={q[n]} onChange={(v) => set(q.map((x, k) => (k === n ? v : x)))} /> : <div className="flex flex-wrap items-center gap-2"><Button small kind="primary" icon={Plus} onClick={() => setAdd(n)}>Add to item list</Button><Select aria-label="Already in the list" className="!h-9 !w-52" value="" onChange={(v) => v && link(n, v)} options={[['', 'Already in the list'], ...s.stock.map((x): [string, string] => [x.id, tr(x.name)])]} /></div>}</div> })}
      <Field label="Message to the team (optional)" className="mt-4"><Input value={reply} onChange={(e) => setReply(e.target.value)} /></Field>
      {short.length > 0 && <div className="mt-3"><Check label="Keep the request open for the rest" checked={keep} onChange={setKeep} /></div>}
    </Modal>
  )
}
function MoveStock({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const [f, set] = useState({ from: MAIN, to: s.stores[1]?.id ?? '', note: '' }), [rows, setRows] = useRows(false)
  const opts = s.stores.map((x): [string, string] => [x.id, x.name]), team = s.stores.find((x) => x.id === f.to)?.section
  const aim = (to: string) => { const sec = s.stores.find((x) => x.id === to)?.section; set({ ...f, to }); setRows((l) => l.filter((r) => !sec || s.stock.find((i) => i.id === r.itemId)?.sections.includes(sec))) }
  if (opts.length < 2) return <Modal title="Move between stores" onClose={onClose}><p>There is only one store now. Add more in Settings under Lists.</p></Modal>
  return <Modal title="Move between stores" onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.transferStock({ ...f, items: clean(rows) }); return true }, 'Stock moved')) onClose() }}>Move stock</Button>}><div className="mb-5 grid grid-cols-2 gap-3"><Field label="From"><Select value={f.from} onChange={(v) => set({ ...f, from: v })} options={opts} /></Field><Field label="To"><Select value={f.to} onChange={aim} options={opts} /></Field><Field label="Note" className="col-span-2"><Input value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} /></Field></div><Rows rows={rows} set={setRows} storeId={f.from} team={team} /></Modal>
}
function Make({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const [f, set] = useState({ itemId: s.stock[0]?.id ?? '', qty: 1, storeId: s.stores.find((x) => x.station === 'Kitchen')?.id ?? MAIN, note: '' }), [rows, setRows] = useRows(false)
  return <Modal title="Make an item" onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.makeStock({ ...f, inputs: clean(rows) }); return true }, 'Stock updated')) onClose() }}>Save</Button>}><div className="mb-5 grid grid-cols-2 gap-3"><Field label="What was made" hint="Add it as a new item first if it is not here"><Select value={f.itemId} onChange={(v) => set({ ...f, itemId: v })} options={s.stock.map((x): [string, string] => [x.id, `${tr(x.name)} (${tr(x.unit)})`])} /></Field><Field label="How much"><Num value={f.qty} onChange={(qty) => set({ ...f, qty })} /></Field><Field label="Store"><Select value={f.storeId} onChange={(v) => set({ ...f, storeId: v })} options={s.stores.map((x): [string, string] => [x.id, x.name])} /></Field><Field label="Note"><Input value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} /></Field></div><h3 className="mb-2 font-semibold">What was used</h3><Rows rows={rows} set={setRows} storeId={f.storeId} /></Modal>
}
function Opening({ onClose }: { onClose: () => void }) {
  const s = useStore(), i0 = s.stock[0]
  const [f, set] = useState({ id: i0?.id ?? '', qty: 0, cost: i0?.cost ?? 0 }), it = s.stock.find((x) => x.id === f.id)
  return <Modal title="Opening stock" onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.openingStock(f.id, f.qty, f.cost); return true }, 'Stock updated')) set({ ...f, qty: 0 }) }}>Add and enter another</Button>}><div className="grid grid-cols-2 gap-3"><Field label="Item" className="col-span-2" hint={it && `${it.qty} ${it.unit} in the system`}><Select value={f.id} onChange={(v) => set({ id: v, qty: 0, cost: s.stock.find((x) => x.id === v)?.cost ?? 0 })} options={s.stock.map((x): [string, string] => [x.id, `${tr(x.name)} (${tr(x.unit)})`])} /></Field><Field label="Quantity to add"><Num value={f.qty} onChange={(qty) => set({ ...f, qty })} /></Field><Field label="Cost each"><Num value={f.cost} onChange={(cost) => set({ ...f, cost })} /></Field></div></Modal>
}
function SendBack({ p, onClose }: { p: Purchase; onClose: () => void }) {
  const s = useStore()
  const [q, set] = useState(p.items.map(() => 0)), [why2, setWhy] = useState('Damaged')
  return <Modal title={`Send back goods from ${p.no}`} onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.returnGoods(p.id, p.items.map((i, n) => ({ itemId: i.itemId, qty: q[n] })), why2); return true }, 'Return saved. The supplier balance is lower.')) onClose() }}>Save return</Button>}>{p.items.map((i, n) => { const it = s.stock.find((x) => x.id === i.itemId); return <div key={i.itemId} className="flex items-center gap-3 border-b border-line/70 py-3"><div className="flex-1"><div className="font-medium">{it?.name}</div><div className="text-[14px] text-mute">{`Bought ${i.qty} ${it?.unit} at ${inr(i.cost)}`}</div></div><Num aria-label="Send back" className="!w-24" max={i.qty} value={q[n]} onChange={(v) => set(q.map((x, k) => (k === n ? v : x)))} /></div> })}<div className="mt-4 mb-3 flex flex-wrap gap-2">{['Damaged', 'Poor quality', 'Wrong item', 'Expired'].map((r) => <Button key={r} small kind={r === why2 ? 'primary' : 'plain'} onClick={() => setWhy(r)}>{r}</Button>)}</div><Field label="Reason"><Input value={why2} onChange={(e) => setWhy(e.target.value)} /></Field></Modal>
}
function PayBill({ p, onClose }: { p: Purchase; onClose: () => void }) {
  const s = useStore(), due = owedOn(p)
  const [a, set] = useState(due), [mode, setMode] = useState<PayMode>('cash'), [tds, setTds] = useState(0), [section, setSection] = useState('194Q')
  return <Modal title="Pay supplier" onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.paySupplier(p.id, a, mode, tds, section); return true }, 'Payment saved')) onClose() }}>Save payment</Button>}><div className="space-y-4"><Field label="Amount" hint={`${inr(due)} is owed on this bill`}><Num value={a} onChange={set} /></Field><ModePick ota={false} value={mode} onChange={setMode} /><div className="grid grid-cols-2 gap-3"><Field label="TDS held back" hint="Leave at 0 if there is none"><Num value={tds} onChange={(n) => { setTds(n); set(r2(Math.max(0, due - n))) }} /></Field>{tds > 0 && <Field label="TDS section"><Select value={section} onChange={(v) => setSection(v)} options={['194Q', '194C', '194I', '194J', '194H']} /></Field>}</div></div></Modal>
}
function SupplierForm({ x, onClose }: { x: Supplier; onClose: () => void }) {
  const s = useStore(); const [f, set] = useState(x)
  return <Modal title={x.name || 'New supplier'} onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { if (!f.name.trim()) throw new Error('Enter a name'); s.saveList('suppliers', f); return true }, 'Saved')) onClose() }}>Save</Button>}><div className="grid grid-cols-2 gap-3"><Field label="Name" className="col-span-2"><Input value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field><Field label="Phone"><Input value={f.phone} onChange={(e) => set({ ...f, phone: e.target.value })} /></Field><Field label="GSTIN"><Input maxLength={15} value={f.gstin} onChange={(e) => set({ ...f, gstin: e.target.value.toUpperCase() })} /></Field></div></Modal>
}
function ItemForm({ i, onSave, onClose }: { i: StockItem; onSave?: (i: StockItem) => void; onClose: () => void }) {
  const s = useStore(); const [f, set] = useState(i), teams = [...new Set([...s.settings.lists.itemCats, ...f.sections])]
  const held = s.stores.filter((x) => inStore(i, x.id))
  return <Modal title={onSave ? 'Add to the item list' : i.name || 'New item'} onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { if (onSave) onSave(f); else s.saveStockItem(f); return true }, 'Item saved')) onClose() }}>Save item</Button>}><div className="grid grid-cols-2 gap-3"><Field label="Name" className="col-span-2"><Input value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field><Field label="Unit"><Select value={f.unit} onChange={(v) => set({ ...f, unit: v })} options={[...new Set([...s.settings.lists.units, f.unit])]} /></Field><Field label="Reorder at"><Num value={f.min} onChange={(min) => set({ ...f, min })} /></Field><Field label="Cost per unit"><Num value={f.cost} onChange={(cost) => set({ ...f, cost })} /></Field><Field label="Item code"><Input value={f.code ?? ''} onChange={(e) => set({ ...f, code: e.target.value })} /></Field><Field label="GST %"><Num value={f.taxRate ?? 0} onChange={(taxRate) => set({ ...f, taxRate })} /></Field><div className="col-span-2"><div className="mb-1.5 text-[14px] font-medium text-mute">Who uses it? Pick one or more</div><Chips label="Who uses it?" options={teams} value={f.sections} onChange={(sections) => set({ ...f, sections: teams.filter((x) => sections.includes(x)) })} /></div></div>
    {s.stores.length > 1 && held.length > 0 && <div className="mt-5"><h3 className="mb-1 font-semibold">Where it is</h3><ul>{held.map((x) => <li key={x.id} className="flex justify-between border-b border-line/70 py-2"><span>{x.name}</span><span className="num">{`${inStore(i, x.id)} ${i.unit}`}</span></li>)}</ul></div>}</Modal>
}
function Adjust({ i, onClose }: { i: StockItem; onClose: () => void }) {
  const s = useStore(), rooms = s.stores.filter((x) => x.id === MAIN || inStore(i, x.id))
  const [r, setR] = useState<'issue' | 'wastage' | 'count'>('issue'), [q, setQ] = useState(0), [note, setNote] = useState(''), [at, setAt] = useState(MAIN)
  const have = inStore(i, at)
  return <Modal title={i.name} onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.moveStock(i.id, r === 'count' ? r2(q - have) : -q, r, note, at); return true }, 'Stock updated')) onClose() }}>Save</Button>}><div className="space-y-4"><Tabs value={r} onChange={(k) => { setR(k); setQ(k === 'count' ? have : 0) }} items={[['issue', 'Give out'], ['wastage', 'Wasted'], ['count', 'Correct count']]} />{rooms.length > 1 && <Field label="Store"><Select value={at} onChange={(v) => { setAt(v); if (r === 'count') setQ(inStore(i, v)) }} options={rooms.map((x): [string, string] => [x.id, x.name])} /></Field>}<Field label={r === 'count' ? `Counted quantity (${i.unit})` : `Quantity (${i.unit})`} hint={`${have} ${i.unit} in the system`}><Num value={q} onChange={setQ} /></Field><Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field></div></Modal>
}
