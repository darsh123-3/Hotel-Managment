import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.hoisted(() => { globalThis.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never })
vi.mock('idb-keyval', () => { const m = new Map(); return { get: async (k: string) => m.get(k), set: async (k: string, v: unknown) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } })
import type { Data, MealPlan, Notice, Role, StockItem } from '../types'
import { balances, entries } from '../lib/books'
import { mealOf, mealPerNight, orderStage, paidFor, stayBill } from '../lib/billing'
import { averageRate, dailyStats, freeTonight } from '../lib/insights'
import { canSee, isUnread, usualPrefs } from '../lib/notices'
import { inStore, sectionsOf } from '../lib/stock'
import { addDays, r2, sum } from '../lib/util'
import { allReports } from '../reports'
import { useSession, useStore, type EditStay, type NewStay } from './index'
import { upgrade } from './upgrade'

const S = () => useStore.getState(), bd = () => S().businessDate, day = (n: number) => addDays(bd(), n)
const booking = (p: Partial<NewStay> = {}): NewStay => ({ name: 'Test Guest', phone: '10000 90000', roomTypeId: 'rt1', roomId: 'r101', rooms: 1, checkIn: bd(), checkOut: day(2), adults: 2, children: 1, rate: 2000, plan: 'EP', source: 'Phone', notes: '', eta: '', advance: 0, advanceMode: 'cash', ...p })
const stay = (id: string) => S().stays.find((s) => s.id === id)!
const book = (p?: Partial<NewStay>) => S().createStay(booking(p))[0]
const arrive = (p?: Partial<NewStay>) => { const id = book(p); S().checkIn(id, { roomId: p?.roomId ?? 'r101', idType: 'PAN card', idNumber: 'ABCDE1234F', nationality: 'India', city: 'Pune' }); return id }
/** The booking form as it opens on an existing booking, with some fields changed. */
const form = (id: string, p: Partial<EditStay> = {}): EditStay => { const x = stay(id), g = S().guests.find((q) => q.id === x.guestId)!, m = mealOf(S(), x); return { name: g.name, phone: g.phone, email: g.email, city: g.city, guestId: g.id, companyId: x.companyId, roomTypeId: x.roomTypeId, roomId: x.roomId, checkIn: x.checkIn, checkOut: x.checkOut, adults: x.adults, children: x.children, rate: x.rate, plan: x.plan, meal: { adult: m.adult, child: m.child }, source: x.source, notes: x.notes, eta: x.eta, segment: x.segment, ref: x.ref, holdUntil: x.holdUntil, ...p } }
const edit = (id: string, p?: Partial<EditStay>) => S().editStay(id, form(id, p))
const as = (role: Role) => useSession.setState({ userId: S().staff.find((x) => x.role === role && x.active)!.id })
const news = () => S().notices
const seen = (role: Role, screens: string[]) => news().filter((n) => canSee(n, role, screens)).map((n) => n.title)
beforeEach(() => { useSession.setState({ userId: null }); S().resetDemo(); S().startClean(); useStore.setState({ notices: [] }) })

describe('meal plans', () => {
  it('each plan costs its own amount, for each adult and child, each night, with restaurant GST', () => {
    const cost = (plan: string) => stayBill(stay(book({ plan, roomId: undefined })), S().settings, day(2))
    expect(cost('EP')).toMatchObject({ taxable: 4000, total: 4200 })
    // 2 adults at 250 and 1 child at 150 is 650 a night.
    expect(cost('CP')).toMatchObject({ taxable: 5300, total: 5565 })
    expect(cost('MAP').taxable).toBe(4000 + 2 * (2 * 650 + 400)); expect(cost('AP').taxable).toBe(4000 + 2 * (2 * 950 + 600))
  })
  it('is its own line on the bill and never pushes a room into a higher GST slab', () => {
    const id = arrive({ plan: 'AP', rate: 7000 }), b = stayBill(stay(id), S().settings, day(1))
    expect(b.lines.map((l) => [l.desc, l.sac, l.taxRate])).toEqual([['Room charge', '996311', 5], ['All meals (AP), adults', '996331', 5], ['All meals (AP), children', '996331', 5]])
  })
  it('night audit adds it once, and checkout does not add it again', () => {
    const id = arrive({ plan: 'CP' }); S().nightAudit([])
    expect(S().audits.at(-1)).toMatchObject({ roomRevenue: 2000, otherRevenue: 650 })
    expect(stay(id).charges.map((c) => c.kind)).toEqual(['room', 'food', 'food'])
    S().nightAudit([]); expect(stay(id).charges).toHaveLength(6)
    const due = stayBill(stay(id), S().settings, bd()).total; expect(due).toBe(5565)
    S().addPayment({ refType: 'stay', refId: id, mode: 'cash', amount: due, ref: '', note: '' })
    expect(S().checkOut(id).total).toBe(5565); expect(stay(id).charges).toHaveLength(6)
    expect(Math.abs(r2(sum([...balances(entries(S()), '9999-12-31').values()], (v) => v)))).toBe(0)
  })
  it('a new price in Settings leaves bookings already made alone', () => {
    const id = book({ plan: 'CP' }), was = stayBill(stay(id), S().settings, day(2)).total
    S().saveMealPlan({ ...S().mealPlans.find((p) => p.id === 'CP')!, adult: 999 })
    expect(stayBill(stay(id), S().settings, day(2)).total).toBe(was)
    expect(mealPerNight(stay(book({ plan: 'CP', roomId: 'r102' })))).toBe(999 * 2 + 150)
  })
  it('a special price can be agreed for one booking', () => expect(mealPerNight(stay(book({ plan: 'CP', meal: { adult: 100, child: 0 } })))).toBe(200))
  it('changing the plan mid-stay changes only the nights not charged yet', () => {
    const id = arrive({ plan: 'EP', checkOut: day(2) }); S().nightAudit([])
    S().updateStay(id, { plan: 'MAP', meal: { adult: 650, child: 400 } }); S().nightAudit([])
    expect(stay(id).charges.filter((c) => c.kind === 'food').map((c) => [c.qty, c.rate])).toEqual([[2, 650], [1, 400]])
  })
  it('can be added, but not twice, with no name, below zero, or removed while in use', () => {
    const p: MealPlan = { id: 'jain', name: 'Jain breakfast', meals: ['Breakfast'], adult: 300, child: 200 }
    S().saveMealPlan(p); const id = book({ plan: 'jain' }); expect(mealOf(S(), stay(id)).name).toBe('Jain breakfast')
    expect(() => S().saveMealPlan({ ...p, id: 'x', name: 'JAIN breakfast ' })).toThrow(/already/); expect(() => S().saveMealPlan({ ...p, name: ' ' })).toThrow(/name/); expect(() => S().saveMealPlan({ ...p, adult: -1 })).toThrow(/prices/)
    expect(() => S().removeFrom('mealPlans', 'jain')).toThrow(/use this plan/); S().cancelStay(id, 'x'); S().removeFrom('mealPlans', 'jain')
    expect(S().mealPlans.some((x) => x.id === 'jain')).toBe(false); expect(mealOf(S(), stay(id)).name).toBe('Jain breakfast')
  })
  it('reports count meals and money by plan', () => {
    arrive({ plan: 'MAP', checkOut: day(2) }); S().nightAudit([])
    const rep = (k: string) => allReports.find((x) => x.r[0] === k)!.r[2](S(), day(-1), bd())
    expect(rep('plans').rows).toEqual([['Breakfast and dinner (MAP)', 1, 3, 2000, 1700]])
    expect(rep('plandays').rows[0].slice(1)).toEqual([3, 0, 3]); expect(rep('plandays').rows[1].slice(1)).toEqual([3, 0, 0])
  })
})

describe('editing a booking that has not arrived', () => {
  it('changes dates, room, people, plan and price together', () => {
    const id = book({ checkIn: day(5), checkOut: day(7) })
    edit(id, { checkIn: day(8), checkOut: day(11), roomTypeId: 'rt4', roomId: 'r108', adults: 3, children: 0, rate: 5000, plan: 'CP', meal: { adult: 250, child: 150 }, source: 'Website', notes: 'Late', eta: '22:00' })
    expect(stay(id)).toMatchObject({ checkIn: day(8), checkOut: day(11), roomTypeId: 'rt4', roomId: 'r108', adults: 3, rate: 5000, plan: 'CP', source: 'Website', notes: 'Late', eta: '22:00' })
    expect(stayBill(stay(id), S().settings, day(11)).taxable).toBe(3 * (5000 + 750))
  })
  it('never double books, also when the arrival date moves', () => {
    const a = book({ checkIn: day(5), checkOut: day(6) }), b = book({ name: 'Other', phone: '10000 90002', checkIn: day(7), checkOut: day(9) })
    expect(() => edit(a, { checkOut: day(8) })).toThrow(/taken/); expect(() => edit(b, { checkIn: day(5) })).toThrow(/taken/); expect(stay(b).checkIn).toBe(day(7))
    expect(() => S().updateStay(b, { checkIn: day(5) })).toThrow(/taken/)
    expect(() => edit(a, { checkOut: day(7) })).not.toThrow()
  })
  it('refuses a full room type, a wrong room, a blocked room, the past and wrong dates', () => {
    const total = S().rooms.filter((r) => r.typeId === 'rt4').length, id = book({ checkIn: day(5), checkOut: day(6) })
    S().createStay(booking({ name: 'Group', phone: '10000 90003', roomTypeId: 'rt4', roomId: undefined, rooms: total, checkIn: day(5), checkOut: day(6) }))
    expect(() => edit(id, { roomTypeId: 'rt4', roomId: undefined })).toThrow(/are booked on/); expect(() => edit(id, { roomId: 'r108' })).toThrow(/not a/)
    S().setHk('r102', 'blocked', 'Paint'); expect(() => edit(id, { roomId: 'r102' })).toThrow(/blocked/)
    expect(() => edit(id, { checkIn: day(-1) })).toThrow(/past/); expect(() => edit(id, { checkOut: day(5) })).toThrow(/after check-in/); expect(() => edit(id, { rate: -5 })).toThrow(/rate/); expect(() => edit(id, { adults: 0 })).toThrow(/adult/)
    expect(stay(id)).toMatchObject({ roomTypeId: 'rt1', roomId: 'r101', checkIn: day(5) })
  })
  it('saves again with nothing changed, even on a night closed for sale later', () => {
    const id = book({ checkIn: day(5), checkOut: day(6) }); S().setRate('rt1', day(5), { closed: true })
    expect(() => edit(id)).not.toThrow(); expect(() => edit(id, { notes: 'x' })).not.toThrow(); expect(() => edit(id, { checkOut: day(7) })).not.toThrow()
    S().setRate('rt1', day(7), { closed: true }); expect(() => edit(id, { checkOut: day(8) })).toThrow(/closed/)
  })
  it('corrects the guest, or gives the booking to someone else without touching the first guest', () => {
    const id = book({ checkIn: day(5), checkOut: day(6) }), first = stay(id).guestId
    edit(id, { name: 'Test Guest Rao', phone: '10000 91111' }); expect(S().guests.find((g) => g.id === first)).toMatchObject({ name: 'Test Guest Rao', phone: '10000 91111' })
    edit(id, { guestId: undefined, name: 'Ravi More', phone: '10000 92222' })
    expect(stay(id).guestId).not.toBe(first); expect(S().guests.find((g) => g.id === first)!.name).toBe('Test Guest Rao')
  })
  it('keeps the advance, and only works before arrival', () => {
    const id = book({ advance: 500 }); edit(id, { checkOut: day(3) }); expect(paidFor(S(), id)).toBe(500)
    S().checkIn(id, { roomId: 'r101', idType: 'PAN card', idNumber: 'ABCDE1234F', nationality: 'India', city: '' }); expect(() => edit(id)).toThrow(/not arrived/)
  })
  it('an older booking keeps its price: its meals were already in the room rate', () => {
    const id = book({ plan: 'CP', checkIn: day(5), checkOut: day(6) }); useStore.setState({ stays: S().stays.map((x) => { const { meal: _, ...y } = x; return y }) })
    expect(stayBill(stay(id), S().settings, day(6)).taxable).toBe(2000); edit(id, { notes: 'x' }); expect(stayBill(stay(id), S().settings, day(6)).taxable).toBe(2000)
  })
  it('prices a stay by every night, not only the first', () => { S().setRate('rt1', day(6), { rate: 4000 }); S().setRate('rt1', day(5), { rate: 2000 }); expect(averageRate(S(), 'rt1', day(5), day(7))).toBe(3000) })
})

describe('restaurant', () => {
  const table = () => { const o = S().openOrder({ type: 'table', tableId: S().tables[0].id, customer: '' }); return [o, () => S().orders.find((x) => x.id === o)!] as const }
  it('says Take bill only when every dish is served', () => {
    const [o, get] = table(), [a, b, c] = S().menu.filter((m) => m.active); expect(orderStage(get())).toBe('empty')
    S().addItem(o, a.id); S().addItem(o, b.id); expect(orderStage(get())).toBe('new'); S().sendKot(o); expect(orderStage(get())).toBe('cooking')
    const [x, y] = get().items.map((i) => i.id)
    S().itemStatus(o, [x], 'ready'); expect(orderStage(get())).toBe('ready'); S().itemStatus(o, [x], 'served'); expect(orderStage(get())).toBe('cooking')
    S().itemStatus(o, [y], 'served'); expect(orderStage(get())).toBe('bill'); expect(news()[0].title).toMatch(/take the bill/)
    S().addItem(o, c.id); expect(orderStage(get())).toBe('new'); S().addItem(o, c.id, -1); expect(orderStage(get())).toBe('bill')
  })
  it('a cancelled dish does not hold the bill back', () => {
    const [o, get] = table(), [a, b] = S().menu.filter((m) => m.active); S().addItem(o, a.id); S().addItem(o, b.id); S().sendKot(o)
    S().itemStatus(o, [get().items[0].id], 'served'); S().voidItem(o, get().items[1].id, 'x'); expect(orderStage(get())).toBe('bill')
  })
  it('adds a dish that can be ordered at once, and refuses bad ones', () => {
    const dish = { id: 'd1', name: 'Test thali ', cat: 'Thali', price: 180, veg: true, station: 'Kitchen' as const, active: true, recipe: [{ stockId: '', qty: 1 }] }
    S().saveDish(dish); expect(S().menu.find((m) => m.id === 'd1')).toMatchObject({ name: 'Test thali' }); const [o, get] = table(); S().addItem(o, 'd1'); S().sendKot(o); expect(get().items[0].price).toBe(180)
    expect(() => S().saveDish({ ...dish, id: 'd2', name: 'TEST THALI' })).toThrow(/already/); expect(() => S().saveDish({ ...dish, id: 'd2', name: 'Free', price: 0 })).toThrow(/price/); expect(() => S().saveDish({ ...dish, id: 'd2', name: '' })).toThrow(/name/)
  })
})

describe('items for each team', () => {
  const item = (name: string, sections: string[], qty = 0): StockItem => ({ id: name, name, unit: 'pc', qty, min: 2, cost: 10, sections })
  const last = () => S().requisitions.at(-1)!, st = (n: string) => S().stock.find((x) => x.id === n)!
  const ask = (section: string, itemId: string, qty = 1) => S().requestStock({ section, note: '', items: [{ itemId, qty }] })
  for (const [role, section] of [['kitchen', 'Kitchen'], ['restaurant', 'Bar'], ['housekeeping', 'Housekeeping']] as [Role, string][]) it(`${section} asks, the store gives, and it lands in that team's store`, () => {
    S().saveStockItem(item('Test', [section], 10)); as(role); expect(sectionsOf(S(), role)).toEqual([section]); ask(section, 'Test', 4)
    expect(news()[0]).toMatchObject({ title: `${section} needs items`, jobs: ['manager', 'accounts'] }); expect(() => S().answerRequest(last().id, [4])).toThrow(/Only the store/)
    as('manager'); S().answerRequest(last().id, [4]); expect([last().status, inStore(st('Test')), inStore(st('Test'), last().storeId), st('Test').qty]).toEqual(['issued', 6, 4, 10])
    expect(S().stores.find((x) => x.id === last().storeId)!.section).toBe(section); expect(news()[0]).toMatchObject({ title: `${last().no} is given`, jobs: [role] })
  })
  it('works when a team has no store room yet', () => {
    useStore.setState({ stores: [{ id: 'main', name: 'Main store' }] }); S().saveStockItem(item('Soap', ['Housekeeping'], 5)); ask('Housekeeping', 'Soap', 2); S().answerRequest(last().id, [2])
    expect(S().stores[1]).toMatchObject({ name: 'Housekeeping store', section: 'Housekeeping' }); expect(inStore(st('Soap'), S().stores[1].id)).toBe(2)
  })
  it('refuses items of another team, unless the item belongs to both', () => {
    S().saveStockItem(item('Rice', ['Kitchen'], 5)); S().saveStockItem(item('Water', ['Bar', 'Housekeeping'], 5)); as('housekeeping')
    expect(() => ask('Housekeeping', 'Rice')).toThrow(/only for Kitchen/); expect(() => ask('Kitchen', 'Rice')).toThrow(/cannot ask/); expect(() => ask('Housekeeping', 'Water')).not.toThrow()
    as('manager'); const bar = S().stores.find((x) => x.section === 'Bar')!.id; expect(() => S().transferStock({ from: 'main', to: bar, note: '', items: [{ itemId: 'Rice', qty: 1 }] })).toThrow(/not set up for Bar/)
  })
  it('a typed name matches the list, joins repeats, and needs a quantity', () => {
    S().saveStockItem(item('Soap', ['Housekeeping'], 5)); S().requestStock({ section: 'Housekeeping', note: '', items: [{ itemId: '', name: ' soap ', qty: 1 }, { itemId: 'Soap', qty: 2 }] })
    expect(last().items).toEqual([{ itemId: 'Soap', qty: 3, given: 0 }]); expect(() => ask('Housekeeping', 'Soap', 0)).toThrow(/how much/)
  })
  it('a name kept by another team can be matched by the store, which shares the item', () => {
    S().saveStockItem(item('Vinegar', ['Kitchen'], 5)); S().requestStock({ section: 'Housekeeping', note: '', items: [{ itemId: '', name: 'vinegar', unit: 'L', qty: 1 }] }); expect(last().items[0].itemId).toBe('')
    expect(() => S().answerRequest(last().id, [1])).toThrow(/item list first/); S().linkAskedItem(last().id, 0, 'Vinegar'); expect(st('Vinegar').sections).toEqual(['Kitchen', 'Housekeeping']); S().answerRequest(last().id, [1]); expect(last().status).toBe('issued')
  })
  it('one new item answers everyone who asked for it', () => {
    for (const x of ['Bar', 'Housekeeping']) S().requestStock({ section: x, note: '', items: [{ itemId: '', name: 'Bleach', unit: 'L', qty: 1 }] })
    const [a, b] = S().requisitions.slice(-2); S().addAskedItem(a.id, 0, item('Bleach', ['Bar'])); expect(S().requisitions.find((x) => x.id === b.id)!.items[0].itemId).toBe('Bleach'); expect([...st('Bleach').sections].sort()).toEqual(['Bar', 'Housekeeping'])
  })
  it('gives in parts, never more than asked, and closing the rest is not a refusal', () => {
    S().saveStockItem(item('Soap', ['Housekeeping'], 9)); ask('Housekeeping', 'Soap', 5); const id = last().id
    expect(() => S().answerRequest(id, [6])).toThrow(/Only 5/); expect(() => S().answerRequest(id, [-1])).toThrow(/quantities/); S().answerRequest(id, [2], true); expect(last().status).toBe('open')
    expect(() => S().answerRequest(id, [4], true)).toThrow(/Only 3/); S().answerRequest(id, null, false, 'None until Monday'); expect(last()).toMatchObject({ status: 'issued', reply: 'None until Monday', items: [{ given: 2 }] })
  })
  it('a team can take back what it asked for', () => { S().saveStockItem(item('Soap', ['Housekeeping'], 9)); as('housekeeping'); ask('Housekeeping', 'Soap'); S().cancelRequest(last().id); expect(last().status).toBe('cancelled'); expect(() => S().cancelRequest(last().id)).toThrow(/closed/) })
  it('an item needs a team, and a team with items cannot be removed', () => {
    expect(() => S().saveStockItem(item('X', []))).toThrow(/who uses/); S().saveStockItem(item('Rice', ['Kitchen']))
    const { settings } = S(); expect(() => S().updateSettings({ ...settings, lists: { ...settings.lists, itemCats: ['Bar'] } })).toThrow(/still belong to/)
  })
})

describe('notifications', () => {
  it('reach the right people and never the person who did it', () => {
    as('frontdesk'); const id = book(); const n = news()[0]; expect(n).toMatchObject({ title: 'Booking created', to: `/stay-desk/${id}`, kind: 'booking' })
    expect(canSee(n, 'manager', ['/bookings'])).toBe(true); expect(canSee(n, 'kitchen', ['/kitchen', '/stock'])).toBe(false); expect(canSee(n, 'owner', [])).toBe(true)
    expect(isUnread(n, usualPrefs, n.byId!)).toBe(false); expect(isUnread(n, usualPrefs, 'other')).toBe(true); expect(isUnread(n, { ...usualPrefs, read: [n.id] }, 'other')).toBe(false); expect(isUnread(n, { ...usualPrefs, seen: n.ts }, 'other')).toBe(false)
  })
  it('follow a guest from booking to checkout, across teams', () => {
    as('frontdesk'); const id = arrive({ checkOut: day(1) }); S().addRequest(id, 'Extra towels'); const due = stayBill(stay(id), S().settings, bd()).total
    S().addPayment({ refType: 'stay', refId: id, mode: 'cash', amount: due, ref: '', note: '' }); S().checkOut(id)
    expect(seen('housekeeping', ['/housekeeping'])).toEqual(['Room 101 needs cleaning', 'Room 101 is asking for something'])
    expect(seen('manager', ['/bookings', '/accounts'])).toEqual(expect.arrayContaining(['Booking created', 'Checked in', 'Payment received', 'Checked out']))
  })
  it('tell the kitchen about orders and the waiter about ready food', () => {
    const o = S().openOrder({ type: 'takeaway', customer: '' }); S().addItem(o, S().menu.find((m) => m.active)!.id); S().sendKot(o); expect(seen('kitchen', ['/kitchen'])).toEqual(['New order for the kitchen'])
    S().itemStatus(o, S().orders.find((x) => x.id === o)!.items.map((i) => i.id), 'ready'); expect(seen('restaurant', ['/pos'])).toEqual(['Takeaway: food is ready'])
  })
  it('say once when an item falls to its reorder level', () => {
    S().saveStockItem({ id: 'x', name: 'Oil', unit: 'L', qty: 5, min: 2, cost: 10, sections: ['Kitchen'] }); const low = (): Notice[] => news().filter((n) => n.title === 'Running low')
    S().moveStock('x', -2, 'issue', '', 'main'); expect(low()).toHaveLength(0); S().moveStock('x', -1, 'issue', '', 'main'); S().moveStock('x', -1, 'issue', '', 'main'); expect(low()).toHaveLength(1)
  })
  it('a failed action tells nobody, and the list stays short', () => {
    expect(() => book({ name: '' })).toThrow(); expect(news()).toHaveLength(0)
    for (let i = 0; i < 520; i++) S().setHk('r101', i % 2 ? 'clean' : 'dirty'); expect(news().length).toBe(500)
  })
})

describe('numbers match their records', () => {
  it('free rooms tonight', () => {
    const all = S().rooms.length; expect(freeTonight(S()).count).toBe(all); book({ roomId: undefined }); expect(freeTonight(S())).toMatchObject({ count: all - 1, waiting: 1 })
    arrive({ name: 'B', phone: '10000 90009', roomId: 'r102' }); expect(freeTonight(S()).count).toBe(all - 2); expect(freeTonight(S()).rooms.some((r) => r.number === '102')).toBe(false)
  })
  it('last night\'s rate counts rooms only, not meals', () => { arrive({ plan: 'AP' }); S().nightAudit([]); expect(dailyStats(S(), day(-1), 1)[0]).toMatchObject({ adr: 2000, sold: 1, food: 2500 }) })
})

describe('data saved by the earlier version', () => {
  const older = () => {
    S().resetDemo(); const d = JSON.parse(JSON.stringify(S())) as Record<string, any>; delete d.mealPlans; delete d.notices
    for (const s of d.stays) delete s.meal; for (const i of d.stock) { i.cat = i.sections[0]; delete i.sections } for (const s of d.stores) delete s.section; for (const r of d.requisitions) delete r.section; d.rooms[0].seenOccupied = 123
    return d
  }
  it('opens with plans, teams and stores filled in, and the same bills', () => {
    const old = older(), d = upgrade(old as unknown as Data), bill = (x: Data) => x.stays.map((s) => stayBill(s, d.settings, s.checkOut).total)
    expect(d.mealPlans).toHaveLength(4); expect(d.notices).toEqual([]); expect(d.stock.every((i) => i.sections.length === 1 && !('cat' in i))).toBe(true); expect('seenOccupied' in d.rooms[0]).toBe(false)
    expect(d.stores.map((x) => x.section)).toEqual([undefined, 'Kitchen', 'Bar', 'Housekeeping']); expect(d.requisitions.map((r) => r.section)).toEqual(['Kitchen', 'Housekeeping']); expect(bill(d)).toEqual(bill(old as unknown as Data))
    expect(upgrade(JSON.parse(JSON.stringify(d)))).toEqual(JSON.parse(JSON.stringify(d)))
  })
})
