'use client'
import clsx from 'clsx'
import { Layers, ListChecks, PackageSearch, Wrench } from 'lucide-react'
import { useState } from 'react'
import { t as tr, useLang } from '../i18n'
import type { HkStatus, LostItem, Room, Ticket } from '../types'
import { fmtDate, inr, since, uid } from '../lib/util'
import { me, useStore } from '../store'
import { attempt, Badge, Button, Card, Check, Checklist, Empty, Field, FilterTiles, Input, Modal, Num, Page, Select, Tabs } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { offSale } from '../lib/insights'
import { sectionsOf } from '../lib/stock'
import { useQuery } from '../hooks/nav'
import { useNow } from '../hooks/time'
import { HK } from '../ui/status'
import { MyRequests, waitingFor } from './AskItems'
import { CleaningForm } from './CleaningForm'

/** The usual list needs only its name. Anything special is spelled out. */
const same = (r: Room, list: string[]) => r.hkTasks?.length === list.length && list.every((x) => r.hkTasks!.some((t) => t.name === x))
export default function Housekeeping() {
  useLang()
  const s = useStore()
  const [qs, setQs] = useQuery(), tab = (qs.get('tab') ?? 'rooms') as 'rooms' | 'repairs' | 'lost' | 'items', setTab = (t: string) => setQs({ tab: t })
  const COLS: [HkStatus, string][] = [['dirty', 'To clean'], ['cleaning', 'Cleaning now'], ['inspect', 'To check'], ['clean', 'Ready']]
  const show = (COLS.some(([k]) => k === qs.get('show')) ? qs.get('show') : 'all') as HkStatus | 'all'
  const [say, setSay] = useState<Room | null>(null)
  useNow()
  const team = sectionsOf(s, 'housekeeping'), asked = waitingFor(s, team)
  const reqs = s.requests.filter((r) => r.status === 'new')
  const arriving = (r: Room) => s.stays.some((x) => x.roomId === r.id && x.status === 'reserved' && x.checkIn === s.businessDate)
  const guest = (r: Room) => s.stays.find((x) => x.roomId === r.id && x.status === 'checkedin')
  // Rooms a guest is waiting for come first, then empty rooms, then stay-overs.
  const rank = (r: Room) => (arriving(r) ? 0 : guest(r) ? 2 : 1)
  const col = (st: HkStatus) => s.rooms.filter((r) => r.hk === st && !(offSale(s, r) && !guest(r))).sort((a, b) => rank(a) - rank(b) || a.number.localeCompare(b.number))
  const set = (r: Room, hk: HkStatus) => attempt(() => s.setHk(r.id, hk, hk === 'clean' ? '' : undefined))
  const canCheck = me()?.role !== 'housekeeping'
  const card = (r: Room) => {
    const g = guest(r)
    return (
      <li key={r.id} className={clsx('rounded-xl border bg-surface p-3', arriving(r) && r.hk !== 'clean' ? 'border-violet/60' : 'border-line')}>
        <div className="flex items-start justify-between gap-2"><span className="font-display text-2xl leading-none font-semibold">{r.number}</span>{arriving(r) ? <span className="rounded-md bg-violet-soft px-2 py-0.5 text-[13.5px] font-medium text-violet">Guest arriving today</span> : <Badge>{g ? 'Guest staying' : 'Guest left'}</Badge>}</div>
        {r.hkNote && <p className="mt-2 font-medium">{r.hkNote}</p>}
        {!!r.hkTasks?.length && (r.hk === 'dirty' ? <p className="mt-2 text-[14.5px] text-mute">{same(r, s.settings.lists.cleanFull) ? `Full clean, ${r.hkTasks.length} things` : same(r, s.settings.lists.cleanDaily) ? `Daily clean, ${r.hkTasks.length} things` : r.hkTasks.map((t) => tr(t.name)).join(', ')}</p> : <div className="mt-2"><Checklist items={r.hkTasks} onToggle={r.hk === 'cleaning' ? (n, d) => s.tickTask(r.id, n, d) : undefined} /></div>)}
        <p className="mt-1 text-[14px] text-mute">{r.hk === 'cleaning' && `${s.staff.find((x) => x.id === r.hkBy)?.name ?? ''}, `}{since(r.hkSince)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {r.hk === 'dirty' && <Button kind="primary" className="flex-1" onClick={() => set(r, 'cleaning')}>Start</Button>}
          {r.hk === 'cleaning' && <Button kind="primary" className="flex-1" onClick={() => set(r, 'inspect')}>Finished</Button>}
          {r.hk === 'inspect' && canCheck && <><Button kind="primary" className="flex-1" onClick={() => set(r, 'clean')}>Looks good</Button><Button onClick={() => setSay(r)}>Clean again</Button></>}
          {canCheck && r.hk !== 'inspect' && <Button kind="ghost" small icon={ListChecks} className="h-10" onClick={() => setSay(r)}>What to clean</Button>}

        </div>
      </li>
    )
  }
  return (
    <Page title="Housekeeping" sub={`${s.rooms.filter((r) => r.hk === 'clean').length} of ${s.rooms.length} ready`}>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} items={[['rooms', 'Rooms'], ['repairs', `Repairs ${s.tickets.filter((t) => t.status !== 'done').length}`], ['lost', 'Lost and found'], ['items', asked ? `Items we need ${asked}` : 'Items we need']]} /></div>
      {tab === 'rooms' && <>
        {reqs.length > 0 && <Card title="Guests are asking for" className="mb-5" pad={false}><ul>{reqs.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 border-t border-line/70 px-4 py-2.5"><span><b>{s.rooms.find((x) => x.id === s.stays.find((y) => y.id === r.stayId)?.roomId)?.number}</b> {r.text} <span className="text-mute">{since(r.ts)}</span></span><Button small kind="primary" onClick={() => s.doneRequest(r.id)}>Finished</Button></li>)}</ul></Card>}
        <div className="mb-5"><FilterTiles label="Show rooms" value={show} onChange={(k) => setQs(k === 'all' || k === show ? { tab: 'rooms' } : { tab: 'rooms', show: k })} items={[{ key: 'all' as const, label: 'All rooms', count: COLS.reduce((n, [k]) => n + col(k).length, 0), icon: Layers, tint: 'bg-sunk text-ink', ring: 'border-ink/60' }, ...COLS.map(([k, l]) => ({ key: k, label: l, count: col(k).length, icon: HK[k].icon, tint: HK[k].tint, ring: k === 'clean' ? 'border-green' : 'border-teal' }))]} /></div>
        <div className={clsx('grid gap-4', show === 'all' && 'md:grid-cols-2 xl:grid-cols-4')}>{COLS.filter(([k]) => show === 'all' || k === show).map(([k, l]) => { const list = col(k); const I = HK[k].icon; return (
          <section key={k}><h2 className={clsx('mb-3 flex items-center gap-2 rounded-lg px-3 py-2 font-semibold', HK[k].tint)}><I size={17} />{l} <span className="num ml-auto">{list.length}</span></h2>
            {k === 'clean' ? <div className="flex flex-wrap gap-2">{list.map((r) => <button key={r.id} title="Clean again" onClick={() => setSay(r)} className="rounded-lg border border-line bg-surface px-3 py-2 font-display font-semibold hover:bg-sunk">{r.number}</button>)}</div>
              : list.length ? <ul className={show === 'all' ? 'space-y-3' : 'grid gap-3 md:grid-cols-2 xl:grid-cols-4'}>{list.map(card)}</ul> : <p className="rounded-xl border border-dashed border-line p-5 text-center text-mute">Nothing here</p>}
          </section>) })}</div>
      </>}
      {tab === 'repairs' && <Repairs />}
      {tab === 'lost' && <Lost />}
      {tab === 'items' && <MyRequests sections={team} />}
      {say && <CleaningForm room={say} onClose={() => setSay(null)} />}
    </Page>
  )
}

function Repairs() {
  const s = useStore()
  const [f, set] = useState({ title: '', roomId: '', priority: 'normal' as Ticket['priority'], cat: s.settings.lists.repairTypes[0] ?? '', to: '', due: '' })
  const [done, setDone] = useState<Ticket | null>(null), [cost, setCost] = useState(0), [work, setWork] = useState(''), [back, setBack] = useState(true)
  const fixed = done && s.rooms.find((r) => r.id === done.roomId && r.hk === 'blocked')
  const list = [...s.tickets].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || b.createdAt - a.createdAt)
  return (
    <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
      <Card title="Report a problem"><form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (attempt(() => { s.addTicket({ ...f, roomId: f.roomId || undefined, to: f.to || undefined, due: f.due || undefined }); return true }, 'Repair added')) set({ ...f, title: '', roomId: '', priority: 'normal', due: '' }) }}>
        <Field label="What is wrong?"><Input value={f.title} onChange={(e) => set({ ...f, title: e.target.value })} /></Field>
        <Field label="Where"><Select value={f.roomId} onChange={(v) => set({ ...f, roomId: v })} options={[['', 'Common area'], ...s.rooms.map((r): [string, string] => [r.id, `Room ${r.number}`])]} /></Field>
        <Field label="How urgent"><Select value={f.priority} onChange={(v) => set({ ...f, priority: v as Ticket['priority'] })} options={[['low', 'Can wait'], ['normal', 'Normal'], ['urgent', 'Urgent']]} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Type"><Select value={f.cat} onChange={(v) => set({ ...f, cat: v })} options={s.settings.lists.repairTypes} /></Field><Field label="Finish by"><DateInput optional min={s.businessDate} value={f.due} onChange={(v) => set({ ...f, due: v })} /></Field></div>
        <Field label="Give to"><Select value={f.to} onChange={(v) => set({ ...f, to: v })} options={[['', 'Anyone'], ...s.staff.filter((x) => x.active).map((x): [string, string] => [x.id, x.name])]} /></Field>
        <Button kind="primary" type="submit" className="w-full">Add repair</Button></form></Card>
      <Card pad={false}>{list.length ? <table className="tbl stack"><thead><tr><th>Problem</th><th>Where</th><th>Status</th><th /></tr></thead><tbody>{list.map((t) => <tr key={t.id}>
        <td><span className="font-medium">{t.title}</span><div className="text-[14px] text-mute">{[t.cat, s.staff.find((x) => x.id === t.to)?.name].filter(Boolean).join(', ')}</div><div className="text-[14px] text-mute">{t.by}, {since(t.createdAt)}</div>{t.due && t.status !== 'done' && <div className={`text-[14px] ${t.due < s.businessDate ? 'font-medium text-bad' : 'text-mute'}`}>{`Finish by ${fmtDate(t.due)}`}</div>}{t.work && <div className="text-[14px] text-mute">{t.work}</div>}</td><td>{s.rooms.find((r) => r.id === t.roomId)?.number ?? 'Common area'}</td>
        <td>{t.status === 'done' ? <Badge tone="ok">Done{t.cost > 0 && `, ${inr(t.cost)}`}</Badge> : <Badge tone={t.priority === 'urgent' ? 'bad' : t.status === 'doing' ? 'info' : 'mute'}>{t.status === 'doing' ? 'In progress' : t.priority === 'urgent' ? 'Urgent' : 'Open'}</Badge>}</td>
        <td className="r">{t.status === 'open' && <Button small onClick={() => s.updateTicket(t.id, { status: 'doing' })}>Start</Button>} {t.status !== 'done' && <Button small onClick={() => { setDone(t); setCost(0); setWork('') }}>Mark done</Button>}</td></tr>)}</tbody></table> : <Empty icon={Wrench} title="Nothing to repair" />}</Card>
      {done && <Modal title="Repair finished" onClose={() => setDone(null)} footer={<Button kind="primary" onClick={() => { s.updateTicket(done.id, { status: 'done', cost, work: work.trim() || undefined }); if (cost > 0) attempt(() => s.addExpense({ cat: 'Repairs', amount: cost, mode: 'cash', note: done.title })); if (back && fixed) attempt(() => s.setHk(fixed.id, 'dirty'), `Room ${fixed.number} is back on sale after cleaning`); setDone(null) }}>Save</Button>}><Field label="What was done" className="mb-4"><Input value={work} onChange={(e) => setWork(e.target.value)} /></Field><Field label="Cost" hint="Leave at 0 if there was none. Otherwise it is added to expenses as cash."><Num value={cost} onChange={setCost} /></Field>{fixed && <div className="mt-4"><Check label={`Put room ${fixed.number} back on sale and send it for cleaning`} checked={back} onChange={setBack} /></div>}</Modal>}
    </div>
  )
}
function Lost() {
  const s = useStore()
  const [item, setItem] = useState(''), [where, setWhere] = useState(''), [back, setBack] = useState<LostItem | null>(null), [who, setWho] = useState({ givenTo: '', givenPhone: '' })
  return (
    <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
      <Card title="Add a found item"><form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (attempt(() => { s.saveLost({ id: uid(), item, where, foundBy: me()?.name ?? '', date: s.businessDate, status: 'held', note: '' }); return true }, 'Item saved')) { setItem(''); setWhere('') } }}><Field label="Item"><Input value={item} onChange={(e) => setItem(e.target.value)} /></Field><Field label="Found where"><Input value={where} onChange={(e) => setWhere(e.target.value)} /></Field><Button kind="primary" type="submit" className="w-full">Save item</Button></form></Card>
      <Card pad={false}>{s.lost.length ? <table className="tbl"><tbody>{s.lost.map((l) => <tr key={l.id}><td><span className="font-medium">{l.item}</span><div className="text-[14px] text-mute">{l.where}, {fmtDate(l.date)}, found by {l.foundBy}</div>{l.givenTo && <div className="text-[14px] text-mute">{`Given to ${l.givenTo}${l.givenPhone ? `, ${l.givenPhone}` : ''}${l.givenOn ? `, ${fmtDate(l.givenOn)}` : ''}`}</div>}</td><td className="r">{l.status === 'held' ? <Button small onClick={() => { setWho({ givenTo: '', givenPhone: '' }); setBack(l) }}>Returned to guest</Button> : <Badge tone="ok">Returned</Badge>}</td></tr>)}</tbody></table> : <Empty icon={PackageSearch} title="No items held" />}</Card>
      {back && <Modal title={`Give back: ${back.item}`} onClose={() => setBack(null)} footer={<Button kind="primary" disabled={!who.givenTo.trim()} onClick={() => { if (attempt(() => { s.saveLost({ ...back, ...who, givenOn: s.businessDate, status: 'returned' }); return true }, 'Saved')) setBack(null) }}>Save</Button>}><div className="grid gap-3 sm:grid-cols-2"><Field label="Given to"><Input value={who.givenTo} onChange={(e) => setWho({ ...who, givenTo: e.target.value })} /></Field><Field label="Phone"><Input type="tel" value={who.givenPhone} onChange={(e) => setWho({ ...who, givenPhone: e.target.value })} /></Field></div></Modal>}
    </div>
  )
}
