'use client'
import clsx from 'clsx'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import { useGo } from '../hooks/nav'
import { useLang } from '../i18n'
import type { Stay } from '../types'
import { bookedOn, offSale, openRooms } from '../lib/insights'
import { addDays, dateRange, diffDays, fmtDate, fmtDateY, fmtDay, weekday } from '../lib/util'
import { useStore } from '../store'
import { attempt, Button, Page } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { useUi } from '../ui/Shell'

const W = 74, H = 40
export default function Calendar() {
  useLang()
  const s = useStore()
  const go = useGo()
  const newBooking = useUi((u) => u.newBooking)
  const bd = s.businessDate
  const [from, setFrom] = useState(addDays(bd, -2))
  const [n, setN] = useState(14)
  const drag = useRef<{ id: string; off: number } | null>(null)
  const [over, setOver] = useState('')
  const days = dateRange(from, n), to = addDays(from, n)
  const show = s.stays.filter((x) => ['reserved', 'checkedin', 'checkedout'].includes(x.status) && x.checkIn < to && x.checkOut > from)
  const loose = show.filter((x) => !x.roomId)
  // Pack bookings without a room into as few rows as possible.
  const lanes: Stay[][] = []
  for (const x of [...loose].sort((a, b) => a.checkIn.localeCompare(b.checkIn))) (lanes.find((l) => l.at(-1)!.checkOut <= x.checkIn) ?? lanes[lanes.push([]) - 1]).push(x)
  const name = (x: Stay) => s.guests.find((g) => g.id === x.guestId)?.name ?? ''

  const bar = (x: Stay, top = 4) => {
    const a = diffDays(from, x.checkIn), b = diffDays(from, x.checkOut)
    const left = Math.max(0, a + 0.5) * W, right = Math.min(n, b + 0.5) * W
    if (right - left < 8) return null
    const live = x.status !== 'checkedout'
    return (
      <button key={x.id} draggable={live} title={`${name(x)}, ${fmtDate(x.checkIn)} to ${fmtDate(x.checkOut)}, ${x.source}`}
        onDragStart={(e) => { drag.current = { id: x.id, off: Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left + left - (a + 0.5) * W) / W) }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', x.id) }}
        onDragEnd={() => { drag.current = null; setOver('') }}
        onClick={(e) => { e.stopPropagation(); go(`/stay-desk/${x.id}`) }}
        className={clsx('absolute z-[1] truncate rounded-md px-2 text-left text-[13.5px] font-medium', live && 'cursor-grab active:cursor-grabbing',
          x.status === 'checkedin' ? (x.checkOut <= bd ? 'border border-violet/40 bg-violet-soft text-violet' : 'bg-[#2f66c4] text-white') : x.status === 'reserved' ? 'border border-blue/45 bg-blue-soft text-blue' : 'bg-line/60 text-mute', a + 0.5 < 0 && 'rounded-l-none', b + 0.5 > n && 'rounded-r-none')}
        style={{ left: left + 1, width: right - left - 3, top, height: H - 9 }}>{name(x)}</button>
    )
  }
  const drop = (roomId: string, e: React.DragEvent) => {
    e.preventDefault(); setOver('')
    const d = drag.current, x = s.stays.find((q) => q.id === d?.id)
    if (!d || !x) return
    const day = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / W - 0.5) - d.off
    const date = x.status === 'checkedin' ? x.checkIn : addDays(from, day)
    if (x.roomId === roomId && date === x.checkIn) return
    attempt(() => s.moveStay(x.id, roomId, date), `Moved to room ${s.rooms.find((r) => r.id === roomId)?.number}`)
  }
  const label = 'sticky left-0 z-[2] w-32 shrink-0 border-r border-line bg-surface px-3'
  return (
    <Page title="Calendar" sub="Drag a booking to another room or date. Tap an empty day to book it." actions={<>
      <Button icon={ChevronLeft} aria-label="Earlier" onClick={() => setFrom(addDays(from, -7))} /><Button onClick={() => setFrom(addDays(bd, -2))}>Today</Button><Button icon={ChevronRight} aria-label="Later" onClick={() => setFrom(addDays(from, 7))} />
      <DateInput aria-label="Go to date" className="!w-44" value={from} onChange={(v) => v && setFrom(v)} />
      <Button onClick={() => setN(n === 14 ? 30 : 14)}>{n === 14 ? 'Show 30 days' : 'Show 14 days'}</Button></>}>
      <div className="mb-3 flex flex-wrap gap-4 text-[14px] text-mute"><span className="flex items-center gap-2"><i className="size-3 rounded bg-[#2f66c4]" />Staying</span><span className="flex items-center gap-2"><i className="size-3 rounded border border-violet/40 bg-violet-soft" />Leaves today</span><span className="flex items-center gap-2"><i className="size-3 rounded border border-blue/45 bg-blue-soft" />Booked</span><span className="flex items-center gap-2"><i className="size-3 rounded bg-line" />Checked out</span><span className="flex items-center gap-2"><i className="size-3 rounded border border-dashed border-mute bg-sunk" />Off sale</span><span>{fmtDateY(from)} to {fmtDateY(addDays(to, -1))}</span></div>
      <div className="max-h-[calc(100dvh-250px)] min-h-80 overflow-auto rounded-xl border border-line bg-surface">
        <div style={{ width: 128 + n * W }}>
          <div className="sticky top-0 z-[3] flex border-b border-line bg-surface"><div className={clsx(label, 'flex items-center font-medium text-mute')}>Room</div>
            {days.map((d) => { const occ = Math.min(1, bookedOn(s, null, d) / (openRooms(s, d) || 1)); return <div key={d} style={{ width: W }} className={clsx('shrink-0 border-r border-line/60 py-1.5 text-center', d === bd && 'bg-brand-soft', [0, 6].includes(weekday(d)) && d !== bd && 'bg-sunk/60')}><div className="text-xs text-mute">{fmtDay(d)}</div><div className="font-medium">{fmtDate(d)}</div>{d >= bd && <div className={clsx('num text-xs', occ > 0.85 ? 'font-semibold text-bad' : 'text-mute')}>{Math.round(occ * 100)}% full</div>}</div> })}
          </div>
          {loose.length > 0 && <div className="flex border-b border-line bg-pink-soft/50"><div className={clsx(label, 'py-2 text-[14px] font-medium text-pink')}>No room yet ({loose.length})</div><div className="relative" style={{ width: n * W, height: lanes.length * H }}>{lanes.flatMap((l, i) => l.map((x) => bar(x, i * H + 4)))}</div></div>}
          {s.roomTypes.map((t) => <div key={t.id}>
            <div className="flex border-b border-line bg-sunk"><div className="sticky left-0 px-3 py-1 text-[14px] font-semibold">{t.name}</div></div>
            {s.rooms.filter((r) => r.typeId === t.id).map((r) => (
              <div key={r.id} className="flex border-b border-line/60" style={{ height: H }}>
                <div className={clsx(label, 'flex items-center justify-between font-display font-semibold')}>{r.number}{r.hk === 'blocked' && <span className="font-sans text-xs font-medium text-mute">Off sale</span>}</div>
                <div className={clsx('relative cursor-cell', over === r.id && 'bg-brand-soft/70', r.hk === 'blocked' && 'bg-sunk')} style={{ width: n * W, backgroundImage: `repeating-linear-gradient(to right, transparent 0 ${W - 1}px, color-mix(in srgb, var(--line) 60%, transparent) ${W - 1}px ${W}px)` }}
                  onDragOver={(e) => { e.preventDefault(); if (over !== r.id) setOver(r.id) }} onDrop={(e) => drop(r.id, e)}
                  onClick={(e) => { const d = addDays(from, Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / W)); if (d >= bd && !offSale(s, r, d)) newBooking({ roomId: r.id, checkIn: d }) }}>
                  {s.blocks.filter((b) => b.roomId === r.id && b.from < to && b.to > from).map((b) => { const l = Math.max(0, diffDays(from, b.from) + 0.5) * W, rt = Math.min(n, diffDays(from, b.to) + 0.5) * W; return rt - l > 8 && <span key={b.id} title={b.reason} className="absolute truncate rounded-md border border-dashed border-mute/60 bg-sunk px-2 text-[13.5px] leading-[29px] font-medium text-mute" style={{ left: l + 1, width: rt - l - 3, top: 4, height: H - 9 }} onClick={(e) => e.stopPropagation()}>{b.reason}</span> })}
                  {show.filter((x) => x.roomId === r.id).map((x) => bar(x))}
                </div>
              </div>))}
          </div>)}
        </div>
      </div>
    </Page>
  )
}
