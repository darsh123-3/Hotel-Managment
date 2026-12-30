import { ClipboardList, PackagePlus, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Data, Requisition, StockItem } from '../types'
import { inStore, sectionsOf, sectionStore } from '../lib/stock'
import { plural, fmtDate, uid } from '../lib/util'
import { t as tr } from '../i18n'
import { me, useStore } from '../store'
import { attempt, Badge, Button, Card, Empty, Field, Input, Modal, Note, Num, SearchInput, Select, Tabs, type Tone } from '../ui/kit'

/** The name of an asked-for line: from the item list, or as typed when it is new. */
export const lineName = (d: Pick<Data, 'stock'>, l: Requisition['items'][number]) => d.stock.find((x) => x.id === l.itemId)?.name ?? l.name ?? ''
/** One line per item: how much was asked for, and how much came. */
export const Lines = ({ r }: { r: Requisition }) => { const s = useStore(); return <ul>{r.items.map((i, n) => { const unit = tr(s.stock.find((x) => x.id === i.itemId)?.unit ?? i.unit ?? ''); return <li key={n}><span className="font-medium">{lineName(s, i)}</span> <span className="num text-mute">{r.status === 'open' && !i.given ? `${i.qty} ${unit}` : `${i.given} of ${i.qty} ${unit} given`}</span></li> })}</ul> }
const STATE: Record<Requisition['status'], [Tone, string]> = { open: ['info', 'Waiting'], issued: ['ok', 'Given'], refused: ['bad', 'Refused'], cancelled: ['mute', 'Taken back'] }
export const RequestBadge = ({ r }: { r: Requisition }) => { const part = r.items.some((i) => i.given) && r.items.some((i) => i.given < i.qty); return <Badge tone={part ? 'warn' : STATE[r.status][0]}>{part ? 'Part given' : STATE[r.status][1]}</Badge> }

interface Row { id: string; itemId: string; name?: string; unit: string; qty: number }
/** A team asks the main store for its own items. Anything not in the item list can be asked for by name. */
export function AskItems({ sections, onClose }: { sections?: string[]; onClose: () => void }) {
  const s = useStore(), mine = sections ?? sectionsOf(s, me()?.role)
  const [to, setTo] = useState(mine[0]), [q, setQ] = useState(''), [note, setNote] = useState(''), [rows, setRows] = useState<Row[]>([])
  const store = sectionStore(s, to)?.id, t = q.trim().toLowerCase(), own = s.stock.filter((i) => i.sections.includes(to))
  const match = (i: StockItem) => !t || `${i.name} ${tr(i.name)} ${i.code ?? ''}`.toLowerCase().includes(t), left = (i: StockItem) => (store ? inStore(i, store) : 0)
  const list = own.filter((i) => match(i) && !rows.some((r) => r.itemId === i.id)).sort((a, b) => left(a) - left(b) || a.name.localeCompare(b.name))
  const known = own.some((i) => i.name.toLowerCase() === t) || rows.some((r) => r.name?.toLowerCase() === t), bad = rows.some((r) => !(r.qty > 0))
  const add = (r: Omit<Row, 'id' | 'qty'>) => { setRows((l) => [...l, { ...r, id: uid(), qty: 1 }]); setQ('') }
  const up = (id: string, p: Partial<Row>) => setRows((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const swap = (section: string) => { setTo(section); setRows((l) => l.filter((r) => !r.itemId || s.stock.find((i) => i.id === r.itemId)?.sections.includes(section))) }
  return (
    <Modal title="Ask for items" onClose={onClose} footer={<><Button onClick={onClose}>Not now</Button><Button kind="primary" disabled={!rows.length || bad} onClick={() => { if (attempt(() => { s.requestStock({ section: to, note: note.trim(), items: rows }); return true }, 'Request sent to the store')) onClose() }}>{rows.length ? `Send ${plural(rows.length, 'item')}` : 'Send request'}</Button></>}>
      {mine.length > 1 ? <div className="mb-4"><div className="mb-1 text-[14px] font-medium text-mute">Who needs it?</div><Tabs value={to} onChange={swap} items={mine.map((x): [string, string] => [x, x])} /></div> : <p className="mb-3 text-mute">{`For ${tr(to)}`}</p>}
      {rows.length > 0 && <ul className="mb-5 divide-y divide-line/70 rounded-2xl border border-line">{rows.map((r) => { const name = r.name ?? s.stock.find((i) => i.id === r.itemId)?.name; return <li key={r.id} className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
        <span className="min-w-32 flex-1"><span className="font-medium">{name}</span>{r.name && <span className="ml-2"><Badge tone="info">New item</Badge></span>}</span>
        <Num aria-label={`Quantity of ${name}`} className="!h-9 !w-20 text-right" value={r.qty} onChange={(qty) => up(r.id, { qty })} />
        {r.name ? <Select aria-label="Unit" className="!h-9 !w-22" value={r.unit} onChange={(v) => up(r.id, { unit: v })} options={s.settings.lists.units} /> : <span className="w-10 text-mute">{r.unit}</span>}
        <Button small kind="ghost" icon={Trash2} aria-label="Remove" onClick={() => setRows((l) => l.filter((x) => x.id !== r.id))} /></li> })}</ul>}
      <SearchInput autoFocus label="Find an item, or type a new one" value={q} onChange={setQ} onEnter={() => { if (list[0]) add({ itemId: list[0].id, unit: list[0].unit }) }} />
      <ul className="mt-2 max-h-72 overflow-y-auto">{list.map((i) => { const have = inStore(i); return <li key={i.id}><button type="button" onClick={() => add({ itemId: i.id, unit: i.unit })} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-sunk"><Plus size={17} className="shrink-0 text-brand" aria-hidden /><span className="flex-1"><span className="block font-medium">{i.name}</span><span className="block text-[14px] text-mute">{`You have ${left(i)} ${tr(i.unit)}`}</span></span><span className={have > 0 ? 'text-mute' : 'text-bad'}>{have > 0 ? `${have} ${i.unit} in store` : 'None in store'}</span></button></li> })}</ul>
      {!list.length && !t && !rows.length && <p className="py-3 text-mute">No items are set up for this team yet. Type a name to ask for one.</p>}
      {t && !known && <button type="button" onClick={() => add({ itemId: '', name: q.trim(), unit: s.settings.lists.units[0] ?? 'pc' })} className="mt-1 flex w-full items-center gap-3 rounded-xl border border-dashed border-brand/50 bg-brand-soft/40 px-3 py-3 text-left hover:bg-brand-soft"><PackagePlus size={19} className="shrink-0 text-brand" aria-hidden /><span><span className="block font-medium">{`Ask for “${q.trim()}” as a new item`}</span><span className="block text-[14px] text-mute">It is not in your item list. The store will add it.</span></span></button>}
      <Field label="Note" className="mt-5 border-t border-line pt-4"><Input placeholder="Such as: needed by evening" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  )
}

/** What a team has asked for, what came of it, and what is in its own store. */
export function MyRequests({ sections }: { sections: string[] }) {
  const s = useStore(), [ask, setAsk] = useState(false), [use, setUse] = useState<{ item: StockItem; store: string } | null>(null)
  const list = s.requisitions.filter((r) => sections.includes(r.section)).slice(-15).reverse()
  const stores = sections.flatMap((x) => { const y = sectionStore(s, x); return y ? [y] : [] })
  const held = stores.flatMap((store) => s.stock.filter((item) => inStore(item, store.id) > 0).map((item) => ({ item, store }))).sort((a, b) => a.item.name.localeCompare(b.item.name))
  const mine = sectionsOf(s, me()?.role)
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1.3fr_1fr]">
      <Card title="Asked for" pad={false} action={<Button small kind="primary" icon={Plus} onClick={() => setAsk(true)}>Ask for items</Button>}>
        {list.length ? <ul>{list.map((r) => <li key={r.id} className="flex items-start justify-between gap-3 border-t border-line/70 px-4 py-3"><div className="min-w-0"><Lines r={r} /><span className="block text-[14px] text-mute">{`${r.no}, ${fmtDate(r.date)}, ${r.by}`}{sections.length > 1 && <span>, {r.section}</span>}</span>{r.note && <span className="block text-[14px] text-mute">{r.note}</span>}{r.reply && <span className="mt-1 block rounded-lg bg-info-soft px-2.5 py-1 text-[14.5px] text-info">{`The store says: ${r.reply}`}</span>}{r.items.some((i) => !i.itemId) && r.status === 'open' && <span className="block text-[14px] text-info">Has a new item. The store will add it.</span>}</div>
          <div className="flex shrink-0 flex-col items-end gap-2"><RequestBadge r={r} />{r.status === 'open' && mine.includes(r.section) && <Button small kind="ghost" onClick={() => attempt(() => s.cancelRequest(r.id), 'Request taken back')}>Not needed now</Button>}</div></li>)}</ul>
          : <Empty icon={ClipboardList} title="Nothing asked for yet">Ask for anything you need, even if it is not in the item list.</Empty>}</Card>
      <Card title="In your store" pad={false}>{held.length ? <ul>{held.map(({ item: i, store }) => <li key={i.id + store.id} className="flex items-center gap-3 border-t border-line/70 px-4 py-2"><span className="flex-1">{i.name}{stores.length > 1 && <span className="block text-[14px] text-mute">{store.name}</span>}</span><span className="num font-medium">{`${inStore(i, store.id)} ${tr(i.unit)}`}</span><Button small onClick={() => setUse({ item: i, store: store.id })}>Used</Button></li>)}</ul> : <Empty title="Nothing here yet">What the store gives you shows up here.</Empty>}</Card>
      {ask && <AskItems sections={sections} onClose={() => setAsk(false)} />}
      {use && <Used {...use} onClose={() => setUse(null)} />}
    </div>
  )
}
/** Takes what a team has used or wasted out of its own store. */
function Used({ item: i, store, onClose }: { item: StockItem; store: string; onClose: () => void }) {
  const s = useStore(), have = inStore(i, store), [q, setQ] = useState(1), [why, setWhy] = useState<'issue' | 'wastage'>('issue'), [note, setNote] = useState('')
  return <Modal title={i.name} onClose={onClose} footer={<Button kind="primary" disabled={!(q > 0)} onClick={() => { if (attempt(() => { s.moveStock(i.id, -q, why, note.trim(), store); return true }, 'Stock updated')) onClose() }}>Save</Button>}><div className="space-y-4"><Tabs value={why} onChange={setWhy} items={[['issue', 'Used'], ['wastage', 'Wasted']]} /><Field label={`Quantity (${i.unit})`} hint={`${have} ${i.unit} in the system`}><Num max={have} value={q} onChange={setQ} /></Field><Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field></div></Modal>
}
/** Requests a team is still waiting for. */
export const waitingFor = (d: Pick<Data, 'requisitions'>, sections: string[]) => d.requisitions.filter((r) => r.status === 'open' && sections.includes(r.section)).length
export const NewItemNote = () => <Note>Someone asked for an item that is not in the list yet. Add it first, or pick it if you keep it under another name.</Note>
