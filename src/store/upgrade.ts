import type { Data, Guest, MealPlan, Settings, StoreRoom } from '../types'
import { roomConflict } from '../lib/insights'
import { MAIN } from '../lib/stock'
import { addDays, r2, uid } from '../lib/util'

type Extra = Pick<Settings, 'series' | 'access' | 'payOff' | 'currencies' | 'lists' | 'feedback' | 'booking' | 'tableLimit' | 'claimInputGst' | 'tableMinutes'>
export const settingDefaults = (): Extra => ({
  series: { stay: '', order: '', event: '', sale: '' }, access: {}, payOff: [], currencies: [{ code: 'USD', rate: 88 }, { code: 'EUR', rate: 102 }, { code: 'GBP', rate: 117 }],
  lists: {
    sources: ['Walk-in', 'Phone', 'Website', 'Booking.com', 'MakeMyTrip', 'Agoda', 'Goibibo', 'Airbnb', 'Corporate', 'Travel agent'],
    segments: ['Leisure', 'Business', 'Family', 'Group', 'Long stay'], freeReasons: ['Staff meal', 'Owner’s guest', 'Complaint'],
    eventTypes: ['Wedding', 'Corporate', 'Birthday', 'Social', 'Other'], repairTypes: ['Electrical', 'Plumbing', 'AC', 'Furniture', 'Painting', 'Other'], stewards: [],
    cleanFull: ['Change bedsheets', 'Clean bathroom', 'Fresh towels', 'Refill soap and shampoo', 'Sweep and mop', 'Empty dustbins', 'Refill drinking water', 'Check minibar', 'Check for left items'],
    cleanDaily: ['Make the bed', 'Clean bathroom', 'Fresh towels', 'Sweep and mop', 'Empty dustbins', 'Refill drinking water'],
    units: ['pc', 'kg', 'g', 'L', 'ml', 'pack', 'box'], itemCats: ['Kitchen', 'Bar', 'Housekeeping', 'Maintenance', 'Office'],
  },
  feedback: { questions: ['Room and cleanliness', 'Food', 'Staff'], googleUrl: '', tripUrl: '', alertBelow: 3 },
  booking: { open: true, about: '', policy: 'Free cancellation up to 24 hours before check-in.', advancePct: 0 },
  tableLimit: 0, tableMinutes: 90, claimInputGst: false,
})
const CHARGES: Data['chargeItems'] = [
  { id: 'ch1', name: 'Laundry', kind: 'laundry', rate: 150, taxRate: 18, sac: '999712' }, { id: 'ch2', name: 'Airport drop', kind: 'transport', rate: 1200, taxRate: 5, sac: '996412' }, { id: 'ch3', name: 'Extra bed', kind: 'other', rate: 700, taxRate: 5, sac: '996311' },
  { id: 'ch4', name: 'Minibar', kind: 'minibar', rate: 200, taxRate: 5, sac: '996331' }, { id: 'ch5', name: 'Late checkout', kind: 'other', rate: 1000, taxRate: 5, sac: '996311' }, { id: 'ch6', name: 'Damage', kind: 'damage', rate: 500, taxRate: 18, sac: '999799' },
]
/** Starting prices. Each hotel sets its own in Settings, Lists. */
export const mealDefaults = (): MealPlan[] => [
  { id: 'EP', name: 'Room only (EP)', meals: [], adult: 0, child: 0 }, { id: 'CP', name: 'With breakfast (CP)', meals: ['Breakfast'], adult: 250, child: 150 },
  { id: 'MAP', name: 'Breakfast and dinner (MAP)', meals: ['Breakfast', 'Dinner'], adult: 650, child: 400 }, { id: 'AP', name: 'All meals (AP)', meals: ['Breakfast', 'Lunch', 'Dinner'], adult: 950, child: 600 },
]
/** Which team a store room belongs to. Older ones only say so in their name. */
const teamOf = (x: StoreRoom, all: string[]) => x.section ?? (x.id === MAIN ? undefined : x.station ?? all.find((c) => x.name.toLowerCase().includes(c.toLowerCase().slice(0, 9))))

/** Fills in whatever older saved data or backups do not have yet. Never changes records that are there. */
export function upgrade(old: Data): Data {
  const isOld = !old.purchaseOrders
  const base = settingDefaults()
  const s = { ...base, ...old.settings, lists: { ...base.lists, ...old.settings.lists }, series: { ...base.series, ...old.settings.series }, feedback: { ...base.feedback, ...old.settings.feedback }, booking: { ...base.booking, ...old.settings.booking } }
  const stores = (old.stores ?? [{ id: MAIN, name: 'Main store' }]).map((x) => { const section = teamOf(x, s.lists.itemCats); return section ? { ...x, section } : x })
  const d: Data = {
    ...old, settings: s, mealPlans: old.mealPlans ?? mealDefaults(), notices: old.notices ?? [],
    rooms: old.rooms.map((r) => { const { seenOccupied: _, ...x } = r as typeof r & { seenOccupied?: number }; return x }),
    stock: old.stock.map((i) => { if (i.sections) return i; const { cat, ...x } = i as typeof i & { cat?: string }; return { ...x, sections: [cat || s.lists.itemCats[0] || 'Kitchen'] } }),
    blocks: old.blocks ?? [], shifted: old.shifted ?? [], chargeItems: old.chargeItems ?? CHARGES.map((c) => ({ ...c })), outlets: old.outlets ?? [{ id: 'o1', name: 'Restaurant' }], setMenus: old.setMenus ?? [],
    stores, purchaseOrders: old.purchaseOrders ?? [], requisitions: (old.requisitions ?? []).map((r) => (r.section ? r : { ...r, section: stores.find((x) => x.id === r.storeId)?.section ?? s.lists.itemCats[0] ?? 'Kitchen' })), transfers: old.transfers ?? [], goodsReturns: old.goodsReturns ?? [],
    ledgers: old.ledgers ?? [], openings: old.openings ?? {}, vouchers: old.vouchers ?? [], creditNotes: old.creditNotes ?? [],
  }
  // Someone still looking around the demo hotel should see the new parts filled in too.
  if (isOld && old.guests.some((g) => g.id === 'g0') && old.stock.some((i) => i.id === 'i14') && old.suppliers.some((x) => x.id === 'su1')) return addDemo(structuredClone(d))
  return d
}

/** Made-up records for store rooms, purchasing, accounts and the rest. */
export function addDemo(d: Data): Data {
  const bd = d.businessDate, day = (n: number) => addDays(bd, n), noon = (n: number) => new Date(`${day(n)}T12:00:00`).getTime()
  const by = 'Prakash Joshi'
  d.settings.lists.stewards = ['Imran Shaikh', 'Vikas Pol', 'Sana Mulla']
  d.outlets = [{ id: 'o1', name: 'Restaurant' }, { id: 'o2', name: 'Garden café' }]
  for (const t of d.tables) t.outletId = t.area === 'Garden' ? 'o2' : 'o1'
  for (const m of d.menu) if (['Masala chai', 'Filter coffee', 'Ice cream'].includes(m.name)) m.prices = { o2: m.price + 20 }
  d.orders.forEach((o, i) => { o.outletId = d.tables.find((t) => t.id === o.tableId)?.outletId ?? 'o1'; o.steward = d.settings.lists.stewards[i % 3]; o.pax = 1 + (i % 4) })
  d.setMenus = [
    { id: 'sm1', name: 'Silver', rate: 550, items: 'Welcome drink, 2 starters, 2 vegetables, dal, rice, roti, 1 sweet' },
    { id: 'sm2', name: 'Gold', rate: 750, items: 'Welcome drink, 4 starters, paneer dish, 2 vegetables, dal, biryani, breads, 2 sweets, ice cream' },
    { id: 'sm3', name: 'Royal', rate: 950, items: 'Mocktails, 6 starters, live counter, paneer and chicken dishes, biryani, breads, 3 sweets, ice cream' },
  ]
  d.stores = [{ id: MAIN, name: 'Main store' }, { id: 'kit', name: 'Kitchen store', station: 'Kitchen', section: 'Kitchen' }, { id: 'bar', name: 'Bar store', station: 'Bar', section: 'Bar' }, { id: 'hk', name: 'Housekeeping store', section: 'Housekeeping' }]
  const life: Record<string, number> = { i2: 3, i3: 1, i4: 2, i6: 9, i9: 45 }
  d.stock.forEach((i, n) => {
    const team = i.sections[0]
    i.code = `ITM${String(n + 1).padStart(3, '0')}`; i.taxRate = ['Kitchen', 'Bar'].includes(team) ? 5 : 18
    const q = Math.round(Math.max(0, i.qty) * 0.3); if (q) i.held = { [{ Kitchen: 'kit', Bar: 'bar' }[team] ?? 'hk']: q }
    if (i.id === 'i8') i.sections = ['Bar', 'Housekeeping']; if (i.id === 'i14') i.sections = ['Housekeeping', 'Kitchen']
    if (life[i.id] && i.qty > 0) i.batches = [{ expiry: day(life[i.id]), qty: i.qty }]
  })
  d.suppliers.push({ id: 'su3', name: 'Shivneri Foods', phone: '10000 00303', gstin: '27DDDDD0000D1Z5' })
  const buy = (n: number, supplierId: string, billNo: string, items: [string, number, number, number][], paid: number) => {
    const tax = r2(items.reduce((t, [, q, c, r]) => t + (q * c * r) / 100, 0)), total = r2(items.reduce((t, [, q, c]) => t + q * c, 0) + tax)
    d.purchases.unshift({ id: uid(), no: `P${++d.counters.purchase}`, date: day(n), supplierId, billNo, items: items.map(([itemId, qty, cost, taxRate]) => ({ itemId, qty, cost, taxRate })), tax, total, paid })
    for (const [itemId, qty, cost] of items) d.moves.push({ id: uid(), ts: noon(n), date: day(n), itemId, qty, cost, reason: 'purchase', note: d.suppliers.find((s) => s.id === supplierId)!.name, by })
    if (paid) d.expenses.push({ id: uid(), date: day(n), ts: noon(n), cat: 'Purchases', amount: paid, mode: 'bank', note: `Bill ${billNo}`, by, supplierId })
  }
  const first = d.purchases.find((p) => p.billNo === '884')
  if (first?.paid && !d.expenses.some((e) => e.cat === 'Purchases')) d.expenses.push({ id: uid(), date: first.date, ts: noon(-3), cat: 'Purchases', amount: first.paid, mode: 'cash', note: 'Bill 884', by, supplierId: first.supplierId })
  buy(-12, 'su3', 'SF-118', [['i1', 20, 92, 5], ['i3', 8, 232, 5], ['i7', 12, 146, 5]], 3000)
  buy(-24, 'su2', '2207', [['i10', 24, 210, 18], ['i12', 12, 480, 18]], 6000)
  buy(-44, 'su2', '2154', [['i11', 200, 8, 18], ['i13', 100, 17, 18]], 1500)
  const move = (n: number, itemId: string, qty: number, reason: 'issue' | 'wastage' | 'sale', note: string, storeId?: string) => d.moves.push({ id: uid(), ts: noon(n), date: day(n), itemId, qty: -qty, cost: d.stock.find((i) => i.id === itemId)?.cost ?? 0, reason, note, by, storeId })
  move(-9, 'i11', 48, 'issue', 'Rooms, first and second floor', 'hk'); move(-6, 'i13', 24, 'issue', 'Rooms', 'hk'); move(-5, 'i4', 3, 'wastage', 'Turned sour', 'kit'); move(-4, 'i3', 6.5, 'sale', 'Used in food', 'kit'); move(-2, 'i8', 36, 'sale', 'Used in food', 'bar'); move(-1, 'i14', 2, 'issue', 'Lobby and corridors', 'hk')
  d.purchaseOrders = [
    { id: uid(), no: 'PO1', date: day(-1), due: day(1), supplierId: 'su1', items: [{ itemId: 'i2', qty: 8, cost: 340, taxRate: 5, got: 0 }, { itemId: 'i7', qty: 20, cost: 150, taxRate: 5, got: 0 }], status: 'open', note: 'Deliver before 10 am', by },
    { id: uid(), no: 'PO2', date: bd, due: day(4), supplierId: 'su2', items: [{ itemId: 'i13', qty: 120, cost: 18, taxRate: 18, got: 0 }], status: 'open', note: '', by },
  ]
  d.requisitions = [
    { id: uid(), no: 'RQ1', date: bd, section: 'Kitchen', storeId: 'kit', items: [{ itemId: 'i1', qty: 5, given: 0 }, { itemId: 'i7', qty: 2, given: 0 }], status: 'open', note: 'For the wedding trial lunch', by: 'Lakshmi Iyer', byId: 'st7' },
    { id: uid(), no: 'RQ2', date: bd, section: 'Housekeeping', storeId: 'hk', items: [{ itemId: 'i13', qty: 24, given: 0 }], status: 'open', note: '', by: 'Sunita Jadhav', byId: 'st4' },
  ]
  d.transfers = [{ id: uid(), no: 'TR1', ts: noon(-2), date: day(-2), from: MAIN, to: 'bar', items: [{ itemId: 'i9', qty: 24 }], note: '', by }]
  d.ledgers = [{ id: 'l1', name: 'Bank charges', group: 'expense' }, { id: 'l2', name: 'Interest income', group: 'income' }, { id: 'l3', name: 'Owner’s drawings', group: 'equity' }]
  d.openings = { bank: 250000, cash: 20000 }
  d.vouchers = [
    { id: uid(), no: 'V1', ts: noon(-6), date: day(-6), type: 'receipt', lines: [{ acc: 'bank', dr: 8200, cr: 0 }, { acc: 'commission', dr: 1800, cr: 0 }, { acc: 'ota', dr: 0, cr: 10000 }], note: 'Booking.com payout less commission', by },
    { id: uid(), no: 'V2', ts: noon(-5), date: day(-5), type: 'contra', lines: [{ acc: 'bank', dr: 20000, cr: 0 }, { acc: 'cash', dr: 0, cr: 20000 }], note: 'Cash deposited', by },
    { id: uid(), no: 'V3', ts: noon(-3), date: day(-3), type: 'journal', lines: [{ acc: 'l1', dr: 236, cr: 0 }, { acc: 'bank', dr: 0, cr: 236 }], note: 'Card machine rent', by },
  ]
  const inv = d.invoices.find((i) => i.kind === 'stay' && i.date === day(-4) && !i.company)
  if (inv) {
    const id = uid()
    d.creditNotes = [{ id, no: 'CN1', ts: noon(-3), date: day(-3), invoiceNo: inv.no, name: inv.name, rate: 5, taxable: 500, cgst: 12.5, sgst: 12.5, total: 525, mode: 'upi', reason: 'Hot water was not working', by: 'Rohan Desai' }]
    d.payments.push({ id: uid(), ts: noon(-3), date: day(-3), refType: 'credit', refId: id, mode: 'upi', amount: -525, ref: '', by: 'Rohan Desai', note: 'Refund for CN1' })
  }
  d.stays.forEach((s, i) => { s.segment = s.source === 'Corporate' ? 'Business' : ['Leisure', 'Family', 'Leisure', 'Business', 'Group'][i % 5]; if (['Booking.com', 'MakeMyTrip', 'Agoda'].includes(s.source)) s.ref = String(48210000 + i * 317) })
  const house = d.stays.filter((s) => s.status === 'checkedin')
  ;[['Meenal Sharma', 'XXXX 4410'], ['Rahul Naik', ''], ['Ishita Bose', 'XXXX 7718']].forEach(([name, no], i) => {
    const st = house[i * 2]; if (!st) return
    const g: Guest = { id: uid(), name, phone: '', email: '', city: d.guests.find((x) => x.id === st.guestId)?.city ?? '', nationality: 'India', vip: false, blocked: false, preferences: '', notes: '', ...(no ? { idType: 'Aadhaar', idNumber: no } : {}) }
    d.guests.push(g); st.mates = [g.id]; st.adults = Math.max(2, st.adults)
  })
  if (house[1]?.roomId) d.shifted = [{ id: uid(), ts: noon(0) - 26 * 36e5, date: day(-1), stayId: house[1].id, from: '104', to: d.rooms.find((r) => r.id === house[1].roomId)?.number ?? '', by: 'Neha Patil' }]
  const hold = d.stays.find((s) => s.status === 'reserved' && s.checkIn > day(3) && !d.payments.some((p) => p.refId === s.id))
  if (hold) hold.holdUntil = day(2)
  const room = [...d.rooms].reverse().find((r) => r.hk !== 'blocked' && !roomConflict(d, r.id, day(5), day(7)))
  if (room) d.blocks = [{ id: uid(), roomId: room.id, from: day(5), to: day(7), reason: 'Repainting', by: 'Rohan Desai' }]
  d.tickets.forEach((t, i) => { t.cat ??= ['AC', 'Plumbing', 'Electrical'][i % 3]; if (t.status !== 'done') { t.to ??= ['st5', 'st4', 'st5'][i % 3]; t.due ??= day(i) } })
  for (const s of d.stays) if (s.feedback && !s.feedback.answers) s.feedback.answers = d.settings.feedback.questions.map((q, i) => ({ q, stars: Math.max(1, Math.min(5, s.feedback!.stars + (i === 1 ? -1 : 0))) }))
  return d
}
