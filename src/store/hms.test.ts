import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('idb-keyval', () => { const m = new Map(); return { get: async (k: string) => m.get(k), set: async (k: string, v: unknown) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } })
import { addDays } from '../lib/util'
import { makeBill, paidFor, stayBill } from '../lib/billing'
import { roomConflict, sellable } from '../lib/insights'
import { encode, layout, rowLines } from '../lib/escpos'
import { invoiceReceipt } from '../lib/receipts'
import { useStore, type NewStay } from './index'

const S = () => useStore.getState()
const bd = () => S().businessDate
const booking = (p: Partial<NewStay> = {}): NewStay => ({ name: 'Test Guest', phone: '10000 90000', roomTypeId: 'rt1', roomId: 'r101', rooms: 1, checkIn: bd(), checkOut: addDays(bd(), 2), adults: 1, children: 0, rate: 2200, plan: 'EP', source: 'Phone', notes: '', eta: '', advance: 0, advanceMode: 'cash', ...p })
const idp = { roomId: 'r101', idType: 'Aadhaar', idNumber: '1234 5678 9012', nationality: 'India', city: 'Pune' }
const stay = (id: string) => S().stays.find((s) => s.id === id)!
const book = (p?: Partial<NewStay>) => S().createStay(booking(p))[0]
const arrive = (p?: Partial<NewStay>) => { const id = book(p); S().checkIn(id, { ...idp, roomId: p?.roomId ?? 'r101' }); return id }

beforeEach(() => { S().resetDemo(); S().startClean() })

describe('GST', () => {
  it('uses the per-night slab for rooms', () => {
    const a = arrive(), b = arrive({ roomTypeId: 'rt4', roomId: 'r108', rate: 8200 })
    expect(stayBill(stay(a), S().settings, addDays(bd(), 2))).toMatchObject({ taxable: 4400, cgst: 110, sgst: 110, total: 4620 })
    expect(stayBill(stay(b), S().settings, addDays(bd(), 1)).groups[0].rate).toBe(18)
  })
  it('a discount can move a room to the lower slab', () => {
    const b = arrive({ roomTypeId: 'rt4', roomId: 'r108', rate: 8200 })
    S().discountStay(b, 10, 'test')
    expect(stayBill(stay(b), S().settings).groups[0]).toMatchObject({ rate: 5, taxable: 7380 })
  })
  it('rounds to whole rupees and keeps the difference visible', () => {
    const b = makeBill([{ desc: 'x', sac: '', qty: 1, rate: 99.99, amount: 99.99, taxRate: 5 }])
    expect(b.taxable + b.cgst + b.sgst + b.roundOff).toBeCloseTo(b.total, 2)
    expect(Number.isInteger(b.total)).toBe(true)
  })
})

describe('bookings', () => {
  it('refuses double booking but allows back-to-back stays', () => {
    book()
    expect(() => book({ checkIn: addDays(bd(), 1), checkOut: addDays(bd(), 3) })).toThrow(/taken/)
    expect(() => book({ checkIn: addDays(bd(), 2), checkOut: addDays(bd(), 3) })).not.toThrow()
  })
  it('counts bookings without a room number against availability', () => {
    const total = S().rooms.filter((r) => r.typeId === 'rt4').length
    S().createStay(booking({ roomTypeId: 'rt4', roomId: undefined, rooms: total }))
    expect(sellable(S(), 'rt4', bd(), addDays(bd(), 1))).toBe(0)
    expect(() => book({ roomTypeId: 'rt4', roomId: undefined })).toThrow(/full/)
  })
  it('a failed action changes nothing', () => {
    book(); const n = S().guests.length
    expect(() => book({ name: 'Other', phone: '1' })).toThrow()
    expect(S().guests.length).toBe(n)
  })
  it('will not check a guest into an occupied room even if the other guest was due out', () => {
    const a = arrive({ checkOut: addDays(bd(), 1) })
    S().nightAudit([])
    S().setHk('r101', 'clean')
    const b = book({ name: 'Next', phone: '10000 90001', checkIn: bd(), checkOut: addDays(bd(), 1), roomId: undefined })
    expect(stay(a).status).toBe('checkedin')
    expect(() => S().checkIn(b, idp)).toThrow(/not checked out/)
  })
})

describe('stay lifecycle', () => {
  it('keeps only the last four Aadhaar digits', () => {
    const id = arrive()
    expect(S().guests.find((g) => g.id === stay(id).guestId)!.idNumber).toBe('XXXX XXXX 9012')
  })
  it('blocks checkout until paid, then issues an invoice and marks the room dirty', () => {
    const id = arrive()
    S().nightAudit([]); S().nightAudit([])
    expect(stay(id).charges.length).toBe(2)
    expect(() => S().checkOut(id)).toThrow(/still to be paid/)
    S().addPayment({ refType: 'stay', refId: id, mode: 'cash', amount: 4620, ref: '', note: '' })
    const inv = S().checkOut(id)
    expect(inv).toMatchObject({ total: 4620, paid: 4620 })
    expect(inv.no.length).toBeLessThanOrEqual(16)
    expect(stay(id).charges.length).toBe(2)
    expect(S().rooms.find((r) => r.id === 'r101')!.hk).toBe('dirty')
    expect(roomConflict(S(), 'r101', bd(), addDays(bd(), 1))).toBeUndefined()
  })
  it('same-day departure is charged one night', () => {
    const id = arrive()
    S().addPayment({ refType: 'stay', refId: id, mode: 'upi', amount: 2310, ref: '', note: '' })
    expect(S().checkOut(id).total).toBe(2310)
  })
  it('night audit never posts the same night twice and handles no-shows', () => {
    const id = arrive(), ns = book({ roomId: 'r102', name: 'Ghost', phone: '2' })
    expect(S().nightAudit([ns])).toMatchObject({ posted: 1, noShows: 1, occupied: 1 })
    expect(stay(ns).status).toBe('noshow')
    S().nightAudit([])
    expect(new Set(stay(id).charges.map((c) => c.date)).size).toBe(stay(id).charges.length)
  })
  it('company credit limit is enforced', () => {
    S().saveCompany({ id: 'c', name: 'Co', kind: 'corporate', gstin: '', contact: '', phone: '', creditLimit: 1000, discountPct: 0 })
    const id = arrive({ companyId: 'c' })
    expect(() => S().addPayment({ refType: 'stay', refId: id, mode: 'company', amount: 2310, ref: '', note: '' })).toThrow(/credit limit/)
  })
})

describe('restaurant', () => {
  it('sends KOT, uses stock, posts to the room and matches the bill', () => {
    const id = arrive()
    S().moveStock('i2', 5, 'purchase', '')
    const o = S().openOrder({ type: 'room', stayId: id, customer: '' })
    S().addItem(o, 'm7', 2)
    expect(() => S().postOrder(o, id)).toThrow(/new items/)
    expect(S().sendKot(o).items[0].qty).toBe(2)
    expect(S().stock.find((x) => x.id === 'i2')!.qty).toBeCloseTo(4.6)
    S().postOrder(o, id)
    expect(stayBill(stay(id), S().settings)).toMatchObject({ taxable: 560, total: 588 })
  })
  it('settling records one payment and one invoice', () => {
    const o = S().openOrder({ type: 'takeaway', customer: '' })
    S().addItem(o, 'm1'); S().sendKot(o)
    const inv = S().settleOrder(o, 'cash', '')
    expect(inv.total).toBe(84); expect(paidFor(S(), o)).toBe(84)
    expect(() => S().settleOrder(o, 'cash', '')).toThrow(/closed/)
  })
})

describe('demo data', () => {
  it('has no double bookings and unique ordered invoice numbers', () => {
    S().resetDemo()
    for (const s of S().stays) if (s.roomId && (s.status === 'reserved' || s.status === 'checkedin')) expect(roomConflict(S(), s.roomId, s.checkIn, s.checkOut, s.id)).toBeUndefined()
    const inRooms = S().stays.filter((s) => s.status === 'checkedin').map((s) => s.roomId)
    expect(new Set(inRooms).size).toBe(inRooms.length)
    const nos = S().invoices.map((i) => i.no)
    expect(new Set(nos).size).toBe(nos.length)
  })
})

describe('receipts', () => {
  it('never prints past the paper edge', () => {
    S().resetDemo()
    for (const mm of [58, 80] as const) for (const inv of S().invoices.slice(-20))
      for (const l of layout(invoiceReceipt(inv, S().settings), mm)) expect(l.text.length).toBeLessThanOrEqual((mm === 58 ? 32 : 48) / (l.big ? 2 : 1))
    expect(rowLines('Paneer butter masala with extra', '1,234.00', 32).every((x) => x.length <= 32)).toBe(true)
  })
  it('starts with reset, ends with cut, and swaps the rupee sign', () => {
    const b = encode([{ t: 'text', v: '₹50' }], 58)
    expect([...b.slice(0, 2)]).toEqual([0x1b, 0x40])
    expect(new TextDecoder().decode(b)).toContain('Rs50')
    expect([...b.slice(-4)]).toEqual([0x1d, 0x56, 66, 0])
  })
})
