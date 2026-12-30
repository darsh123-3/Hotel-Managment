'use client'
import { Ban, BedDouble, CalendarCheck, CalendarRange, ClipboardList, DoorOpen, FileText, History, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useGo, useQuery } from '../hooks/nav'
import { useLang } from '../i18n'
import { nightsOf } from '../lib/billing'
import type { Stay } from '../types'
import { regCardPdf } from '../lib/regcard'
import { fmtDate, inr } from '../lib/util'
import { useStore } from '../store'
import { Badge, Button, Card, Empty, FilterTiles, Page, SearchInput } from '../ui/kit'
import { StayBadge } from '../ui/shared'
import { useUi } from '../ui/Shell'

type K = 'upcoming' | 'arriving' | 'staying' | 'leaving' | 'past' | 'cancelled'
export default function Bookings() {
  useLang()
  const s = useStore()
  const go = useGo()
  const bd = s.businessDate
  const is: Record<K, (x: Stay) => boolean> = {
    upcoming: (x) => x.status === 'reserved', arriving: (x) => x.status === 'reserved' && x.checkIn <= bd, staying: (x) => x.status === 'checkedin',
    leaving: (x) => x.status === 'checkedin' && x.checkOut <= bd, past: (x) => x.status === 'checkedout', cancelled: (x) => x.status === 'cancelled' || x.status === 'noshow',
  }
  const [qs, setQs] = useQuery(), k = (Object.hasOwn(is, qs.get('show') ?? '') ? qs.get('show') : 'upcoming') as K
  const [q, setQ] = useState('')
  const rows = useMemo(() => {
    const t = q.toLowerCase()
    return s.stays.filter(is[k]).map((x) => ({ x, g: s.guests.find((g) => g.id === x.guestId)!, room: s.rooms.find((r) => r.id === x.roomId)?.number }))
      .filter(({ x, g, room }) => !t || [g?.name, g?.phone, x.no, x.source, room].some((v) => v?.toLowerCase().includes(t)))
      .sort((a, b) => (k === 'past' || k === 'cancelled' ? b.x.checkOut.localeCompare(a.x.checkOut) : a.x.checkIn.localeCompare(b.x.checkIn)))
  }, [s, k, q]) // eslint-disable-line react-hooks/exhaustive-deps
  const tile = (key: K, label: string, icon: typeof Ban, tint: string, ring: string) => ({ key, label, icon, tint, ring, count: s.stays.filter(is[key]).length })
  const ahead = k === 'upcoming' || k === 'arriving'
  return (
    <Page title="Bookings" actions={<Button icon={FileText} onClick={() => void regCardPdf(s).then((b) => open(URL.createObjectURL(b), '_blank'))}>Blank registration card</Button>}>
      <div className="mb-4"><FilterTiles label="Show bookings" value={k} onChange={(v) => setQs({ show: v })} items={[
        tile('upcoming', 'Upcoming', CalendarRange, 'bg-violet-soft text-violet', 'border-violet'), tile('arriving', 'Arriving today', CalendarCheck, 'bg-violet-soft text-violet', 'border-violet'), tile('staying', 'Staying now', BedDouble, 'bg-blue-soft text-blue', 'border-blue'),
        tile('leaving', 'Leaving today', DoorOpen, 'bg-amber-soft text-amber', 'border-amber'), tile('past', 'Past', History, 'bg-sunk text-ink', 'border-ink/60'), tile('cancelled', 'Cancelled and no-show', Ban, 'bg-sunk text-mute', 'border-mute')]} /></div>
      <SearchInput className="mb-4 sm:w-80" label="Filter by name, phone, room" value={q} onChange={setQ} />
      <Card pad={false}>
        {rows.length ? <table className="tbl stack"><thead><tr><th>Guest</th><th>Room</th><th>Dates</th><th>Booked through</th><th className="r">Rate</th><th>Status</th>{ahead && <th />}</tr></thead>
          <tbody>{rows.slice(0, 150).map(({ x, g, room }) => (
            <tr key={x.id} className="cursor-pointer hover:bg-sunk/60" onClick={() => go(`/stay-desk/${x.id}`)}>
              <td><a href={`/stay-desk/${x.id}`} onClick={(e) => e.preventDefault()} className="font-medium">{g?.name}</a>{g?.vip && <> <Badge tone="warn">VIP</Badge></>}<div className="text-[14px] text-mute">{x.no}{x.groupId && ', group'}{x.preCheckin && ', checked in online'}</div></td>
              <td>{room ?? <span className="text-warn">Not assigned</span>}<div className="text-[14px] text-mute">{s.roomTypes.find((t) => t.id === x.roomTypeId)?.name}</div></td>
              <td className="whitespace-nowrap">{fmtDate(x.checkIn)} to {fmtDate(x.checkOut)}<div className="text-[14px] text-mute">{nightsOf(x)} night{nightsOf(x) > 1 && 's'}</div></td>
              <td>{x.source}</td><td className="r">{inr(x.rate)}</td>
              <td>{x.status === 'reserved' && x.holdUntil ? <Badge tone="warn">{`On hold until ${fmtDate(x.holdUntil)}`}</Badge> : <StayBadge s={x.status} />}{k === 'cancelled' && <div className="text-[13.5px] text-mute">{x.cancelReason}</div>}</td>
              {ahead && <td className="r"><Button small icon={Pencil} aria-label={`Edit booking for ${g?.name}`} onClick={(e) => { e.stopPropagation(); useUi.getState().newBooking({ stayId: x.id }) }}>Edit</Button></td>}
            </tr>))}</tbody></table> : <Empty icon={ClipboardList} title="No bookings here">Use New booking at the top to add one.</Empty>}
      </Card>
      {rows.length > 150 && <p className="mt-3 text-mute">Showing the first 150 of {rows.length}. Filter to narrow down.</p>}
    </Page>
  )
}
