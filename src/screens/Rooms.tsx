'use client'
import clsx from 'clsx'
import { Ban, BedDouble, Brush, CalendarCheck, CalendarOff, CircleCheck, Layers, SearchX, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useGo, useQuery } from '../hooks/nav'
import { useLang } from '../i18n'
import type { HkStatus, Room, Stay } from '../types'
import { stayBill } from '../lib/billing'
import { displaced, offSale } from '../lib/insights'
import { addDays, fmtDate, inr, plural, r2 } from '../lib/util'
import { useStore } from '../store'
import { attempt, Badge, Button, Checklist, Empty, Field, FilterTiles, Input, Modal, Note, Page, SearchInput, Select, Tabs } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { useUi } from '../ui/Shell'
import { HK, roomLook, type RoomLook } from '../ui/status'
import { CleaningForm } from './CleaningForm'

type F = 'all' | 'occupied' | 'ready' | 'cleaning' | 'arriving' | 'off'
interface Info { r: Room; look: RoomLook; now?: Stay; next?: Stay; who?: string; due: number; find: string }

export default function Rooms() {
  useLang()
  const s = useStore(), bd = s.businessDate
  const [qs, setQs] = useQuery(), setF = (show: F) => setQs(show === 'all' ? {} : { show })
  const [q, setQ] = useState(''), [type, setType] = useState('all'), [sel, setSel] = useState<string | null>(null)
  const list = useMemo<Info[]>(() => {
    const paid = new Map<string, number>(), guest = new Map(s.guests.map((g) => [g.id, g])), types = new Map(s.roomTypes.map((t) => [t.id, t.name]))
    for (const p of s.payments) paid.set(p.refId, (paid.get(p.refId) ?? 0) + p.amount)
    return s.rooms.map((r) => {
      const now = s.stays.find((x) => x.roomId === r.id && x.status === 'checkedin')
      const next = s.stays.filter((x) => x.roomId === r.id && x.status === 'reserved').sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0]
      const g = guest.get((now ?? next)?.guestId ?? ''), look = roomLook(s, r, now)
      return { r, look, now, next, who: g?.name, due: now ? r2(stayBill(now, s.settings).total - (paid.get(now.id) ?? 0)) : 0, find: `${r.number} ${types.get(r.typeId)} ${g?.name ?? ''} ${g?.phone.replace(/\D/g, '') ?? ''} ${look.label}`.toLowerCase() }
    })
  }, [s])
  const is: Record<F, (i: Info) => boolean> = {
    all: () => true, occupied: (i) => !!i.now, ready: (i) => i.look.state === 'ready', cleaning: (i) => ['dirty', 'cleaning', 'inspect'].includes(i.r.hk) && i.look.state !== 'off', arriving: (i) => i.next?.checkIn === bd, off: (i) => i.look.state === 'off',
  }
  const f = (Object.hasOwn(is, qs.get('show') ?? '') ? qs.get('show') : 'all') as F
  const t = q.trim().toLowerCase(), hit = (i: Info) => (!t || i.find.includes(t) || (/^[\d\s]{5,}$/.test(t) && i.find.includes(t.replace(/\s/g, '')))) && (type === 'all' || i.r.typeId === type)
  const pool = list.filter(hit), show = pool.filter(is[f])
  const floors = [...new Set(show.map((i) => i.r.floor))].sort((a, b) => a - b)
  const tile = (key: F, label: string, icon: typeof Ban, tint: string, ring: string) => ({ key, label, icon, tint, ring, count: pool.filter(is[key]).length })
  const open = list.find((i) => i.r.id === sel)
  return (
    <Page title="Rooms" sub="Tap a room to check in, open the bill or change its status." actions={<>
      <SearchInput className="w-full sm:w-72" label="Find a room, guest or phone" value={q} onChange={setQ} onEnter={() => { if (show.length) setSel(show[0].r.id) }} />
      <Select aria-label="Room type" className="sm:!w-40" value={type} onChange={(v) => setType(v)} options={[['all', 'All types'], ...s.roomTypes.map((x): [string, string] => [x.id, x.name])]} /></>}>
      <div className="mb-6"><FilterTiles label="Show rooms" value={f} onChange={setF} items={[
        tile('all', 'All rooms', Layers, 'bg-sunk text-ink', 'border-ink/60'), tile('occupied', 'Occupied', BedDouble, 'bg-blue-soft text-blue', 'border-blue'), tile('ready', 'Ready', CircleCheck, 'bg-green-soft text-green', 'border-green'),
        tile('cleaning', 'Needs cleaning', Brush, 'bg-teal-soft text-teal', 'border-teal'), tile('arriving', 'Arriving today', CalendarCheck, 'bg-violet-soft text-violet', 'border-violet'), tile('off', 'Off sale', Ban, 'bg-sunk text-mute', 'border-mute')]} /></div>
      {floors.map((fl) => (
        <section key={fl} className="mb-6"><h2 className="mb-2 text-[16px] font-semibold text-mute">Floor {fl}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">{show.filter((i) => i.r.floor === fl).map((i) => <RoomCard key={i.r.id} i={i} type={s.roomTypes.find((x) => x.id === i.r.typeId)?.name ?? ''} today={bd} onClick={() => setSel(i.r.id)} />)}</div>
        </section>))}
      {!show.length && <Empty icon={SearchX} title="No room matches"><Button className="mt-3" onClick={() => { setQ(''); setType('all'); setF('all') }}>Show all rooms</Button></Empty>}
      {open && <RoomDialog i={open} onClose={() => setSel(null)} />}
    </Page>
  )
}

/** Number, state and the one thing to know next. Everything else is a tap away. */
function RoomCard({ i: { r, look, now, next, who, due }, type, today, onClick }: { i: Info; type: string; today: string; onClick: () => void }) {
  const left = r.hkTasks?.filter((t) => !t.done).length ?? 0
  const foot = now ? (due > 0 ? <span className="num font-medium text-bad">{inr(due)} due</span> : 'Paid up')
    : look.state === 'off' ? r.hkNote || offSale(useStore.getState(), r)?.reason : next?.checkIn === today ? <span className="font-medium text-violet">{`Arriving: ${who}`}</span>
    : look.state === 'cleaning' && left ? `${left} things to do` : next ? `${fmtDate(next.checkIn)}: ${who}` : 'Free'
  return (
    <button onClick={onClick} className={clsx('flex min-h-32 flex-col rounded-2xl border p-3.5 text-left transition-shadow hover:shadow-md', look.card)}>
      <span className="flex w-full items-baseline justify-between gap-2"><span className="num font-display text-[22px] leading-none font-semibold">{r.number}</span><span className="truncate text-[13.5px] text-mute">{type}</span></span>
      {now && <span className="mt-2.5 w-full truncate font-medium">{who}</span>}
      <span className={clsx('flex w-full items-center gap-1.5 text-[14px]', look.state === 'leaving' ? 'font-bold' : 'font-medium', now ? 'mt-0.5' : 'mt-2.5', look.ink)}><look.icon size={15} className="shrink-0" aria-hidden /><span className="truncate">{look.label}</span></span>
      <span className="mt-auto flex w-full items-center justify-between gap-2 pt-2.5 text-[14px] text-mute"><span className="truncate">{foot}</span>
        {now && r.hk !== 'clean' && <span title={HK[r.hk].label} className="shrink-0 text-teal"><Brush size={15} aria-label={HK[r.hk].label} /></span>}</span>
    </button>
  )
}

function RoomDialog({ i: { r: room, look, now, next, who }, onClose }: { i: Info; onClose: () => void }) {
  const s = useStore(), go = useGo(), newBooking = useUi((u) => u.newBooking)
  const [dlg, setDlg] = useState<null | 'clean' | 'off'>(null)
  const type = s.roomTypes.find((t) => t.id === room.typeId)!, off = offSale(s, room)
  const blocks = s.blocks.filter((b) => b.roomId === room.id && b.to > s.businessDate).sort((a, b) => a.from.localeCompare(b.from))
  const open = (q = '', x = now) => { onClose(); go(`/stay-desk/${x!.id}${q}`) }
  const set = (hk: HkStatus) => attempt(() => s.setHk(room.id, hk), `Room ${room.number}: ${HK[hk].label.toLowerCase()}`)
  if (dlg === 'clean') return <CleaningForm room={room} onClose={() => setDlg(null)} />
  if (dlg === 'off') return <OffSale room={room} staying={now} onClose={() => setDlg(null)} />
  return (
    <Modal title={`Room ${room.number}, ${type.name}`} onClose={onClose}>
      <div className="space-y-6">
        <section>
          <div className={clsx('rounded-2xl border p-4', look.card)}>
            <div className={clsx('flex items-center gap-2', look.state === 'leaving' ? 'font-bold' : 'font-medium', look.ink)}><look.icon size={17} aria-hidden />{look.label}</div>
            {now ? <><div className="mt-1 text-lg font-semibold">{who}</div><div className="text-mute">{`${fmtDate(now.checkIn)} to ${fmtDate(now.checkOut)}, ${plural(now.adults + now.children, 'guest')}`}</div></>
              : <div className="mt-1 text-mute">{off ? off.reason : `${inr(type.rate)} a night. ${type.amenities.join(', ')}.`}</div>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {now ? <><Button kind="primary" onClick={() => open()}>Open bill</Button><Button onClick={() => { onClose(); go(`/pos?stay=${now.id}`) }}>Room service</Button></> : <>
              {!off && <Button kind="primary" onClick={() => { onClose(); newBooking({ roomId: room.id }) }}>New booking</Button>}
              {next && <Button onClick={() => open(next.checkIn === s.businessDate ? '?checkin=1' : '', next)}>{next.checkIn === s.businessDate ? `Check in ${who}` : `Next: ${who}, ${fmtDate(next.checkIn)}`}</Button>}</>}
          </div>
        </section>

        {room.hk !== 'blocked' && <section>
          <h3 className="mb-2 font-semibold">Cleaning</h3>
          <Tabs value={room.hk === 'cleaning' ? 'dirty' : room.hk} onChange={(k) => { if (k === 'dirty') setDlg('clean'); else set(k) }} items={[['clean', 'Ready'], ['dirty', room.hk === 'cleaning' ? 'Being cleaned' : 'Needs cleaning'], ['inspect', 'Check needed']]} />
          {room.hk !== 'clean' && <div className="mt-3 rounded-2xl border border-line p-4">
            {room.hkNote && <p className="mb-2 font-medium">{room.hkNote}</p>}
            {room.hkTasks?.length ? <Checklist items={room.hkTasks} onToggle={(n, d) => s.tickTask(room.id, n, d)} /> : !room.hkNote && <p className="text-mute">No instructions yet.</p>}
            <Button small className="mt-3" onClick={() => setDlg('clean')}>Change what to clean</Button></div>}
        </section>}
        <section>
          <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Off sale</h3>{room.hk === 'blocked' ? <Button small kind="primary" onClick={() => attempt(() => s.setHk(room.id, 'dirty'), `Room ${room.number} is back on sale after cleaning`)}>Put back on sale</Button> : <Button small icon={CalendarOff} onClick={() => setDlg('off')}>Take off sale</Button>}</div>
          {room.hk !== 'blocked' && !blocks.length && <p className="mt-1 text-mute">Use this for repairs or painting. Nobody can be booked or checked in while it is off sale.</p>}
          {blocks.map((b) => <div key={b.id} className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-sunk px-3.5 py-2"><span><span className="font-medium">{`${fmtDate(b.from)} to ${fmtDate(b.to)}`}</span><span className="block text-[14px] text-mute">{b.reason}</span></span><Button small kind="ghost" icon={Trash2} aria-label={`Put back on sale from ${fmtDate(b.from)}`} title="Put back on sale" onClick={() => attempt(() => s.removeFrom('blocks', b.id), 'Back on sale for those dates')} /></div>)}
        </section>
      </div>
    </Modal>
  )
}

const WHY = ['Painting', 'Repair', 'Deep cleaning', 'Pest control', 'Owner’s use']
/** Shows who is affected before anything changes, then moves them. */
function OffSale({ room, staying, onClose }: { room: Room; staying?: Stay; onClose: () => void }) {
  const s = useStore(), bd = s.businessDate, first = staying && staying.checkOut > bd ? staying.checkOut : staying ? addDays(bd, 1) : bd
  const [how, setHow] = useState<'dates' | 'open'>('dates'), [from, setFrom] = useState(first), [to, setTo] = useState(addDays(first, 1)), [reason, setReason] = useState('Painting')
  const moves = displaced(s, room.id, how === 'open' ? bd : from, how === 'open' ? undefined : to)
  const save = () => { if (attempt(() => { if (how === 'open') s.setHk(room.id, 'blocked', reason.trim()); else s.addBlock({ roomId: room.id, from, to, reason: reason.trim() }); return true }, `Room ${room.number} is off sale`)) onClose() }
  return (
    <Modal title={`Take room ${room.number} off sale`} onClose={onClose} footer={<><Button onClick={onClose}>Not now</Button><Button kind="primary" disabled={!reason.trim() || (how === 'open' && !!staying)} onClick={save}>{moves.length ? 'Move bookings and take off sale' : 'Take off sale'}</Button></>}>
      <div className="space-y-5">
        <Tabs value={how} onChange={setHow} items={[['dates', 'For some dates'], ['open', 'Until I put it back']]} />
        {how === 'dates' ? <div className="grid grid-cols-2 gap-3"><Field label="From"><DateInput min={first} value={from} onChange={(v) => { setFrom(v); if (to <= v) setTo(addDays(v, 1)) }} /></Field><Field label="Back on sale"><DateInput from={from} min={addDays(from, 1)} value={to} onChange={setTo} /></Field></div>
          : staying && <Note tone="warn">A guest is staying in this room. Move them to another room first.</Note>}
        <div><Field label="Reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field><div className="mt-2 flex flex-wrap gap-2">{WHY.map((w) => <Button key={w} small kind={w === reason ? 'primary' : 'plain'} onClick={() => setReason(w)}>{w}</Button>)}</div></div>
        {moves.length > 0 && <div className="rounded-2xl border border-line"><h3 className="px-4 pt-3 font-semibold">{`${plural(moves.length, 'booking')} in this room will move`}</h3><ul className="mt-2">{moves.map(({ stay, to: r }) => <li key={stay.id} className="flex items-center justify-between gap-3 border-t border-line/70 px-4 py-2.5"><span><span className="font-medium">{s.guests.find((g) => g.id === stay.guestId)?.name}</span><span className="block text-[14px] text-mute">{`${stay.no}, ${fmtDate(stay.checkIn)} to ${fmtDate(stay.checkOut)}`}</span></span>{r ? <Badge tone="ok">{`Room ${r.number}`}</Badge> : <Badge tone="bad">No free room</Badge>}</li>)}</ul>{moves.some((m) => !m.to) && <p className="border-t border-line/70 px-4 py-2.5 text-bad">Bookings with no free room stay on the Calendar under “No room yet”, so you can place them.</p>}</div>}
      </div>
    </Modal>
  )
}
