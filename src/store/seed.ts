import type { Charge, Data, Guest, Invoice, Order, Payment, PayMode, Stay } from '../types'
import { chargeNet, nightCharges, orderBill, stayBill } from '../lib/billing'
import { addDays, dateRange, fmtDateY, r2, today, uid } from '../lib/util'
import { addDemo, mealDefaults, settingDefaults, upgrade } from './upgrade'

/** Made-up hotel so every screen has something to show. Names and numbers are fictional (phones start with 1, so they never reach anyone). */
export function seed(): Data {
  let s = 20261
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
  const bd = today()
  const at = (d: string, h: number, m = 0) => new Date(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
  const now = Date.now()

  const d = {
    version: 1, businessDate: bd,
    counters: { stay: 1000, invoice: 0, order: 0, kot: 0, event: 0, purchase: 0 },
    settings: {
      property: { name: 'Hotel Marigold', address: '14 Station Road', city: 'Pune', phone: '10000 00001', email: 'desk@hotel.example', gstin: '27AAAAA0000A1Z5', upiId: '', checkInTime: '13:00', checkOutTime: '11:00', wifi: 'Marigold-Guest', footer: 'Thank you for staying with us.' },
      tax: { roomSlabs: [{ upto: 7500, rate: 5 }, { upto: null, rate: 18 }], food: 5, hall: 18, other: 18 },
      printer: { width: 80, autoKot: false, autoBill: false },
      invoicePrefix: 'HM', creditLimit: 15000, discountAlertPct: 15, blockDirtyCheckIn: true, ...settingDefaults(),
    },
    staff: [
      { id: 'st1', name: 'Asha Kulkarni', role: 'owner', pin: '1111', active: true },
      { id: 'st2', name: 'Rohan Desai', role: 'manager', pin: '2222', active: true },
      { id: 'st3', name: 'Neha Patil', role: 'frontdesk', pin: '3333', active: true },
      { id: 'st4', name: 'Sunita Jadhav', role: 'housekeeping', pin: '4444', active: true },
      { id: 'st5', name: 'Ganesh More', role: 'housekeeping', pin: '4445', active: true },
      { id: 'st6', name: 'Imran Shaikh', role: 'restaurant', pin: '5555', active: true },
      { id: 'st7', name: 'Lakshmi Iyer', role: 'kitchen', pin: '6666', active: true },
      { id: 'st8', name: 'Prakash Joshi', role: 'accounts', pin: '7777', active: true },
    ],
    roomTypes: [
      { id: 'rt1', name: 'Standard', rate: 2200, maxAdults: 2, extraBed: 500, amenities: ['Queen bed', 'TV', 'Wi-Fi'] },
      { id: 'rt2', name: 'Deluxe', rate: 3400, maxAdults: 3, extraBed: 700, amenities: ['King bed', 'AC', 'Balcony', 'Wi-Fi'] },
      { id: 'rt3', name: 'Family', rate: 4800, maxAdults: 4, extraBed: 700, amenities: ['Two queen beds', 'AC', 'Sofa', 'Wi-Fi'] },
      { id: 'rt4', name: 'Suite', rate: 8200, maxAdults: 3, extraBed: 1000, amenities: ['King bed', 'Living room', 'Bathtub', 'AC'] },
    ],
    rooms: [], guests: [], companies: [
      { id: 'co1', name: 'Sahyadri Infotech', kind: 'corporate', gstin: '27BBBBB0000B1Z5', contact: 'Meera Rane', phone: '10000 00201', creditLimit: 100000, discountPct: 10 },
      { id: 'co2', name: 'Deccan Pharma', kind: 'corporate', gstin: '27CCCCC0000C1Z5', contact: 'Vikram Shah', phone: '10000 00202', creditLimit: 75000, discountPct: 8 },
      { id: 'co3', name: 'Konkan Travels', kind: 'agent', gstin: '', contact: 'Joel Dsouza', phone: '10000 00203', creditLimit: 50000, discountPct: 12 },
    ],
    stays: [], payments: [], invoices: [],
    menu: [], tables: [], orders: [], tableBookings: [],
    halls: [
      { id: 'h1', name: 'Rajwada Hall', capacity: 300, rate: 45000 }, { id: 'h2', name: 'Garden Lawn', capacity: 500, rate: 60000 }, { id: 'h3', name: 'Board Room', capacity: 24, rate: 8000 },
    ],
    events: [], stock: [], moves: [],
    suppliers: [{ id: 'su1', name: 'Mandai Fresh Traders', phone: '10000 00301', gstin: '' }, { id: 'su2', name: 'Shree Linen Supply', phone: '10000 00302', gstin: '' }],
    purchases: [], tickets: [], lost: [], requests: [], expenses: [], shifts: [], audits: [], enquiries: [],
    channels: [
      { id: 'c1', name: 'Booking.com', commission: 18, markup: 0, active: true }, { id: 'c2', name: 'MakeMyTrip', commission: 22, markup: 5, active: true },
      { id: 'c3', name: 'Agoda', commission: 17, markup: 0, active: true }, { id: 'c4', name: 'Goibibo', commission: 22, markup: 5, active: false },
      { id: 'c5', name: 'Airbnb', commission: 15, markup: 0, active: false },
    ],
    rates: {}, log: [], mealPlans: mealDefaults(), notices: [],
  } as unknown as Data
  const deal = (id: string) => { const { name, meals, adult, child } = d.mealPlans.find((p) => p.id === id)!; return { name, meals, adult, child } }

  const typeAt = ['rt1', 'rt1', 'rt1', 'rt2', 'rt2', 'rt2', 'rt3', 'rt4']
  for (const f of [1, 2, 3]) typeAt.forEach((t, i) => d.rooms.push({ id: `r${f}0${i + 1}`, number: `${f}0${i + 1}`, floor: f, typeId: t, hk: 'clean', hkSince: now }))

  const first = ['Aarav', 'Priya', 'Kabir', 'Sneha', 'Farhan', 'Divya', 'Manoj', 'Ritu', 'Arjun', 'Fatima', 'Nikhil', 'Pooja', 'Suresh', 'Anjali', 'Dev', 'Kavya', 'Harish', 'Zoya', 'Omkar', 'Tara']
  const last = ['Sharma', 'Naik', 'Reddy', 'Khan', 'Mehta', 'Pawar', 'Fernandes', 'Bose', 'Gupta', 'Nair', 'Singh', 'Chavan']
  const cities = ['Mumbai', 'Nashik', 'Bengaluru', 'Hyderabad', 'Nagpur', 'Delhi', 'Surat', 'Kolhapur']
  for (let i = 0; i < 90; i++) {
    const g: Guest = { id: `g${i}`, name: `${first[i % 20]} ${last[(i * 7 + Math.floor(i / 20)) % 12]}`, phone: `10000 ${String(10100 + i)}`, email: i % 3 ? '' : `guest${i}@mail.example`, city: pick(cities), nationality: i % 17 === 5 ? 'United Kingdom' : 'India', dob: addDays(bd, -int(9000, 21000)), vip: i % 14 === 3, blocked: false, preferences: i % 6 === 0 ? pick(['High floor', 'Extra pillows', 'Jain food', 'Quiet room', 'Early breakfast']) : '', notes: '' }
    if (i % 17 === 5) Object.assign(g, { idType: 'Passport', idNumber: `P${100000 + i}` })
    else if (i % 11) Object.assign(g, { idType: pick(['Aadhaar', 'Driving licence', 'Voter ID']), idNumber: `XXXX ${1000 + i * 7}` })
    d.guests.push(g)
  }

  const pay = (refType: Payment['refType'], refId: string, mode: PayMode, amount: number, date: string, ts: number, note: string) =>
    d.payments.push({ id: uid(), ts, date, refType, refId, mode, amount: r2(amount), ref: '', by: 'Neha Patil', note })
  const pend: { inv: Invoice }[] = []

  let gi = 0
  for (const [ri, room] of d.rooms.entries()) {
    const type = d.roomTypes.find((t) => t.id === room.typeId)!
    let day = -34 + (ri % 3)
    while (day < 20) {
      day += rnd() < 0.5 ? 0 : int(1, day > 2 ? 6 : 2)
      const n = pick([1, 1, 2, 2, 3, 4])
      const ci = addDays(bd, day), co = addDays(bd, day + n)
      day += n
      if (ci > addDays(bd, 18)) break
      const guest = d.guests[gi++ % 90]
      const roll = rnd()
      const source = roll < 0.24 ? 'Booking.com' : roll < 0.42 ? 'MakeMyTrip' : roll < 0.5 ? 'Agoda' : roll < 0.68 ? 'Walk-in' : roll < 0.84 ? 'Phone' : roll < 0.93 ? 'Website' : 'Corporate'
      const company = source === 'Corporate' ? d.companies[int(0, 1)] : undefined
      const rate = company ? Math.round(type.rate * (1 - company.discountPct / 100)) : type.rate
      const status: Stay['status'] = co < bd ? 'checkedout' : co === bd ? (rnd() < 0.4 ? 'checkedout' : 'checkedin') : ci < bd ? 'checkedin' : ci === bd ? (rnd() < 0.3 && !d.stays.some((x) => x.roomId === room.id && x.status === 'checkedin') ? 'checkedin' : 'reserved') : 'reserved'
      const created = at(addDays(ci, source === 'Walk-in' ? 0 : -int(1, 20)), 10)
      const st: Stay = {
        id: uid(), no: `S${++d.counters.stay}`, guestId: guest.id, companyId: company?.id, roomTypeId: type.id, roomId: status === 'reserved' && rnd() < 0.08 ? undefined : room.id,
        checkIn: ci, checkOut: co, adults: int(1, Math.min(2, type.maxAdults)), children: rnd() < 0.2 ? 1 : 0, rate, plan: pick(['EP', 'CP', 'CP', 'MAP']), source, status,
        notes: '', eta: status === 'reserved' && rnd() < 0.6 ? pick(['14:00', '16:30', '19:00', '21:30']) : '', createdAt: Math.min(created, now), charges: [],
      }
      st.meal = deal(st.plan)
      if (status === 'checkedin' || status === 'checkedout') {
        st.arrivedAt = Math.min(at(ci, int(12, 20), int(0, 59)), now - 6e5)
        const until = status === 'checkedout' ? co : bd
        for (const dt of dateRange(ci, 10)) if (dt < until) st.charges.push(...nightCharges(st, dt, d.settings, 'Night audit', at(dt, 23, 50), uid))
        const nights = st.charges.filter((c) => c.kind === 'room').length
        const extra = (kind: Charge['kind'], desc: string, amt: number, taxRate: number, sac: string) => { const dt = addDays(ci, int(0, Math.max(0, nights - 1))); if (dt < bd) st.charges.push({ id: uid(), date: dt, ts: at(dt, 20), kind, desc, qty: 1, rate: amt, discount: 0, taxRate, sac, by: 'Neha Patil' }) }
        if (rnd() < 0.45) extra('food', 'Room service', int(3, 14) * 60, 5, '996331')
        if (rnd() < 0.2) extra('laundry', 'Laundry', int(2, 6) * 50, 18, '999712')
        if (rnd() < 0.1) extra('transport', 'Airport drop', 1200, 5, '996412')
      }
      if (status === 'reserved' ? rnd() < 0.45 : rnd() < 0.7) pay('stay', st.id, source === 'Booking.com' || source === 'MakeMyTrip' ? 'ota' : pick(['upi', 'upi', 'cash', 'card']), Math.round(rate * 0.5 / 100) * 100 * (n > 1 ? 2 : 1), status === 'reserved' ? addDays(bd, -int(1, 3)) : ci, st.arrivedAt ?? now - int(20, 70) * 36e5, 'Advance')
      if (status === 'checkedout') {
        st.leftAt = co === bd ? now - int(1, 3) * 36e5 : at(co, int(8, 11), int(0, 59))
        const bill = stayBill(st, d.settings)
        const paid = d.payments.filter((p) => p.refId === st.id).reduce((t, p) => t + p.amount, 0)
        if (bill.total !== paid) pay('stay', st.id, company ? 'company' : pick(['upi', 'upi', 'cash', 'cash', 'card']), bill.total - paid, co, st.leftAt, bill.total > paid ? 'Settlement' : 'Refund')
        if (rnd() < 0.3) st.feedback = { stars: pick([3, 4, 4, 5, 5, 5]), text: pick(['Clean room, quick check-in.', 'Good breakfast.', 'Wi-Fi was slow in the evening.', 'Friendly staff.', '']), ts: st.leftAt }
        pend.push({ inv: { ...bill, no: '', date: co, ts: st.leftAt, kind: 'stay', refId: st.id, name: guest.name, phone: guest.phone, company: company?.name, gstin: company?.gstin, meta: [['Stay', st.no], ['Room', room.number], ['Arrival', fmtDateY(ci)], ['Departure', fmtDateY(co)]], paid: bill.total } })
      }
      d.stays.push(st)
    }
  }
  // A few cancellations and no-shows for the reports.
  for (let i = 0; i < 9; i++) {
    const ci = addDays(bd, -int(1, 30)); const t = pick(d.roomTypes)
    d.stays.push({ id: uid(), no: `S${++d.counters.stay}`, guestId: d.guests[80 + i].id, roomTypeId: t.id, checkIn: ci, checkOut: addDays(ci, int(1, 2)), adults: 2, children: 0, rate: t.rate, plan: 'EP', source: pick(['Booking.com', 'MakeMyTrip', 'Phone']), status: i % 3 ? 'noshow' : 'cancelled', notes: '', eta: '', createdAt: at(addDays(ci, -9), 11), charges: [], cancelReason: i % 3 ? 'Did not arrive' : 'Plan changed' })
  }

  const hkN = Object.fromEntries(d.rooms.map((r) => [r.id, r]))
  for (const st of d.stays) if (st.status === 'checkedout' && st.checkOut === bd && st.roomId) Object.assign(hkN[st.roomId], { hk: 'dirty', hkTasks: todo(d.settings.lists.cleanFull) })
  const freeNow = d.rooms.filter((r) => !d.stays.some((x) => x.roomId === r.id && x.status === 'checkedin'))
  if (freeNow[0]) Object.assign(freeNow[0], { hk: 'dirty', hkNote: 'Guest reported a smell in the bathroom', hkTasks: todo(d.settings.lists.cleanFull) })
  if (freeNow[1]) Object.assign(freeNow[1], { hk: 'cleaning', hkBy: 'st4', hkSince: now - 18 * 6e4, hkTasks: todo(d.settings.lists.cleanFull, 4) })
  const blocked = d.rooms.find((r) => !d.stays.some((x) => x.roomId === r.id && (x.status === 'checkedin' || x.status === 'reserved') && x.checkIn < addDays(bd, 3)))
  if (blocked) { Object.assign(blocked, { hk: 'blocked', hkNote: 'AC compressor being replaced' }); for (const x of d.stays) if (x.roomId === blocked.id && x.status === 'reserved') x.roomId = undefined }

  // Stock and menu
  const st = (id: string, name: string, unit: string, qty: number, min: number, cost: number, section: string) => d.stock.push({ id, name, unit, qty, min, cost, sections: [section] })
  st('i1', 'Basmati rice', 'kg', 42, 15, 95, 'Kitchen'); st('i2', 'Paneer', 'kg', 4, 5, 340, 'Kitchen'); st('i3', 'Chicken', 'kg', 11, 6, 240, 'Kitchen'); st('i4', 'Milk', 'L', 18, 10, 62, 'Kitchen')
  st('i5', 'Tea powder', 'kg', 3.2, 1, 420, 'Kitchen'); st('i6', 'Eggs', 'pc', 96, 60, 7, 'Kitchen'); st('i7', 'Cooking oil', 'L', 9, 10, 150, 'Kitchen'); st('i8', 'Mineral water 1 L', 'pc', 140, 48, 12, 'Bar')
  st('i9', 'Soft drink 300 ml', 'pc', 64, 36, 22, 'Bar'); st('i10', 'Bath towel', 'pc', 88, 60, 210, 'Housekeeping'); st('i11', 'Soap bar', 'pc', 210, 120, 8, 'Housekeeping'); st('i12', 'Bedsheet, double', 'pc', 54, 48, 480, 'Housekeeping')
  st('i13', 'Toilet roll', 'pc', 38, 60, 18, 'Housekeeping'); st('i14', 'Floor cleaner', 'L', 12, 5, 110, 'Housekeeping')
  const m = (name: string, cat: string, price: number, veg = true, recipe?: [string, number][], station: 'Kitchen' | 'Bar' = 'Kitchen') => d.menu.push({ id: `m${d.menu.length + 1}`, name, cat, price, veg, station, active: true, recipe: recipe?.map(([stockId, qty]) => ({ stockId, qty })) })
  m('Poha', 'Breakfast', 80); m('Masala dosa', 'Breakfast', 120); m('Idli sambar', 'Breakfast', 90); m('Omelette and toast', 'Breakfast', 110, false, [['i6', 2]]); m('Aloo paratha', 'Breakfast', 110)
  m('Veg pakora', 'Starters', 160, true, [['i7', 0.05]]); m('Paneer tikka', 'Starters', 280, true, [['i2', 0.2]]); m('Chicken 65', 'Starters', 320, false, [['i3', 0.25], ['i7', 0.05]]); m('Veg Manchurian', 'Starters', 220)
  m('Dal tadka', 'Main course', 190); m('Paneer butter masala', 'Main course', 290, true, [['i2', 0.18]]); m('Mix veg', 'Main course', 220); m('Butter chicken', 'Main course', 360, false, [['i3', 0.3]]); m('Chicken curry', 'Main course', 320, false, [['i3', 0.3]])
  m('Veg biryani', 'Rice and bread', 240, true, [['i1', 0.15]]); m('Chicken biryani', 'Rice and bread', 320, false, [['i1', 0.15], ['i3', 0.2]]); m('Jeera rice', 'Rice and bread', 150, true, [['i1', 0.15]]); m('Tandoori roti', 'Rice and bread', 25); m('Butter naan', 'Rice and bread', 50)
  m('Gulab jamun', 'Desserts', 90); m('Ice cream', 'Desserts', 110); m('Veg thali', 'Thali', 260); m('Chicken thali', 'Thali', 340, false, [['i3', 0.2]])
  m('Masala chai', 'Drinks', 40, true, [['i4', 0.1], ['i5', 0.004]], 'Bar'); m('Filter coffee', 'Drinks', 60, true, [['i4', 0.12]], 'Bar'); m('Fresh lime soda', 'Drinks', 90, true, undefined, 'Bar'); m('Soft drink', 'Drinks', 50, true, [['i9', 1]], 'Bar'); m('Mineral water', 'Drinks', 30, true, [['i8', 1]], 'Bar')
  for (let i = 1; i <= 8; i++) d.tables.push({ id: `t${i}`, name: `T${i}`, seats: i < 5 ? 4 : i < 7 ? 2 : 6, area: 'Dining hall' })
  for (let i = 1; i <= 4; i++) d.tables.push({ id: `g${i}`, name: `G${i}`, seats: 4, area: 'Garden' })

  const mkOrder = (date: string, ts: number): Order => {
    const o: Order = { id: uid(), no: `R${++d.counters.order}`, type: 'table', tableId: pick(d.tables).id, customer: '', items: [], discountPct: rnd() < 0.06 ? 10 : 0, status: 'settled', openedAt: ts, date, by: 'Imran Shaikh' }
    const kot = ++d.counters.kot
    for (let i = int(2, 5); i > 0; i--) { const x = pick(d.menu); if (!o.items.some((y) => y.menuId === x.id)) o.items.push({ id: uid(), menuId: x.id, name: x.name, price: x.price, qty: int(1, 3), note: '', kot, station: x.station, status: 'served', at: ts }) }
    return o
  }
  for (let k = -34; k <= 0; k++) for (let j = int(4, 8); j > 0; j--) {
    const date = addDays(bd, k); const ts = k ? at(date, int(8, 22), int(0, 59)) : now - int(1, 5) * 36e5
    const o = mkOrder(date, ts); const b = orderBill(o, d.settings)
    pay('order', o.id, pick(['upi', 'upi', 'cash', 'card']), b.total, date, ts + 3e6, '')
    pend.push({ inv: { ...b, no: '', date, ts: ts + 3e6, kind: 'order', refId: o.id, name: '', phone: '', meta: [['Order', o.no]], paid: b.total } })
    d.orders.push(o)
  }
  const live = ['t2', 't5', 'g1'].map((tid, i) => { const o = mkOrder(bd, now - [12, 26, 48][i] * 6e4); o.tableId = tid; o.status = 'open'; o.items.forEach((x, k) => { x.status = i === 0 ? 'new' : i === 1 ? (k ? 'cooking' : 'ready') : 'served' }); return o })
  live[0].items[0].note = 'Less spicy'
  d.orders.push(...live)

  // Invoice numbers follow time order within the financial year.
  const fy = (x: string) => { const y = +x.slice(0, 4), a = +x.slice(5, 7) >= 4 ? y : y - 1; return `${String(a).slice(2)}${String(a + 1).slice(2)}` }
  pend.sort((a, b) => a.inv.ts - b.inv.ts)
  for (const { inv } of pend) {
    inv.no = `${d.settings.invoicePrefix}/${fy(inv.date)}/${String(++d.counters.invoice).padStart(5, '0')}`
    d.invoices.push(inv)
    const o = d.orders.find((x) => x.id === inv.refId), sx = d.stays.find((x) => x.id === inv.refId)
    if (o) o.invoiceNo = inv.no; if (sx) sx.invoiceNo = inv.no
  }

  const ev = (title: string, type: string, status: any, day: number, hallId: string, pax: number, plate: number, contact: string, adv: number, slot: any = 'Evening') => {
    const id = uid(); const hall = d.halls.find((h) => h.id === hallId)!
    d.events.push({ id, no: `E${++d.counters.event}`, title, type, contact, phone: `10000 0040${d.counters.event}`, status, functions: [{ id: uid(), name: type === 'Wedding' ? 'Reception' : 'Main event', hallId, date: addDays(bd, day), slot, pax, plateRate: plate, hallRate: hall.rate, menu: 'Set menu A' }], extras: type === 'Wedding' ? [{ id: uid(), desc: 'Stage decoration', amount: 35000 }] : [], discount: 0, notes: '', createdAt: now - 9 * 864e5 })
    if (adv) pay('event', id, 'bank', adv, addDays(bd, -4), now - 4 * 864e5, 'Advance')
  }
  ev('Kale and Bhosale wedding', 'Wedding', 'confirmed', 6, 'h2', 350, 850, 'Mohan Kale', 150000)
  ev('Sahyadri annual meet', 'Corporate', 'confirmed', 2, 'h3', 20, 600, 'Meera Rane', 10000, 'Full day')
  ev('Ira turns five', 'Birthday', 'quoted', 11, 'h1', 90, 550, 'Rhea Sen', 0)
  ev('Alumni dinner', 'Social', 'enquiry', 19, 'h1', 160, 700, 'Dinesh Rao', 0)

  d.tickets.push(
    { id: uid(), roomId: blocked?.id, title: 'AC compressor not cooling', priority: 'urgent', status: 'doing', createdAt: now - 26 * 36e5, by: 'Rohan Desai', cost: 0 },
    { id: uid(), roomId: 'r203', title: 'Bathroom tap leaking', priority: 'normal', status: 'open', createdAt: now - 5 * 36e5, by: 'Sunita Jadhav', cost: 0 },
    { id: uid(), title: 'Lobby light flickering', priority: 'low', status: 'open', createdAt: now - 30 * 36e5, by: 'Neha Patil', cost: 0 })
  d.lost.push({ id: uid(), item: 'Black phone charger', where: 'Room 204', foundBy: 'Ganesh More', date: addDays(bd, -2), status: 'held', note: '' })
  const h1 = d.stays.find((x) => x.status === 'checkedin')
  if (h1) d.requests.push({ id: uid(), stayId: h1.id, text: 'Extra towels', ts: now - 14 * 6e4, status: 'new' })
  const cats = ['Vegetables', 'Laundry', 'Diesel', 'Repairs', 'Staff meals', 'Stationery']
  for (let k = -33; k <= 0; k += 2) d.expenses.push({ id: uid(), date: addDays(bd, k), ts: k ? at(addDays(bd, k), 12) : now - 2 * 36e5, cat: pick(cats), amount: int(4, 40) * 100, mode: pick(['cash', 'cash', 'upi']), note: '', by: 'Prakash Joshi' })
  d.purchases.push({ id: uid(), no: `P${++d.counters.purchase}`, date: addDays(bd, -3), supplierId: 'su1', items: [{ itemId: 'i1', qty: 25, cost: 95 }, { itemId: 'i3', qty: 10, cost: 240 }], total: 4775, paid: 2000, billNo: '884' })
  d.shifts.push({ id: uid(), by: 'Neha Patil', openedAt: now - 5 * 36e5, opening: 5000 })
  d.enquiries.push(
    { id: uid(), name: 'Nilesh Wagh', phone: '10000 00501', need: '12 rooms for a wedding group, 3 nights', value: 122000, stage: 'quoted', followUp: bd, owner: 'Rohan Desai', notes: '', createdAt: now - 3 * 864e5 },
    { id: uid(), name: 'Deccan Pharma', phone: '10000 00202', need: 'Yearly corporate rate contract', value: 400000, stage: 'new', followUp: addDays(bd, 1), owner: 'Asha Kulkarni', notes: '', createdAt: now - 864e5 },
    { id: uid(), name: 'Greenfield School', phone: '10000 00503', need: 'Trip of 40 students, 1 night', value: 66000, stage: 'new', followUp: addDays(bd, -1), owner: 'Neha Patil', notes: '', createdAt: now - 4 * 864e5 })
  d.tableBookings.push({ id: uid(), name: 'Salil Kapoor', phone: '10000 00601', date: bd, time: '20:00', pax: 4, tableId: 't3', status: 'booked' })
  for (let k = -7; k < 0; k++) {
    const date = addDays(bd, k); const rc = d.stays.flatMap((x) => x.charges).filter((c) => c.date === date && c.kind === 'room')
    d.audits.push({ date, ts: at(date, 23, 55), by: 'Rohan Desai', occupied: rc.length, rooms: d.rooms.length, roomRevenue: rc.reduce((t, c) => t + chargeNet(c), 0), otherRevenue: d.stays.flatMap((x) => x.charges).filter((c) => c.date === date && c.kind !== 'room').reduce((t, c) => t + chargeNet(c), 0) + d.invoices.filter((i) => i.date === date && i.kind === 'order').reduce((t, i) => t + i.taxable, 0), collections: d.payments.filter((p) => p.date === date && p.mode !== 'company').reduce((t, p) => t + p.amount, 0), posted: rc.length, noShows: 0, warnings: [] })
  }
  d.log.push({ id: uid(), ts: now - 4 * 36e5, by: 'Neha Patil', action: 'Shift opened', detail: 'Opening cash 5,000' })
  return addDemo({ ...upgrade({ ...d, purchaseOrders: [] }) })
}

const todo = (names: string[], done = 0) => names.map((name, i) => ({ name, done: i < done }))

/** Keeps setup (hotel, rooms, menu, staff) and clears all day-to-day records. */
export function emptied(d: Data): Data {
  return {
    ...d, businessDate: today(), counters: { stay: 0, invoice: 0, order: 0, kot: 0, event: 0, purchase: 0 },
    rooms: d.rooms.map((r) => ({ id: r.id, number: r.number, floor: r.floor, typeId: r.typeId, hk: 'clean', hkSince: Date.now() })),
    guests: [], companies: [], stays: [], payments: [], invoices: [], orders: [], tableBookings: [], events: [], moves: [], purchases: [], tickets: [], lost: [], requests: [],
    expenses: [], shifts: [], audits: [], enquiries: [], rates: {}, log: [], stock: d.stock.map((s) => ({ ...s, qty: 0, held: undefined, batches: undefined })), suppliers: [],
    blocks: [], shifted: [], purchaseOrders: [], requisitions: [], transfers: [], goodsReturns: [], openings: {}, vouchers: [], creditNotes: [], notices: [],
  }
}
