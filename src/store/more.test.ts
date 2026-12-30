import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.hoisted(() => { globalThis.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never })
vi.mock('idb-keyval', () => { const m = new Map(); return { get: async (k: string) => m.get(k), set: async (k: string, v: unknown) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } })
import type { Data } from '../types'
import { accounts, balances, balanceSheet, companyAgeing, entries, supplierAgeing, tallyXml } from '../lib/books'
import { sellable } from '../lib/insights'
import { inStore, MAIN, supplierDue } from '../lib/stock'
import { addDays, r2, sum } from '../lib/util'
import { allReports } from '../reports'
import { useStore, type NewStay } from './index'
import { upgrade } from './upgrade'

const S = () => useStore.getState(), bd = () => S().businessDate
const booking = (p: Partial<NewStay> = {}): NewStay => ({ name: 'Test Guest', phone: '10000 90000', roomTypeId: 'rt1', roomId: 'r101', rooms: 1, checkIn: bd(), checkOut: addDays(bd(), 2), adults: 2, children: 0, rate: 2000, plan: 'EP', source: 'Phone', notes: '', eta: '', advance: 0, advanceMode: 'cash', ...p })
const stay = (id: string) => S().stays.find((s) => s.id === id)!
const bal = (id: string) => balances(entries(S()), bd()).get(id) ?? 0
const inBalance = () => { const m = balances(entries(S()), "9999-12-31"); expect(Math.abs(r2(sum([...m.values()], (v) => v)))).toBe(0); const b = balanceSheet(S(), entries(S()), bd()); expect(b.left).toBe(b.right) }
const item = (name: string, qty = 0) => { S().saveStockItem({ id: name, name, unit: 'kg', qty, min: 0, cost: 10, sections: ['Kitchen'] }); return name }
const qty = (id: string, at?: string) => { const i = S().stock.find((x) => x.id === id)!; return at ? inStore(i, at) : i.qty }
beforeEach(() => { S().resetDemo() })

describe('account books', () => {
  it('demo hotel balances, and every entry has two equal sides on known accounts', () => {
    inBalance(); const ids = new Set(accounts(S()).map((a) => a.id))
    for (const e of entries(S())) { expect(r2(sum(e.lines, (l) => l.dr)), e.kind + e.no).toBe(r2(sum(e.lines, (l) => l.cr))); for (const l of e.lines) expect(ids.has(l.acc), l.acc).toBe(true) }
  })
  it('still balances after a stay, purchase, return, TDS, voucher, opening balance and credit note', () => {
    const id = S().createStay(booking({ roomTypeId: 'rt1', roomId: undefined, checkIn: addDays(bd(), 40), checkOut: addDays(bd(), 41), advance: 500 }))[0]; inBalance()
    S().cancelStay(id, 'x'); inBalance()
    const a = item('Test rice')
    S().addPurchase({ supplier: 'Shivneri Foods', billNo: 'T1', paid: 100, mode: 'cash', items: [{ itemId: a, qty: 10, cost: 50, taxRate: 5 }] }); inBalance()
    const p = S().purchases.find((x) => x.billNo === 'T1')!
    expect(p.total).toBe(525)
    S().returnGoods(p.id, [{ itemId: a, qty: 2 }], 'Damaged'); inBalance()
    S().paySupplier(p.id, 300, 'upi', 20, '194Q'); inBalance()
    expect(S().purchases.find((x) => x.id === p.id)!).toMatchObject({ paid: 420, returned: 105 })
    const bank = bal('bank')
    S().saveVoucher({ type: 'contra', date: bd(), note: '', lines: [{ acc: 'bank', dr: 1000, cr: 0 }, { acc: 'cash', dr: 0, cr: 1000 }] }); inBalance()
    expect(bal('bank')).toBe(bank + 1000)
    const was = S().openings.bank ?? 0; S().setOpenings({ bank: 50000 }); inBalance(); expect(bal('bank')).toBe(bank + 51000 - was)
    const inv = S().invoices.find((i) => i.kind === 'order' && i.groups[0]?.taxable > 100)!, g = inv.groups[0]
    S().creditNote({ invoiceNo: inv.no, rate: g.rate, taxable: 100, mode: 'cash', reason: 'Cold food' }); inBalance()
    expect(() => S().creditNote({ invoiceNo: inv.no, rate: g.rate, taxable: g.taxable, mode: 'cash', reason: 'again' })).toThrow(/up to/)
  })
  it('refuses vouchers that do not match', () => {
    expect(() => S().saveVoucher({ type: 'journal', date: bd(), note: '', lines: [{ acc: 'bank', dr: 10, cr: 0 }, { acc: 'cash', dr: 0, cr: 9 }] })).toThrow(/match/)
    expect(() => S().saveVoucher({ type: 'contra', date: bd(), note: '', lines: [{ acc: 'bank', dr: 10, cr: 0 }, { acc: 'capital', dr: 0, cr: 10 }] })).toThrow(/cash and bank/)
  })
  it('dues by age add up to what is owed', () => {
    for (const x of S().suppliers) expect(r2(sum(supplierAgeing(S(), x.id), (v) => v)), x.name).toBe(supplierDue(S(), x.id))
    for (const c of S().companies) expect(r2(sum(companyAgeing(S(), c.id), (v) => v)), c.name).toBe(Math.max(0, bal(`co:${c.id}`)))
  })
  it('Tally file is well-formed', () => { const x = tallyXml(S(), addDays(bd(), -30), bd()); expect((x.match(/<VOUCHER[ >]/g) ?? []).length).toBe((x.match(/<\/VOUCHER>/g) ?? []).length); expect(x).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;|#)/) })
})

describe('buying and stores', () => {
  it('receives an order in parts and closes it', () => {
    const a = item('Oil test'); S().saveOrder({ supplier: 'New Traders', due: bd(), note: '', items: [{ itemId: a, qty: 10, cost: 100 }] })
    const o = () => S().purchaseOrders.at(-1)!
    S().receiveOrder(o().id, { billNo: '', paid: 0, mode: 'cash', items: [{ itemId: a, qty: 4, cost: 100 }] }); expect([o().status, qty(a)]).toEqual(['open', 4])
    expect(() => S().receiveOrder(o().id, { billNo: '', paid: 0, mode: 'cash', items: [{ itemId: a, qty: 7, cost: 100 }] })).toThrow(/Only 6/); expect(qty(a)).toBe(4)
    S().receiveOrder(o().id, { billNo: '', paid: 0, mode: 'cash', items: [{ itemId: a, qty: 6, cost: 100 }] }); expect([o().status, qty(a)]).toEqual(['received', 10])
  })
  it('moves between stores without changing the total', () => {
    const a = item('Salt test', 10); S().requestStock({ section: 'Kitchen', note: '', items: [{ itemId: a, qty: 5 }] })
    S().answerRequest(S().requisitions.at(-1)!.id, [3]); expect([qty(a), qty(a, MAIN), qty(a, 'kit')]).toEqual([10, 7, 3])
    expect(() => S().transferStock({ from: 'kit', to: MAIN, note: '', items: [{ itemId: a, qty: 4 }] })).toThrow(/Only 3/)
  })
  it('makes items from others at their cost', () => {
    const a = item('Milk test', 10), b = item('Curd test'); S().makeStock({ itemId: b, qty: 4, storeId: MAIN, inputs: [{ itemId: a, qty: 5 }], note: '' })
    expect([qty(a), qty(b), S().stock.find((x) => x.id === b)!.cost]).toEqual([5, 4, 12.5])
  })
})

describe('front desk additions', () => {
  it('releases a hold that nobody confirmed at night audit, and an advance confirms it', () => {
    S().startClean()
    const a = S().createStay(booking({ checkIn: addDays(bd(), 5), checkOut: addDays(bd(), 6), holdUntil: bd() }))[0], b = S().createStay(booking({ phone: '10000 90001', roomId: 'r102', checkIn: addDays(bd(), 5), checkOut: addDays(bd(), 6), holdUntil: bd() }))[0]
    S().addPayment({ refType: 'stay', refId: b, mode: 'cash', amount: 100, ref: '', note: '' }); S().nightAudit([])
    expect([stay(a).status, stay(b).status]).toEqual(['cancelled', 'reserved'])
  })
  it('planned blocks take a room off sale only for those dates', () => {
    S().startClean(); const f = addDays(bd(), 3), n = sellable(S(), 'rt1', f, addDays(f, 1))
    S().addBlock({ roomId: 'r101', from: f, to: addDays(f, 2), reason: 'Painting' })
    expect(sellable(S(), 'rt1', f, addDays(f, 1))).toBe(n - 1); expect(sellable(S(), 'rt1', addDays(f, 2), addDays(f, 3))).toBe(n)
    expect(() => S().createStay(booking({ checkIn: f, checkOut: addDays(f, 1) }))).toThrow()
  })
  it('keeps only the last 4 Aadhaar digits of other guests', () => {
    S().startClean(); const a = S().createStay(booking())[0]
    S().addMate(a, { name: 'Second Guest', phone: '', city: 'Pune', nationality: 'India', idType: 'Aadhaar', idNumber: '1234 5678 9012', gender: '' })
    const g = S().guests.find((x) => x.id === stay(a).mates![0])!; expect(g.idNumber).toMatch(/9012$/); expect(g.idNumber).not.toMatch(/5678/)
  })
  it('numbers each kind of bill on its own when asked', () => {
    S().updateSettings({ ...S().settings, series: { stay: '', order: 'R', event: '', sale: '' } })
    const t = S().tables.find((x) => !S().orders.some((o) => o.status === 'open' && o.tableId === x.id))!, o = S().openOrder({ type: 'table', tableId: t.id, customer: '' })
    S().addItem(o, S().menu[0].id, 1); S().sendKot(o); const no = S().settleOrder(o, 'cash', '').no; expect(no).toMatch(/^R\D/); expect(no).toMatch(/\D1$|0+1$/)
  })
})

describe('older saved data', () => {
  it('opens with everything it was missing and keeps what was there', () => {
    const old = JSON.parse(JSON.stringify(S())) as Record<string, any>
    for (const k of ['blocks', 'shifted', 'chargeItems', 'outlets', 'setMenus', 'stores', 'purchaseOrders', 'requisitions', 'transfers', 'goodsReturns', 'ledgers', 'openings', 'vouchers', 'creditNotes']) delete old[k]
    for (const k of ['series', 'access', 'payOff', 'currencies', 'lists', 'feedback', 'booking']) delete old.settings[k]
    old.guests = old.guests.filter((g: { id: string }) => g.id !== 'g0')
    const d = upgrade(old as Data); expect(d.guests).toHaveLength(old.guests.length); expect([d.stores.length, d.vouchers.length, d.settings.lists.sources.length > 3]).toEqual([1, 0, true])
  })
})

describe('reports', () => {
  it('every report opens, for a busy hotel and an empty one', () => {
    for (const empty of [false, true]) { if (empty) S().startClean(); for (const { r: [key, label, make] } of allReports) { const r = make(S(), addDays(bd(), -30), bd()); expect(r.cols.length, `${key} ${label}`).toBeGreaterThan(0); for (const row of r.rows) expect(row.length, key).toBe(r.cols.length); expect(JSON.stringify(r), key).not.toMatch(/NaN|undefined/) } }
  })
})
