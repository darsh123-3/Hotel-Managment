import type { Data, ISODate, Room, Stay } from '../types'
import { addDays, dateRange, diffDays, fmtClock, fmtDate, inr, r2, sum, weekday } from './util'
import { chargeNet, paidFor, stayBill } from './billing'

export const holdsRoom = (s: Stay) => s.status === 'reserved' || s.status === 'checkedin'
export const inHouse = (d: Data) => d.stays.filter((s) => s.status === 'checkedin')
/** A guest who has not left still occupies the room tonight, even past the booked checkout date. */
export const effectiveOut = (s: Stay, bd: ISODate) => (s.status === 'checkedin' && s.checkOut <= bd ? addDays(bd, 1) : s.checkOut)
const overlaps = (s: Stay, from: ISODate, to: ISODate) => s.checkIn < to && s.checkOut > from

/** A planned block, such as painting, that overlaps these nights. */
export const blockOn = (d: Data, roomId: string, from: ISODate, to: ISODate) => d.blocks.find((b) => b.roomId === roomId && b.from < to && b.to > from)
export function roomConflict(d: Data, roomId: string, from: ISODate, to: ISODate, exceptId?: string) {
  return d.stays.find((s) => s.id !== exceptId && s.roomId === roomId && holdsRoom(s) && overlaps(s, from, to))
}
export const freeRooms = (d: Data, typeId: string | null, from: ISODate, to: ISODate, exceptId?: string) =>
  d.rooms.filter((r) => (!typeId || r.typeId === typeId) && r.hk !== 'blocked' && !blockOn(d, r.id, from, to) && !roomConflict(d, r.id, from, to, exceptId))

/** Why a room cannot be sold tonight, if it cannot. `until` is empty when nobody has said when it comes back. */
export function offSale(d: Data, r: Room, night = d.businessDate): { reason: string; until?: ISODate } | undefined {
  if (r.hk === 'blocked') return { reason: r.hkNote || 'Out of service' }
  const b = blockOn(d, r.id, night, addDays(night, 1))
  return b && { reason: b.reason, until: b.to }
}
/** Rooms that can be used on a night. Every screen that shows "x% full" divides by this. */
export const openRooms = (d: Data, night = d.businessDate) => d.rooms.filter((r) => !offSale(d, r, night)).length

/** Rooms of a type left on the busiest of these nights. Below zero means more bookings than rooms. */
export function spare(d: Data, typeId: string, nights: ISODate[], exceptId?: string) {
  const rooms = d.rooms.filter((r) => r.typeId === typeId)
  return Math.min(Infinity, ...nights.map((n) => rooms.filter((r) => !offSale(d, r, n)).length - bookedOn(d, typeId, n, exceptId)))
}
/** Bookings that have to leave a room when it goes off sale, and a free room of the same type for each, if there is one. */
export function displaced(d: Data, roomId: string, from: ISODate, to?: ISODate) {
  const hit = d.stays.filter((s) => s.roomId === roomId && s.status === 'reserved' && (!to || s.checkIn < to) && s.checkOut > from).sort((a, b) => a.checkIn.localeCompare(b.checkIn))
  const out: { stay: Stay; to?: Room }[] = []
  for (const stay of hit) out.push({ stay, to: freeRooms(d, stay.roomTypeId, stay.checkIn, stay.checkOut, stay.id).find((r) => r.id !== roomId && !out.some((o) => o.to?.id === r.id && overlaps(o.stay, stay.checkIn, stay.checkOut))) })
  return out
}

/** Rooms of a type still sellable on every night, counting bookings that have no room number yet. */
export function sellable(d: Data, typeId: string, from: ISODate, to: ISODate, exceptId?: string) {
  const nights = dateRange(from, Math.max(1, diffDays(from, to)))
  return nights.some((n) => d.rates[`${typeId}|${n}`]?.closed) ? 0 : Math.max(0, spare(d, typeId, nights, exceptId))
}
export const bookedOn = (d: Data, typeId: string | null, night: ISODate, exceptId?: string) =>
  d.stays.filter((s) => s.id !== exceptId && holdsRoom(s) && s.checkIn <= night && s.checkOut > night && (!typeId || typeOfStay(d, s) === typeId)).length
const typeOfStay = (d: Data, s: Stay) => (s.roomId && d.rooms.find((r) => r.id === s.roomId)?.typeId) || s.roomTypeId

export const rateFor = (d: Data, typeId: string, date: ISODate) => d.rates[`${typeId}|${date}`]?.rate ?? d.roomTypes.find((t) => t.id === typeId)?.rate ?? 0
/** One nightly rate for a stay, averaged so the total equals the prices set for each night. */
export function averageRate(d: Data, typeId: string, from: ISODate, to: ISODate) {
  const n = Math.max(1, diffDays(from, to))
  return Math.round(sum(dateRange(from, n), (x) => rateFor(d, typeId, x)) / n)
}

/** Transparent rule-based price hint. Staff see the reason and decide. */
export function suggestRate(d: Data, typeId: string, date: ISODate) {
  const base = d.roomTypes.find((t) => t.id === typeId)!.rate
  const total = d.rooms.filter((r) => r.typeId === typeId && !offSale(d, r, date)).length || 1
  const occ = bookedOn(d, typeId, date) / total
  const lead = diffDays(d.businessDate, date)
  const weekend = [5, 6].includes(weekday(date))
  let pct = 0
  const why: string[] = []
  if (occ >= 0.85) { pct += 20; why.push('almost full') } else if (occ >= 0.65) { pct += 10; why.push('filling fast') } else if (occ < 0.3 && lead <= 3) { pct -= 12; why.push('empty and close') }
  if (weekend) { pct += 8; why.push('weekend') }
  return { rate: Math.round((base * (1 + pct / 100)) / 50) * 50, pct, why: why.join(', ') || 'normal demand', occ }
}

/** Whom or what a payment was for, in words. */
export function paidBy(d: Data, refId: string) {
  const st = d.stays.find((x) => x.id === refId)
  if (st) return `${d.guests.find((g) => g.id === st.guestId)?.name}, ${st.no}`
  return d.orders.find((o) => o.id === refId)?.no ?? d.events.find((e) => e.id === refId)?.title ?? d.companies.find((c) => c.id === refId)?.name ?? (d.creditNotes.some((c) => c.id === refId) ? 'Credit note' : 'Counter sale')
}
/** Rooms nobody will sleep in tonight as things stand, and arrivals that still need one of them. */
export function freeTonight(d: Data) {
  const bd = d.businessDate, taken = new Set(d.stays.filter((x) => (x.status === 'checkedin' && x.checkOut > bd) || (x.status === 'reserved' && x.checkIn <= bd)).map((x) => x.roomId))
  const rooms = d.rooms.filter((r) => !taken.has(r.id) && !offSale(d, r)), waiting = d.stays.filter((x) => x.status === 'reserved' && x.checkIn <= bd && !x.roomId).length
  return { rooms, waiting, count: Math.max(0, rooms.length - waiting) }
}

export interface Alert { id: string; tone: 'bad' | 'warn' | 'info'; title: string; detail: string; to: string }
/** Money and service leaks worth a look right now. */
export function alerts(d: Data): Alert[] {
  const out: Alert[] = []
  const bd = d.businessDate
  const room = (id?: string) => d.rooms.find((r) => r.id === id)?.number ?? 'unassigned'
  const guest = (id: string) => d.guests.find((g) => g.id === id)
  const house = inHouse(d)
  const occupied = new Set(house.map((s) => s.roomId))

  for (const s of house) {
    if (s.checkOut < bd) out.push({ id: 'over' + s.id, tone: 'bad', title: `Room ${room(s.roomId)} has overstayed`, detail: `${guest(s.guestId)?.name} was due out ${fmtDate(s.checkOut)}. Extend or check out.`, to: `/stay-desk/${s.id}` })
    const due = stayBill(s, d.settings).total - paidFor(d, s.id)
    if (due > d.settings.creditLimit) out.push({ id: 'due' + s.id, tone: 'warn', title: `Room ${room(s.roomId)} owes ${inr(due)}`, detail: `Over the ${inr(d.settings.creditLimit)} limit. Ask for a part payment.`, to: `/stay-desk/${s.id}` })
    if (!guest(s.guestId)?.idNumber) out.push({ id: 'id' + s.id, tone: 'warn', title: `No ID on file for room ${room(s.roomId)}`, detail: `${guest(s.guestId)?.name} is staying without ID proof recorded.`, to: `/stay-desk/${s.id}` })
  }
  for (const s of d.stays) if (s.status === 'reserved' && s.checkIn === bd) {
    const r = d.rooms.find((x) => x.id === s.roomId)
    if (!r) out.push({ id: 'noroom' + s.id, tone: 'warn', title: `${guest(s.guestId)?.name} arrives today and has no room yet`, detail: `Booking ${s.no}. Choose a room before they come.`, to: `/stay-desk/${s.id}` })
    if (r && r.hk !== 'clean' && !occupied.has(r.id)) out.push({ id: 'dirty' + s.id, tone: 'warn', title: `Room ${r.number} is not ready for arrival`, detail: `${guest(s.guestId)?.name}${s.eta ? ` expected at ${fmtClock(s.eta)}` : ' arrives today'}.`, to: '/housekeeping' })
  }
  for (const t of d.roomTypes) {
    const night = dateRange(bd, 14).find((n) => spare(d, t.id, [n]) < 0)
    if (night) out.push({ id: 'over' + t.id, tone: 'bad', title: `${t.name} is overbooked on ${fmtDate(night)}`, detail: 'There are more bookings than rooms. Move a booking to another room type.', to: '/calendar' })
  }
  const asks = d.requisitions.filter((r) => r.status === 'open')
  if (asks.length) out.push({ id: 'asks', tone: 'info', title: `${asks.length} stock request${asks.length > 1 ? 's' : ''} waiting`, detail: asks.slice(0, 3).map((r) => `${r.no}, ${r.by}`).join(', '), to: '/stock?tab=requests' })
  for (const o of d.orders) if (o.status === 'open' && Date.now() - o.openedAt > 3 * 36e5)
    out.push({ id: 'ord' + o.id, tone: 'warn', title: `Order ${o.no} open for over 3 hours`, detail: 'Bill it or post it to the room.', to: '/pos' })
  for (const s of d.stays) {
    if (s.status === 'reserved' && s.holdUntil && s.holdUntil <= bd) out.push({ id: 'hold' + s.id, tone: 'warn', title: `Booking ${s.no} is on hold until today`, detail: `Confirm it with ${guest(s.guestId)?.name}, or it is released at night audit.`, to: `/stay-desk/${s.id}` })
    if (s.feedback && s.feedback.stars < d.settings.feedback.alertBelow && Date.now() - s.feedback.ts < 3 * 864e5) out.push({ id: 'fb' + s.id, tone: 'bad', title: `${guest(s.guestId)?.name} gave ${s.feedback.stars} of 5`, detail: s.feedback.text || 'Call the guest and put it right.', to: `/stay-desk/${s.id}` })
  }
  const old = d.stock.filter((i) => i.batches?.some((b) => b.expiry <= addDays(bd, 1)))
  if (old.length) out.push({ id: 'expiry', tone: 'warn', title: `${old.length} stock item${old.length > 1 ? 's' : ''} about to expire`, detail: old.slice(0, 3).map((i) => i.name).join(', '), to: '/stock?show=expiring' })
  const low = d.stock.filter((i) => i.qty <= i.min)
  if (low.length) out.push({ id: 'stock', tone: 'info', title: `${low.length} stock item${low.length > 1 ? 's' : ''} running low`, detail: low.slice(0, 3).map((i) => i.name).join(', '), to: '/stock?show=low' })
  const rank = { bad: 0, warn: 1, info: 2 }
  return out.sort((a, b) => rank[a.tone] - rank[b.tone])
}

export interface DayStats { date: ISODate; rooms: number; food: number; other: number; events: number; total: number; sold: number; occ: number; adr: number; revpar: number }
/** Net revenue (before GST) by business date. */
export function dailyStats(d: Data, from: ISODate, n: number): DayStats[] {
  const days = dateRange(from, n)
  const m = new Map(days.map((x) => [x, { date: x, rooms: 0, food: 0, other: 0, events: 0, sold: 0 }]))
  for (const s of d.stays) for (const c of s.charges) {
    const row = m.get(c.date)
    if (!row || c.voided) continue
    const v = chargeNet(c)
    if (c.kind === 'room') { row.rooms += v; row.sold += c.qty } else if (c.kind === 'food') row.food += v
    else row.other += v
  }
  for (const i of d.invoices) {
    const row = m.get(i.date)
    if (!row) continue
    if (i.kind === 'order') row.food += i.taxable
    if (i.kind === 'event') row.events += i.taxable
    if (i.kind === 'sale') row.other += i.taxable
  }
  const cap = d.rooms.length || 1
  return days.map((x) => {
    const r = m.get(x)!
    return { ...r, rooms: r2(r.rooms), food: r2(r.food), total: r2(r.rooms + r.food + r.other + r.events), occ: r.sold / cap, adr: r.sold ? r.rooms / r.sold : 0, revpar: r.rooms / cap }
  })
}

export const companyDue = (d: Data, id: string) =>
  r2(sum(d.payments.filter((p) => p.mode === 'company' && d.stays.find((s) => s.id === p.refId)?.companyId === id), (p) => p.amount) - paidFor(d, id))
