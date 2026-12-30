import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { useGo } from '../hooks/nav'
import type { MealPlan, PayMode, Stay } from '../types'
import { mealOf, mealPerNight, paidFor, stayBill } from '../lib/billing'
import { averageRate, freeRooms, sellable, suggestRate } from '../lib/insights'
import { addDays, diffDays, inr, plural, r2 } from '../lib/util'
import { useStore } from '../store'
import { attempt, Badge, Button, Check, Field, Input, Modal, Note, Num, Select } from '../ui/kit'
import { DateInput, TimeInput } from '../ui/picker'
import { PAY } from '../ui/shared'

/** `stayId` opens a booking that already exists, to edit it. */
export interface BookingDraft { roomId?: string; roomTypeId?: string; checkIn?: string; guestId?: string; stayId?: string }

/** Picks a meal plan and its price for each person. Used for new bookings, edits and guests already staying. */
export function MealPick({ plan, adult, child, onChange }: { plan: string; adult: number; child: number; onChange: (p: { plan: string; adult: number; child: number }) => void }) {
  const plans = useStore((s) => s.mealPlans), now = plans.find((p) => p.id === plan)
  const pick = (id: string) => { const p = plans.find((x) => x.id === id); if (p) onChange({ plan: id, adult: p.adult, child: p.child }) }
  return <>
    <Field label="Meal plan" hint={now?.meals.length ? now.meals.join(', ') : undefined}><Select value={plan} onChange={pick} options={[...(now ? [] : [[plan, plan] as [string, string]]), ...plans.filter((p) => !p.off || p.id === plan).map((p: MealPlan): [string, string] => [p.id, p.name])]} /></Field>
    {(!!now?.meals.length || adult > 0 || child > 0) && <div className="grid grid-cols-2 gap-3"><Field label="Meals, each adult a night"><Num value={adult} onChange={(n) => onChange({ plan, adult: n, child })} /></Field><Field label="Meals, each child a night"><Num value={child} onChange={(n) => onChange({ plan, adult, child: n })} /></Field></div>}
  </>
}

/** The one form for every booking: made ahead, a guest standing at the desk, or a change to a booking that has not arrived. */
export function BookingDialog({ draft, onClose }: { draft: BookingDraft; onClose: () => void }) {
  const s = useStore()
  const go = useGo()
  const old = s.stays.find((x) => x.id === draft.stayId)
  const g0 = s.guests.find((g) => g.id === (old?.guestId ?? draft.guestId))
  const room0 = s.rooms.find((r) => r.id === draft.roomId)
  const inn = old?.checkIn ?? draft.checkIn ?? s.businessDate
  const type0 = old?.roomTypeId ?? room0?.typeId ?? draft.roomTypeId ?? s.roomTypes.find((t) => sellable(s, t.id, inn, addDays(inn, 1)) > 0)?.id ?? s.roomTypes[0].id
  const usual = (x: { roomTypeId: string; checkIn: string; checkOut: string; companyId: string }) => Math.round(averageRate(s, x.roomTypeId, x.checkIn, x.checkOut) * (1 - (s.companies.find((c) => c.id === x.companyId)?.discountPct ?? 0) / 100))
  const [f, setF] = useState(() => {
    const p = s.mealPlans.find((x) => x.id === 'EP' && !x.off) ?? s.mealPlans.find((x) => !x.off) ?? s.mealPlans[0], m = old ? mealOf(s, old) : p
    const x = {
      name: g0?.name ?? '', phone: g0?.phone ?? '', email: g0?.email ?? '', city: g0?.city ?? '', guestId: g0?.id as string | undefined, companyId: old?.companyId ?? '', roomTypeId: type0, roomId: old?.roomId ?? draft.roomId ?? '', rooms: 1,
      checkIn: inn, checkOut: old?.checkOut ?? addDays(inn, 1), adults: old?.adults ?? 2, children: old?.children ?? 0, rate: 0, plan: old?.plan ?? p?.id ?? 'EP', adult: m?.adult ?? 0, child: m?.child ?? 0,
      source: old?.source ?? 'Phone', notes: old?.notes ?? '', eta: old?.eta ?? '', advance: 0, advanceMode: 'upi' as PayMode, segment: old?.segment ?? '', ref: old?.ref ?? '', holdUntil: old?.holdUntil ?? '',
    }
    return { ...x, rate: old?.rate ?? usual(x) }
  })
  const [more, setMore] = useState(!!(old?.segment || old?.ref || old?.holdUntil))
  /** The rate follows the price list until someone types their own. A rate agreed earlier is never changed quietly. */
  const [own, setOwn] = useState(!!old && old.rate !== usual({ ...f, companyId: old.companyId ?? '' }))
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  /** For changes that move the price: room type, dates and company. */
  const move = (p: Partial<typeof f>) => setF((x) => { const n = { ...x, ...p }; return own || n.checkOut <= n.checkIn ? n : { ...n, rate: usual(n) } })
  const nights = diffDays(f.checkIn, f.checkOut)
  const valid = nights > 0
  const co = s.companies.find((c) => c.id === f.companyId), type = s.roomTypes.find((t) => t.id === f.roomTypeId)
  const matches = useMemo(() => {
    const d = f.phone.replace(/\D/g, '')
    return f.guestId ? [] : s.guests.filter((g) => (d.length >= 5 && g.phone.replace(/\D/g, '').includes(d)) || (f.name.trim().length >= 3 && g.name.toLowerCase().includes(f.name.trim().toLowerCase()))).slice(0, 3)
  }, [f.phone, f.name, f.guestId, s.guests])
  const hint = suggestRate(s, f.roomTypeId, f.checkIn), list = valid ? usual(f) : f.rate
  const rooms = valid ? freeRooms(s, f.roomTypeId, f.checkIn, f.checkOut, old?.id) : []
  const meal = { name: '', meals: [], adult: f.adult, child: f.child }, food = mealPerNight({ ...f, meal })
  const bill = stayBill({ ...f, meal, charges: [] } as unknown as Stay, s.settings, valid ? f.checkOut : undefined), total = r2(bill.total * f.rooms), tax = r2((bill.cgst + bill.sgst) * f.rooms)
  const known = s.guests.find((g) => g.id === f.guestId), paid = old ? paidFor(s, old.id) : 0
  const others = old?.groupId ? s.stays.filter((x) => x.groupId === old.groupId && x.id !== old.id && x.status === 'reserved').length : 0
  // While editing, typing corrects this guest's details. A new booking for a typed name is a new guest.
  const person = (p: Partial<typeof f>) => up(old && f.guestId === old.guestId ? p : { ...p, guestId: undefined })
  const first = old && old.checkIn < s.businessDate ? old.checkIn : s.businessDate

  const save = (thenCheckIn: boolean) => {
    const { adult, child, rooms: n, advance, advanceMode, ...x } = f, all = { ...x, meal: { adult, child }, companyId: f.companyId || undefined, roomId: f.roomId || undefined }
    if (old) { if (attempt(() => { s.editStay(old.id, all); return true }, 'Booking updated')) onClose(); return }
    const ids = attempt(() => s.createStay({ ...all, rooms: n, advance, advanceMode }), 'Booking saved')
    if (ids) { onClose(); go(`/stay-desk/${ids[0]}${thenCheckIn ? '?checkin=1' : ''}`) }
  }
  if (old && old.status !== 'reserved') return <Modal title="Edit booking" onClose={onClose}><p>This guest has already arrived. Open the booking to change the stay.</p></Modal>
  return (
    <Modal wide title={old ? `Edit booking ${old.no}` : 'New booking'} onClose={onClose} footer={
      <><div className="mr-auto self-center"><span className="num font-display text-xl font-semibold">{inr(total)}</span> <span className="text-mute">{valid ? `${plural(nights, 'night')}, includes ${inr(tax)} GST` : 'Choose valid dates'}</span>{paid > 0 && <span className="block text-[14px] text-mute">{`${inr(paid)} already paid`}</span>}</div>
        {!old && f.checkIn === s.businessDate && f.rooms === 1 && <Button disabled={!valid} onClick={() => save(true)}>Save and check in</Button>}
        <Button kind="primary" disabled={!valid} onClick={() => save(false)}>{old ? 'Save changes' : 'Save booking'}</Button></>}>
      {others > 0 && <div className="mb-4"><Note>{`This booking is part of a group. The other ${plural(others, 'room')} will not change.`}</Note></div>}
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Check-in"><DateInput min={first} value={f.checkIn} onChange={(v) => { if (v) move({ checkIn: v, checkOut: addDays(v, Math.max(1, nights)), roomId: old ? f.roomId : '' }) }} /></Field>
            <Field label="Checkout"><DateInput from={f.checkIn} min={addDays(f.checkIn, 1)} value={f.checkOut} onChange={(v) => v && move({ checkOut: v, roomId: old ? f.roomId : '' })} /></Field>
          </div>
          <div role="radiogroup" aria-label="Room type" className="grid gap-2">
            {s.roomTypes.map((t) => { const n = valid ? sellable(s, t.id, f.checkIn, f.checkOut, old?.id) : 0; const on = t.id === f.roomTypeId; return (
              <button key={t.id} role="radio" aria-checked={on} onClick={() => move({ roomTypeId: t.id, roomId: t.id === old?.roomTypeId ? old.roomId ?? '' : '' })} className={clsx('flex items-center justify-between rounded-lg border px-3 py-2 text-left', on ? 'border-brand bg-brand-soft' : 'border-line hover:bg-sunk')}>
                <span><span className="font-medium">{t.name}</span> <span className="text-mute">up to {t.maxAdults} adults</span></span>
                <span className="flex items-center gap-2"><span className="num">{inr(averageRate(s, t.id, f.checkIn, valid ? f.checkOut : addDays(f.checkIn, 1)))}</span><Badge tone={n > 2 ? 'ok' : n ? 'warn' : 'bad'}>{n ? `${n} left` : 'Full'}</Badge></span>
              </button>) })}
          </div>
          <div className={clsx('grid gap-3', old ? 'grid-cols-2' : 'grid-cols-3')}>
            {!old && <Field label="Rooms"><Num min={1} value={f.rooms} onChange={(n) => up({ rooms: Math.floor(n), roomId: n > 1 ? '' : f.roomId })} /></Field>}
            <Field label="Adults"><Num min={1} value={f.adults} onChange={(n) => up({ adults: Math.floor(n) })} /></Field>
            <Field label="Children"><Num value={f.children} onChange={(n) => up({ children: Math.floor(n) })} /></Field>
          </div>
          {type && f.adults > type.maxAdults && <Note tone="warn">{`${type.name} rooms are for up to ${type.maxAdults} adults. Plan an extra bed or a second room.`}</Note>}
          {f.rooms <= 1 && <Field label="Room number"><Select value={f.roomId} onChange={(v) => up({ roomId: v })} options={[['', 'Assign later'], ...(f.roomId && !rooms.some((r) => r.id === f.roomId) ? [[f.roomId, `${s.rooms.find((r) => r.id === f.roomId)?.number} (not free on these dates)`] as [string, string]] : []), ...rooms.map((r): [string, string] => [r.id, `${r.number}${r.hk === 'clean' ? '' : ' (not clean)'}`])]} /></Field>}
          <MealPick plan={f.plan} adult={f.adult} child={f.child} onChange={up} />
          {old && !old.meal && !!s.mealPlans.find((p) => p.id === old.plan)?.meals.length && f.plan === old.plan && !food && <Note>This booking was made at a room rate that already includes the meals.</Note>}
          <Field label="Rate per night, before GST" hint={f.rate !== list ? <>{`Usual price for these dates: ${inr(list)}.`} <button className="font-medium text-brand underline" onClick={() => { setOwn(false); up({ rate: list }) }}>Use it</button></> : <>Suggested {inr(hint.rate)}: {hint.why}. {hint.rate !== f.rate && <button className="font-medium text-brand underline" onClick={() => { setOwn(true); up({ rate: hint.rate }) }}>Use it</button>}</>}><Num value={f.rate} onChange={(n) => { setOwn(true); up({ rate: n }) }} /></Field>
          {valid && food > 0 && <dl className="num space-y-1 rounded-xl bg-sunk px-4 py-3 [&>div]:flex [&>div]:justify-between [&_dt]:text-mute"><div><dt>{`Room, ${plural(nights, 'night')}`}</dt><dd>{inr(r2(f.rate * nights * f.rooms))}</dd></div><div><dt>{`Meals, ${inr(food)} a night`}</dt><dd>{inr(r2(food * nights * f.rooms))}</dd></div><div><dt>GST</dt><dd>{inr(tax)}</dd></div></dl>}
        </div>
        <div className="space-y-3">
          <Field label="Phone"><Input type="tel" value={f.phone} onChange={(e) => person({ phone: e.target.value })} /></Field>
          <Field label="Guest name"><Input value={f.name} onChange={(e) => person({ name: e.target.value })} /></Field>
          {matches.length > 0 && <div className="rounded-lg bg-info-soft p-2 text-info">Stayed before?{matches.map((g) => <button key={g.id} className="mt-1 block w-full rounded-md bg-surface px-3 py-1.5 text-left text-ink hover:brightness-95" onClick={() => up({ guestId: g.id, name: g.name, phone: g.phone, email: g.email, city: g.city })}>{g.name} <span className="text-mute">{g.phone}, {g.city}</span></button>)}</div>}
          {known && <div className="flex flex-wrap items-center gap-2">{known.vip && <Badge tone="warn">VIP</Badge>}{known.blocked && <Badge tone="bad">Do not host</Badge>}<Badge tone="brand">{plural(s.stays.filter((x) => x.guestId === known.id && x.status === 'checkedout').length, 'past stay')}</Badge>{known.preferences && <Badge>Likes: {known.preferences}</Badge>}{old && f.guestId === old.guestId && <Button small kind="ghost" onClick={() => up({ guestId: undefined, name: '', phone: '', email: '', city: '' })}>Give to someone else</Button>}</div>}
          <div className="grid grid-cols-2 gap-3"><Field label="City"><Input value={f.city} onChange={(e) => up({ city: e.target.value })} /></Field><Field label="Email"><Input type="email" value={f.email} onChange={(e) => up({ email: e.target.value })} /></Field></div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Booked through"><Select value={f.source} onChange={(v) => up({ source: v })} options={s.settings.lists.sources.includes(f.source) ? s.settings.lists.sources : [f.source, ...s.settings.lists.sources]} /></Field>
            <Field label="Arrival time"><TimeInput optional value={f.eta} onChange={(v) => up({ eta: v })} /></Field>
          </div>
          <Field label="Company or agent" hint={co ? `${co.discountPct}% contract discount applied to the usual price` : undefined}><Select value={f.companyId} onChange={(v) => move({ companyId: v })} options={[['', 'None'], ...s.companies.map((c): [string, string] => [c.id, c.name])]} /></Field>
          {!old && <div className="grid grid-cols-2 gap-3"><Field label="Advance received"><Num value={f.advance} onChange={(n) => up({ advance: n })} /></Field><Field label="Paid by"><Select value={f.advanceMode} onChange={(v) => up({ advanceMode: v as PayMode })} options={PAY.filter((p) => p[0] !== 'company' && !s.settings.payOff.includes(p[0]))} /></Field></div>}
          <Field label="Notes"><textarea className="field" rows={2} value={f.notes} onChange={(e) => up({ notes: e.target.value })} /></Field>
          {more ? <><div className="grid grid-cols-2 gap-3"><Field label="Guest type"><Select value={f.segment} onChange={(v) => up({ segment: v })} options={[['', 'Not set'], ...s.settings.lists.segments]} /></Field><Field label="Their booking no."><Input placeholder="From the travel site" value={f.ref} onChange={(e) => up({ ref: e.target.value })} /></Field></div>
            {paid <= 0 && <><Check label="Hold only, not confirmed yet" checked={!!f.holdUntil} onChange={(on) => up({ holdUntil: on ? s.businessDate : '' })} />{f.holdUntil && <Field label="Hold until" hint={f.advance > 0 ? 'An advance confirms the booking, so it will not be on hold.' : 'If nobody confirms it, the room is released that night.'}><DateInput min={s.businessDate} max={f.checkIn} value={f.holdUntil} onChange={(v) => v && up({ holdUntil: v })} /></Field>}</>}</>
            : <Button small onClick={() => setMore(true)}>More: guest type, hold, their booking no.</Button>}
        </div>
      </div>
    </Modal>
  )
}
