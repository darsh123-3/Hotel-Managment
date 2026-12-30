'use client'
import clsx from 'clsx'
import { ArrowRight, CalendarPlus, CircleAlert, CircleCheck, Info, LogIn, LogOut, MoonStar, Search, Sparkles, TriangleAlert, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useGo } from '../hooks/nav'
import { useLang } from '../i18n'
import { stayBill } from '../lib/billing'
import { alerts, dailyStats, freeTonight, inHouse, openRooms, rateFor } from '../lib/insights'
import { addDays, fmtClock, fmtDate, fmtDay, inr, inrShort, r2, since, sum } from '../lib/util'
import { me, useStore } from '../store'
import { Badge, Button, Card, Empty, soft, type Hue } from '../ui/kit'
import { Columns, Stacked } from '../ui/charts'
import { screensFor, useUi } from '../ui/Shell'
import { HK } from '../ui/status'
import { DayRecords, Records, type DayKind } from './DayRecords'

const icon = { bad: CircleAlert, warn: TriangleAlert, info: Info }
export default function Today() {
  useLang()
  const s = useStore()
  const bd = s.businessDate
  const list = useMemo(() => alerts(s), [s])
  const days = useMemo(() => dailyStats(s, addDays(bd, -14), 14), [s, bd])
  const paid = useMemo(() => { const m = new Map<string, number>(); for (const p of s.payments) m.set(p.refId, (m.get(p.refId) ?? 0) + p.amount); return m }, [s.payments])
  const house = inHouse(s)
  const arrive = s.stays.filter((x) => x.status === 'reserved' && x.checkIn <= bd).sort((a, b) => (a.eta || '99').localeCompare(b.eta || '99'))
  const leave = house.filter((x) => x.checkOut <= bd)
  const cap = openRooms(s) || 1
  const y = days.at(-1)!
  const got = sum(s.payments.filter((p) => p.date === bd && p.mode !== 'company'), (p) => p.amount)
  const g = (id: string) => s.guests.find((x) => x.id === id)
  const no = (id?: string) => s.rooms.find((r) => r.id === id)?.number
  const reqs = s.requests.filter((r) => r.status === 'new')
  const newBooking = useUi((u) => u.newBooking)
  const go = useGo(), user = me(), can = new Set(user ? screensFor(user.role, s.settings.access).map((n) => n.to) : [])
  const [look, setLook] = useState<null | 'free' | { kind: DayKind; date: string }>(null), free = useMemo(() => freeTonight(s), [s]), night = addDays(bd, -1)
  const full = Math.round((house.length / cap) * 100)
  const openFood = s.orders.filter((o) => o.status === 'open').length, dirty = s.rooms.filter((r) => ['dirty', 'cleaning', 'inspect'].includes(r.hk)).length
  // Each button needs the same permission as the screen it leads to.
  const jobs = ([
    { label: 'New booking', icon: CalendarPlus, hue: 'violet', at: '/calendar', go: () => newBooking() },

    { label: 'Find a guest or bill', icon: Search, hue: 'teal', at: '/bookings', go: () => useUi.setState({ search: true }) },
    { label: 'Food order', icon: UtensilsCrossed, hue: 'pink', at: '/pos', note: openFood ? `${openFood} open` : '', go: () => go('/pos') },
    { label: 'Clean rooms', icon: Sparkles, hue: 'teal', at: '/housekeeping', note: dirty ? `${dirty} to clean` : '', go: () => go('/housekeeping') },
    { label: 'Close the day', icon: MoonStar, hue: 'green', at: '/night-audit', go: () => go('/night-audit') },
  ] as { label: string; icon: LucideIcon; hue: Hue; at: string; note?: string; go: () => void }[]).filter((j) => can.has(j.at))
  return (
    <div className="mx-auto max-w-[1500px] p-4 pb-8 md:p-6">
      <section className="mb-5 rounded-3xl bg-linear-to-br from-nav via-nav-2 to-[#0c7f90] p-5 text-white md:p-6">
        <div className="grid items-end gap-x-10 gap-y-5 xl:grid-cols-[1fr_1.7fr]">
          <div><h1 className="text-[28px] leading-tight font-semibold">Hello, {user?.name.split(' ')[0]}</h1>
            <p className="mt-1 text-white/85">{`${arrive.length} arriving, ${leave.length} leaving, ${house.length} rooms occupied`}</p>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-white/20" aria-hidden><span className="bg-[#8fe3ee]" style={{ width: `${full}%` }} /></div>
            <p className="mt-1.5 flex justify-between text-[14px] text-white/85"><span>{`${house.length} of ${cap} rooms`}</span><b className="num text-white">{`${full}% full`}</b></p></div>
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">{([['Free to sell tonight', free.count, 'after checkouts', 'free'], ['Collected today', inr(got), '', { kind: 'paid', date: bd }], ['Average room rate', inr(Math.round(y.adr)), 'last night', { kind: 'sold', date: night }], ['Revenue per room', inr(Math.round(y.revpar)), 'last night', { kind: 'rooms', date: night }]] as [string, string | number, string, typeof look][]).map(([l, v, n, open]) =>
            <button key={l} type="button" onClick={() => setLook(open)} className="flex min-w-0 flex-col rounded-2xl bg-white/12 px-3 py-3 text-left transition-colors hover:bg-white/20"><span className="text-[14px] text-white/85">{l}</span><span className="mt-auto"><span className="num font-display text-[24px] leading-tight font-semibold">{v}</span><span className="flex min-h-5 items-center justify-between text-[13.5px] text-white/75">{n}<ArrowRight size={14} className="ml-auto" aria-hidden /></span></span></button>)}</div>
        </div>
      </section>
      {jobs.length > 0 && <section className="mb-6"><h2 className="mb-2.5 text-[17px] font-semibold">What do you want to do?</h2>
        <div className="grid grid-cols-3 gap-2.5 md:grid-cols-5 md:gap-3">{jobs.map((j) => <button key={j.label} onClick={j.go} className="flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface p-2.5 text-center transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-md active:translate-y-0">
          <span className={clsx('flex size-12 items-center justify-center rounded-2xl', soft[j.hue])}><j.icon size={24} aria-hidden /></span><span className="leading-tight font-semibold">{j.label}</span>{j.note && <span className="text-[13.5px] leading-tight text-mute">{j.note}</span>}</button>)}</div></section>}
      <div className="grid gap-5 xl:grid-cols-[1fr_1fr_300px] 2xl:grid-cols-[1fr_1fr_340px]">
        <Card title="Arriving" action={<span className="rounded-md bg-violet-soft px-2 font-medium text-violet">{arrive.length}</span>} pad={false}>
          {arrive.length ? <ul>{arrive.map((x) => { const room = s.rooms.find((q) => q.id === x.roomId); return (
            <li key={x.id} className="flex items-center gap-3 border-t border-line/70 px-4 py-2.5">
              <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg bg-violet-soft font-display text-[17px] font-semibold text-violet">{room?.number ?? <span className="text-mute">—</span>}</div>
              <div className="min-w-0 flex-1"><Link href={`/stay-desk/${x.id}`} className="font-medium hover:underline">{g(x.guestId)?.name}</Link>
                <div className="text-[13.5px] text-mute">{[x.eta && `at ${fmtClock(x.eta)}`, x.source, room && room.hk !== 'clean' && 'room not clean'].filter(Boolean).join(', ')}</div></div>
              <Link href={`/stay-desk/${x.id}?checkin=1`}><Button small kind="primary" tabIndex={-1}>Check in</Button></Link>
            </li>) })}</ul> : <Empty icon={LogIn} title="No one left to arrive" />}
        </Card>
        <Card title="Leaving" action={<span className="rounded-md bg-violet-soft px-2 font-medium text-violet">{leave.length}</span>} pad={false}>
          {leave.length ? <ul>{leave.map((x) => { const due = r2(stayBill(x, s.settings, bd).total - (paid.get(x.id) ?? 0)); return (
            <li key={x.id} className="flex items-center gap-3 border-t border-line/70 px-4 py-2.5">
              <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg bg-violet-soft font-display text-[17px] font-semibold text-violet">{no(x.roomId)}</div>
              <div className="min-w-0 flex-1"><Link href={`/stay-desk/${x.id}`} className="font-medium hover:underline">{g(x.guestId)?.name}</Link><div className="flex flex-wrap items-center gap-x-2.5 text-[14px]">{due > 0 ? <span className="num font-medium whitespace-nowrap text-bad">{inr(due)} due</span> : <Badge tone="ok">Paid</Badge>}<span className="whitespace-nowrap text-mute">{x.checkOut < bd ? `was due ${fmtDate(x.checkOut)}` : `since ${fmtDate(x.checkIn)}`}</span></div></div>
              <Link href={`/stay-desk/${x.id}`}><Button small tabIndex={-1}>Open bill</Button></Link>
            </li>) })}</ul> : <Empty icon={LogOut} title="No checkouts left today" />}
        </Card>
        <Card title="Needs attention" className="xl:row-span-2" pad={false}>
          <ul>
            {reqs.map((r) => <li key={r.id} className="border-t border-line/70 px-4 py-3"><div className="flex items-start justify-between gap-2"><div><div className="font-medium">Room {no(s.stays.find((x) => x.id === r.stayId)?.roomId)}: {r.text}</div><div className="text-[13.5px] text-mute">Guest asked {since(r.ts)}</div></div><Button small onClick={() => s.doneRequest(r.id)}>Done</Button></div></li>)}
            {list.map((a) => { const I = icon[a.tone]; return <li key={a.id}><Link href={a.to} className="group flex gap-3 border-t border-line/70 px-4 py-3 hover:bg-sunk/60"><I size={18} className={{ bad: 'text-bad', warn: 'text-warn', info: 'text-info' }[a.tone] + ' mt-0.5 shrink-0'} /><div className="min-w-0 flex-1"><div className="font-medium">{a.title}</div><div className="text-[13.5px] text-mute">{a.detail}</div></div><ArrowRight size={16} className="mt-1 shrink-0 text-mute opacity-0 group-hover:opacity-100" /></Link></li> })}
          </ul>
          {!list.length && !reqs.length && <Empty icon={CircleCheck} title="All clear">No unpaid balances, missing IDs or delays.</Empty>}
        </Card>
        <Card title="Revenue, last 14 days"><Stacked parts={['Rooms', 'Food', 'Services', 'Events']} data={days.map((d) => ({ key: d.date, label: fmtDate(d.date), values: [d.rooms, d.food, d.other, d.events] }))} fmt={inrShort} /></Card>
        <Card title="Rooms sold, last 14 days"><Columns max={100} data={days.map((d) => ({ key: d.date, label: fmtDate(d.date), title: `${fmtDay(d.date)} ${fmtDate(d.date)}, ${d.sold} rooms`, value: Math.round(d.occ * 100) }))} fmt={(n) => `${Math.round(n)}%`} /></Card>
      </div>
      {look === 'free' && <Records title="Free to sell tonight" note={free.waiting > 0 ? `${free.waiting} of these are needed for guests arriving without a room number.` : undefined} empty="Every room is taken tonight" onClose={() => setLook(null)}
        rows={[...free.rooms].sort((a, b) => a.number.localeCompare(b.number)).map((r) => ({ id: r.id, a: `Room ${r.number}`, b: <>{s.roomTypes.find((t) => t.id === r.typeId)?.name}, <span>{leave.some((x) => x.roomId === r.id) ? 'Leaves today' : HK[r.hk].label}</span></>, end: inr(rateFor(s, r.typeId, bd)), onClick: can.has('/calendar') ? () => { setLook(null); newBooking({ roomId: r.id }) } : undefined }))} />}
      {look && look !== 'free' && <DayRecords {...look} onClose={() => setLook(null)} />}
    </div>
  )
}
