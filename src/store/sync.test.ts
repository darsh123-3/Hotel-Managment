import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('idb-keyval', () => { const m = new Map(); return { get: async (k: string) => m.get(k), set: async (k: string, v: unknown) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } })
import { alerts, displaced, offSale, openRooms, roomConflict, spare } from '../lib/insights'
import { addDays, dateRange, fmtClock } from '../lib/util'
import type { StockItem } from '../types'
import { useStore, type NewStay } from './index'

const S = () => useStore.getState(), bd = () => S().businessDate, day = (n: number) => addDays(bd(), n)
const book = (p: Partial<NewStay> = {}) => S().createStay({ name: 'Test Guest', phone: '10000 90000', roomTypeId: 'rt1', roomId: 'r101', rooms: 1, checkIn: bd(), checkOut: day(2), adults: 1, children: 0, rate: 2200, plan: 'EP', source: 'Phone', notes: '', eta: '', advance: 0, advanceMode: 'cash', ...p })[0]
const arrive = (p: Partial<NewStay> = {}) => { const id = book(p); S().checkIn(id, { roomId: p.roomId ?? 'r101', idType: 'Aadhaar', idNumber: '1234 5678 9012', nationality: 'India', city: 'Pune' }); return id }
const stay = (id: string) => S().stays.find((s) => s.id === id)!, room = (id = 'r101') => S().rooms.find((r) => r.id === id)!
const ofType = (t: string) => S().rooms.filter((r) => r.typeId === t)
beforeEach(() => { S().resetDemo(); S().startClean() })

describe('rooms off sale', () => {
  it('nobody can be booked, moved or checked in on those dates, but the days around them stay open', () => {
    S().addBlock({ roomId: 'r101', from: day(2), to: day(4), reason: 'Painting' })
    expect(() => book({ checkIn: day(1), checkOut: day(3) })).toThrow(/off sale/)
    const id = book({ checkIn: day(4), checkOut: day(5) })
    expect(() => S().moveStay(id, 'r101', day(3))).toThrow(/off sale/)
    expect(() => book({ checkIn: bd(), checkOut: day(2), phone: '10000 90001' })).not.toThrow()
    expect(offSale(S(), room(), day(2))).toMatchObject({ reason: 'Painting', until: day(4) })
    expect(offSale(S(), room(), day(4))).toBeUndefined()
  })
  it('a guest cannot extend into them', () => {
    const id = arrive()
    S().addBlock({ roomId: 'r101', from: day(2), to: day(3), reason: 'Repair' })
    expect(() => S().updateStay(id, { checkOut: day(3) })).toThrow(/off sale/)
  })
  it('is refused while a guest is staying', () => {
    arrive()
    expect(() => S().addBlock({ roomId: 'r101', from: day(1), to: day(3), reason: 'x' })).toThrow(/is staying/)
    expect(() => S().setHk('r101', 'blocked', 'x')).toThrow(/staying/)
  })
  it('moves later bookings to another room of the same type', () => {
    const id = book({ checkIn: day(3), checkOut: day(5) })
    expect(displaced(S(), 'r101', day(2), day(4))).toHaveLength(1)
    S().addBlock({ roomId: 'r101', from: day(2), to: day(4), reason: 'x' })
    expect(stay(id).roomId).not.toBe('r101')
    expect(room(stay(id).roomId).typeId).toBe('rt1')
  })
  it('keeps the booking and warns when there is no other room', () => {
    const ids = ofType('rt4').map((r, i) => book({ roomTypeId: 'rt4', roomId: r.id, phone: `10000 9100${i}`, checkIn: day(3), checkOut: day(4) }))
    S().setHk(ofType('rt4')[0].id, 'blocked', 'Leak')
    expect(stay(ids[0])).toMatchObject({ status: 'reserved', roomId: undefined })
    expect(spare(S(), 'rt4', [day(3)])).toBe(-1)
    expect(alerts(S()).some((a) => a.id === 'overrt4')).toBe(true)
  })
  it('every screen counts the same open rooms', () => {
    const n = openRooms(S())
    S().addBlock({ roomId: 'r101', from: bd(), to: day(1), reason: 'x' })
    expect(openRooms(S())).toBe(n - 1)
    expect(openRooms(S(), day(1))).toBe(n)
  })
})

describe('bookings without a room number', () => {
  it('cannot be extended past the last free room', () => {
    const n = ofType('rt4').length
    book({ roomTypeId: 'rt4', roomId: undefined, rooms: n, checkIn: day(2), checkOut: day(3) })
    const id = book({ roomTypeId: 'rt4', roomId: undefined, checkIn: day(1), checkOut: day(2), phone: '10000 90002' })
    expect(() => S().updateStay(id, { checkOut: day(3) })).toThrow(/rooms are booked/)
    expect(() => S().updateStay(id, { notes: 'Late' })).not.toThrow()
  })
})

describe('cleaning', () => {
  it('uses the full list after checkout and the short one while a guest stays', () => {
    const id = arrive({ checkOut: day(1) })
    S().setHk('r101', 'dirty'); expect(room().hkTasks?.map((t) => t.name)).toEqual(S().settings.lists.cleanDaily)
    S().addPayment({ refType: 'stay', refId: id, amount: 2310, mode: 'cash', ref: '', note: '' }); S().checkOut(id)
    expect(room()).toMatchObject({ hk: 'dirty' }); expect(room().hkTasks?.map((t) => t.name)).toEqual(S().settings.lists.cleanFull)
  })
  it('keeps instructions and ticks until the room is ready', () => {
    S().setHk('r101', 'dirty', 'Tea stain', ['Fresh towels', 'Clean bathroom'])
    S().setHk('r101', 'cleaning'); S().tickTask('r101', 'Fresh towels', true); S().setHk('r101', 'inspect')
    expect(room()).toMatchObject({ hkNote: 'Tea stain', hkTasks: [{ name: 'Fresh towels', done: true }, { name: 'Clean bathroom', done: false }] })
    S().setHk('r101', 'clean'); expect(room()).toMatchObject({ hkNote: '', hkTasks: undefined })
  })
})

describe('table bookings', () => {
  const t = (p = {}) => S().saveTableBooking({ id: crypto.randomUUID(), name: 'Asha', phone: '', date: day(1), time: '20:00', pax: 2, tableId: S().tables[0].id, status: 'booked', ...p })
  it('refuses the same table at the same or an overlapping time', () => {
    t()
    expect(() => t({ name: 'Ravi' })).toThrow(/already booked at 8:00 pm for Asha/)
    expect(() => t({ name: 'Ravi', time: '21:15' })).toThrow(/already booked/)
    expect(() => t({ name: 'Ravi', time: '21:30' })).not.toThrow()
    expect(() => t({ name: 'Ravi', date: day(2) })).not.toThrow()
  })
  it('"Any" gives each guest a different table that fits, then says none is left', () => {
    const got = S().tables.filter((x) => x.seats >= 4).map((_, i) => t({ name: `G${i}`, tableId: undefined, pax: 4 }).tableId)
    expect(new Set(got).size).toBe(got.length)
    expect(() => t({ tableId: undefined, pax: 4 })).toThrow(/No table for 4/)
  })
  it('a cancelled booking frees the table, and too many people are refused', () => {
    const b = t(); S().saveTableBooking({ ...b, status: 'cancelled' })
    expect(() => t({ name: 'Ravi' })).not.toThrow()
    expect(() => t({ date: day(3), pax: 40 })).toThrow(/seats only/)
  })
})

describe('items people ask for', () => {
  const item = (p: Partial<StockItem> = {}): StockItem => ({ id: 'new1', name: 'Glass cleaner', unit: 'L', qty: 0, min: 0, cost: 90, sections: ['Housekeeping'], ...p })
  it('a new item can be asked for, added to the list, then given', () => {
    S().requestStock({ section: 'Housekeeping', note: '', items: [{ itemId: '', name: 'Glass cleaner', unit: 'L', qty: 3 }] })
    const id = S().requisitions.at(-1)!.id
    expect(() => S().answerRequest(id, [3])).toThrow()
    S().addAskedItem(id, 0, item())
    S().moveStock('new1', 2, 'count', '', 'main')
    S().answerRequest(id, [2], true)
    expect(S().requisitions.at(-1)).toMatchObject({ status: 'open', items: [{ itemId: 'new1', given: 2 }] })
    S().moveStock('new1', 1, 'count', '', 'main')
    S().answerRequest(id, [1], true)
    expect(S().requisitions.at(-1)).toMatchObject({ status: 'issued', items: [{ given: 3 }] })
  })
  it('never adds the same item twice', () => {
    S().saveStockItem(item())
    expect(() => S().saveStockItem(item({ id: 'new2', name: ' glass CLEANER ' }))).toThrow(/already in the item list/)
  })
})

describe('kitchen', () => {
  it('a finished dish cannot be ordered until after night audit', () => {
    const m = S().menu.find((x) => x.active)!, o = S().openOrder({ type: 'takeaway', customer: '' })
    S().setSoldOut(m.id, true)
    expect(() => S().addItem(o, m.id)).toThrow(/finished for today/)
    S().closeOrder(o, 'cancelled', 'x'); S().nightAudit([])
    expect(S().menu.find((x) => x.id === m.id)!.soldOut).toBeFalsy()
  })
})

it('demo hotel starts without clashes', () => {
  S().resetDemo()
  for (const s of S().stays) if (s.roomId && ['reserved', 'checkedin'].includes(s.status)) expect(roomConflict(S(), s.roomId, s.checkIn, s.checkOut, s.id)).toBeUndefined()
  for (const t of S().roomTypes) expect(spare(S(), t.id, dateRange(bd(), 14))).toBeGreaterThanOrEqual(0)
})
it('writes times the way people say them', () => expect(['00:05', '12:00', '20:00'].map(fmtClock)).toEqual(['12:05 am', '12:00 pm', '8:00 pm']))
