/**
 * Single source of truth. Screens read from here and change data only through these actions.
 * When the backend arrives, each action becomes an API call and `persist` becomes a sync layer; screens stay the same.
 */
import { create } from 'zustand'
import { persist, type PersistStorage } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { del, get as idbGet, set as idbSet } from 'idb-keyval'
import type * as T from '../types'
import { eventBill, makeBill, mealOf, nightCharges, orderBill, orderStage, paidFor, pendingNights, stayBill } from '../lib/billing'
import { blockOn, companyDue, displaced, effectiveOut, holdsRoom, roomConflict, sellable, spare } from '../lib/insights'
import { addDays, dateRange, diffDays, fmtClock, fmtDate, fmtDateY, inr, iso, r2, sum, uid } from '../lib/util'
import { inStore, MAIN, owedOn, put, runsStore, sectionsOf, sectionStore, storeName, take } from '../lib/stock'
import { NEWS, OTHER } from '../lib/notices'
import { whereOf } from '../lib/receipts'
import { CASHLIKE } from '../lib/books'
import { emptied, seed } from './seed'
import { upgrade } from './upgrade'

export const useSession = create<{ userId: string | null }>()(persist((): { userId: string | null } => ({ userId: null }), { name: 'hms-session' }))

export interface MealPrice { adult: number; child: number }
export interface NewStay {
  name: string; phone: string; email?: string; city?: string; guestId?: string; companyId?: string; roomTypeId: string; roomId?: string; rooms: number
  checkIn: string; checkOut: string; adults: number; children: number; rate: number; plan: string
  /** Prices agreed for the meal plan, if they differ from the usual ones. */
  meal?: MealPrice; source: string; notes: string; eta: string
  advance: number; advanceMode: T.PayMode; segment?: string; ref?: string; holdUntil?: string
}
export type EditStay = Omit<NewStay, 'rooms' | 'advance' | 'advanceMode'>
export type StayPatch = Partial<Pick<T.Stay, 'checkIn' | 'checkOut' | 'rate' | 'notes' | 'eta' | 'adults' | 'children' | 'plan' | 'holdUntil'>> & { meal?: MealPrice }
export interface BuyInput { supplier: string; billNo: string; paid: number; mode?: T.PayMode; items: T.BuyLine[] }
export type NewMate = Pick<T.Guest, 'name' | 'phone' | 'city' | 'nationality' | 'idType' | 'idNumber' | 'gender'>
export type NewCharge = Pick<T.Charge, 'kind' | 'desc' | 'qty' | 'rate' | 'taxRate' | 'sac'>

export interface Actions {
  createStay(n: NewStay): string[]
  /** Changes everything about a booking whose guest has not arrived yet. */
  editStay(id: string, n: EditStay): void
  updateStay(id: string, patch: StayPatch): void
  moveStay(id: string, roomId: string, checkIn: string, checkOut?: string): void
  cancelStay(id: string, reason: string, noShow?: boolean): void
  checkIn(id: string, x: { roomId: string; idType: string; idNumber: string; nationality: string; city: string }): void
  addCharge(id: string, c: NewCharge): void
  voidCharge(id: string, chargeId: string, reason: string): void
  discountStay(id: string, pct: number, reason: string): void
  addPayment(p: Pick<T.Payment, 'refType' | 'refId' | 'mode' | 'amount' | 'ref' | 'note'>): void
  checkOut(id: string): T.Invoice
  /** `tasks` says what to clean. Left out, a dirty room gets the usual list from Settings. */
  setHk(roomId: string, hk: T.HkStatus, note?: string, tasks?: string[]): void
  tickTask(roomId: string, name: string, done: boolean): void
  patchRoom(roomId: string, p: Partial<T.Room>): void

  saveGuest(g: T.Guest): void
  saveCompany(c: T.Company): void
  addMate(stayId: string, m: NewMate): void
  removeMate(stayId: string, guestId: string): void
  addBlock(b: Omit<T.RoomBlock, 'id' | 'by'>): void
  openOrder(o: Pick<T.Order, 'type' | 'tableId' | 'stayId' | 'customer'> & { fromGuest?: boolean; outletId?: string }): string
  setOrder(orderId: string, p: Pick<T.Order, 'steward' | 'pax'>): void
  addItem(orderId: string, menuId: string, delta?: number): void
  noteItem(orderId: string, itemId: string, note: string): void
  sendKot(orderId: string): { kot: number; items: T.OrderItem[] }
  itemStatus(orderId: string, itemIds: string[], status: T.OrderItem['status']): void
  voidItem(orderId: string, itemId: string, reason: string): void
  discountOrder(orderId: string, pct: number): void
  settleOrder(orderId: string, mode: T.PayMode, ref: string): T.Invoice
  postOrder(orderId: string, stayId: string): void
  closeOrder(orderId: string, how: 'cancelled' | 'nc', reason: string): void
  /** Gives back the booking as saved, with the table it was given. */
  saveTableBooking(b: T.TableBooking): T.TableBooking
  setSoldOut(menuId: string, on: boolean): void
  saveDish(m: T.MenuItem): void
  saveMealPlan(p: T.MealPlan): void
  saveEvent(e: T.HotelEvent): void
  invoiceEvent(id: string): T.Invoice
  quickSale(x: { name: string; phone: string; desc: string; qty: number; rate: number; taxRate: number; sac: string; mode: T.PayMode }): T.Invoice
  moveStock(itemId: string, qty: number, reason: T.StockMove['reason'], note: string, storeId?: string): void
  saveStockItem(i: T.StockItem): void
  addPurchase(p: BuyInput): void
  paySupplier(purchaseId: string, amount: number, mode?: T.PayMode, tds?: number, section?: string): void
  saveOrder(o: { supplier: string; due: string; note: string; items: T.BuyLine[] }): void
  receiveOrder(id: string, p: Omit<BuyInput, 'supplier'>): void
  cancelOrder(id: string): void
  requestStock(r: Pick<T.Requisition, 'section' | 'note'> & { items: Pick<T.AskLine, 'itemId' | 'qty' | 'name' | 'unit'>[] }): void
  /** `given` is the amount for each line. `null` refuses the request, or closes it if part was already given. */
  answerRequest(id: string, given: number[] | null, keepOpen?: boolean, reply?: string): void
  /** Takes back a request nobody has answered yet. */
  cancelRequest(id: string): void
  /** Adds an item someone asked for to the item list, so it can be bought and given out. */
  addAskedItem(requestId: string, line: number, item: T.StockItem): void
  /** The item asked for is already in the list under another name. */
  linkAskedItem(requestId: string, line: number, itemId: string): void
  transferStock(t: Pick<T.Transfer, 'from' | 'to' | 'note' | 'items'>): void
  makeStock(m: { itemId: string; qty: number; storeId: string; inputs: { itemId: string; qty: number }[]; note: string }): void
  openingStock(itemId: string, qty: number, cost: number): void
  returnGoods(purchaseId: string, items: { itemId: string; qty: number }[], reason: string): void
  saveVoucher(v: Pick<T.Voucher, 'type' | 'date' | 'lines' | 'note'>): void
  setOpenings(o: Record<string, number>): void
  creditNote(c: { invoiceNo: string; rate: number; taxable: number; mode: T.PayMode; reason: string }): void
  addTicket(t: Pick<T.Ticket, 'roomId' | 'title' | 'priority' | 'cat' | 'to' | 'due'>): void
  updateTicket(id: string, p: Partial<T.Ticket>): void
  saveLost(l: T.LostItem): void
  addRequest(stayId: string, text: string): void
  doneRequest(id: string): void
  addExpense(e: Pick<T.Expense, 'cat' | 'amount' | 'mode' | 'note'>): void
  openShift(opening: number): void
  closeShift(counted: number, note: string): T.Shift
  nightAudit(noShowIds: string[]): T.AuditReport
  setRate(typeId: string, date: string, o: T.RateOverride | null): void
  saveEnquiry(e: T.Enquiry): void
  updateSettings(s: T.Settings): void
  saveList<K extends 'roomTypes' | 'rooms' | 'staff' | 'tables' | 'halls' | 'channels' | 'chargeItems' | 'outlets' | 'setMenus' | 'stores' | 'ledgers' | 'suppliers'>(k: K, item: T.Data[K][number]): void
  removeFrom(k: 'rooms' | 'menu' | 'tables' | 'halls' | 'chargeItems' | 'outlets' | 'setMenus' | 'mealPlans' | 'stores' | 'ledgers' | 'blocks', id: string): void
  feedback(stayId: string, stars: number, text: string, answers?: { q: string; stars: number }[]): void
  preCheckin(stayId: string, x: { idType: string; idNumber: string; city: string; eta: string; email: string }): void
  replaceAll(d: T.Data): void
  resetDemo(): void
  startClean(): void
}

export type Store = T.Data & Actions

const KEY = 'hms-data'
// The server has no saved data: it renders with the starting state and never writes.
const inBrowser = typeof indexedDB !== 'undefined'
const bus = !inBrowser || typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(KEY)
const storage: PersistStorage<T.Data> = {
  getItem: async (k) => (inBrowser && (await idbGet(k))) || null,
  setItem: async (k, v) => { if (!inBrowser) return; await idbSet(k, v); bus?.postMessage(1) }, // tells other open tabs (kitchen screen, booking page) to refresh
  removeItem: async (k) => { if (inBrowser) await del(k) },
}

export const me = () => useStore.getState().staff.find((s) => s.id === useSession.getState().userId)
const who = () => me()?.name ?? 'Guest'
const fail = (m: string): never => { throw new Error(m) }
const need = <X,>(x: X | undefined | null, what = 'Record'): X => x ?? fail(`${what} not found`)
const upsert = <X extends { id: string }>(list: X[], item: X) => { const i = list.findIndex((x) => x.id === item.id); if (i < 0) list.push(item); else list[i] = item }
/** Adds a notification. Each person sees the ones for their own screens. `guest` marks what a guest did on the hotel's web pages. */
function tell(d: T.Data, n: Pick<T.Notice, 'kind' | 'title' | 'text' | 'to' | 'jobs'> & { guest?: boolean }) {
  const { guest, ...x } = n
  d.notices.unshift({ ...x, id: uid(), ts: Date.now(), by: guest ? 'Guest' : who(), byId: guest ? undefined : me()?.id })
  if (d.notices.length > 500) d.notices.length = 500
}
/** Keeps the activity log and tells the right people. `to` is a more exact place to open, or false when the action sends its own notification. */
const log = (d: T.Data, action: string, detail: string, risk = false, to?: string | false) => {
  d.log.unshift({ id: uid(), ts: Date.now(), by: who(), action, detail, risk })
  if (d.log.length > 3000) d.log.length = 3000
  if (to === false) return
  const [kind, usual, jobs] = NEWS[action] ?? OTHER
  tell(d, { kind, title: action, text: detail, to: to ?? usual, jobs })
}
const desk = (id: string) => `/stay-desk/${id}`
const roomNo = (d: T.Data, id?: string) => d.rooms.find((r) => r.id === id)?.number ?? '?'

/** Aadhaar rules: never store the full number. */
const maskId = (type: string, no: string) => { const n = no.replace(/\D/g, ''); return type === 'Aadhaar' && n.length >= 4 ? `XXXX XXXX ${n.slice(-4)}` : no.trim() }
/** Next number for a list of documents, such as PO7 after PO6. */
const nextNo = (list: { no: string }[], pre: string) => pre + (list.reduce((m, x) => Math.max(m, +x.no.slice(pre.length) || 0), 0) + 1)
/** GST invoice numbers: unbroken series per financial year, 16 characters at most. */
function nextInvoiceNo(d: T.Data, kind: T.Invoice['kind']) {
  const y = +d.businessDate.slice(0, 4), a = +d.businessDate.slice(5, 7) >= 4 ? y : y - 1
  const pre = `${d.settings.series[kind] || d.settings.invoicePrefix}/${String(a).slice(2)}${String(a + 1).slice(2)}/`
  const last = d.invoices.reduce((m, i) => (i.no.startsWith(pre) ? Math.max(m, +i.no.slice(pre.length)) : m), 0)
  d.counters.invoice = last + 1
  return pre + String(last + 1).padStart(5, '0')
}
function pushPayment(d: T.Data, p: Pick<T.Payment, 'refType' | 'refId' | 'mode' | 'amount' | 'ref' | 'note'>) {
  d.payments.push({ ...p, amount: r2(p.amount), id: uid(), ts: Date.now(), date: d.businessDate, by: who() })
}
function postNights(d: T.Data, st: T.Stay, until: string, by: string) {
  const list = pendingNights(st, until)
  for (const n of list) st.charges.push(...nightCharges(st, n, d.settings, by, Date.now(), uid))
  return list.length
}
/** The meal plan as agreed for one booking. A plan that no longer exists adds nothing. */
function dealFor(d: T.Data, id: string, price?: MealPrice): T.MealDeal | undefined {
  const p = d.mealPlans.find((x) => x.id === id)
  if (!p) return undefined
  const adult = price?.adult ?? p.adult, child = price?.child ?? p.child
  if (!(adult >= 0) || !(child >= 0)) fail('Check the meal plan prices')
  return { name: p.name, meals: [...p.meals], adult: r2(adult), child: r2(child) }
}
/** Counts of people on a booking, checked against the guests already named in the room. */
function assertPeople(adults: number, children: number, st?: T.Stay) {
  if (!(adults >= 1) || !(children >= 0) || adults % 1 || children % 1) fail('Enter at least one adult')
  const named = 1 + (st?.mates?.length ?? 0)
  if (adults + children < named) fail(`${named} guests are named in this room. Remove one first.`)
}
/** The guest a booking is for: the one chosen, the same name and phone from before, or a new one. */
function guestFor(d: T.Data, n: Pick<NewStay, 'name' | 'phone' | 'email' | 'city' | 'guestId'>) {
  const phone = n.phone.replace(/\D/g, ''), name = n.name.trim()
  let g = d.guests.find((x) => x.id === n.guestId) ?? (phone ? d.guests.find((x) => x.phone.replace(/\D/g, '') === phone && x.name.toLowerCase() === name.toLowerCase()) : undefined)
  if (g?.blocked) fail(`${g.name} is on the do-not-host list`)
  if (!g) {
    d.guests.push({ id: uid(), name, phone: n.phone, email: n.email ?? '', city: n.city ?? '', nationality: 'India', vip: false, blocked: false, preferences: '', notes: '' })
    g = d.guests.at(-1)!
  } else { if (n.email && !g.email) g.email = n.email; if (n.city && !g.city) g.city = n.city }
  return g
}
const assertFree = (d: T.Data, roomId: string, from: string, to: string, except?: string) => {
  const c = roomConflict(d, roomId, from, to, except)
  if (c) fail(`Room ${roomNo(d, roomId)} is taken from ${fmtDate(c.checkIn)} to ${fmtDate(c.checkOut)} (${c.no})`)
  const b = blockOn(d, roomId, from, to)
  if (b) fail(`Room ${roomNo(d, roomId)} is kept off sale from ${fmtDate(b.from)} to ${fmtDate(b.to)}. ${b.reason}`)
}
const todo = (names: string[]): T.CleanTask[] => names.map((name) => ({ name, done: false }))
/** Marks a room for cleaning with the right list: the full one after a guest leaves, the short one while they stay. */
function soil(d: T.Data, r: T.Room, left: boolean) {
  const l = d.settings.lists
  Object.assign(r, { hk: 'dirty', hkSince: Date.now(), hkBy: undefined, hkTasks: todo(left ? l.cleanFull : l.cleanDaily) })
}
/** Every added night needs a room of that type for each booking, including the ones without a room number yet. */
function assertSpare(d: T.Data, st: T.Stay, typeId: string, from: string, to: string) {
  const added = dateRange(from, Math.max(0, diffDays(from, to))).filter((n) => n >= d.businessDate && !(typeId === st.roomTypeId && n >= st.checkIn && n < st.checkOut))
  const full = added.find((n) => spare(d, typeId, [n], st.id) < 1)
  if (full) fail(`All ${d.roomTypes.find((t) => t.id === typeId)?.name} rooms are booked on ${fmtDate(full)}`)
}
/** Finds another free room of the same type, or leaves the booking without a room number. */
function reseat(d: T.Data, st: T.Stay) {
  const r = d.rooms.find((x) => x.typeId === st.roomTypeId && x.hk !== 'blocked' && x.id !== st.roomId && !blockOn(d, x.id, st.checkIn, st.checkOut) && !roomConflict(d, x.id, st.checkIn, st.checkOut, st.id))
  st.roomId = r?.id
  return r
}
/** Moves bookings out of a room that goes off sale. */
function clearRoom(d: T.Data, roomId: string, from: string, to?: string) {
  for (const x of displaced(d, roomId, from, to)) {
    x.stay.roomId = x.to?.id
    log(d, 'Booking moved', `${x.stay.no}: room ${roomNo(d, roomId)} goes off sale, ${x.to ? `now room ${x.to.number}` : 'needs a room'}`, !x.to)
  }
}
const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
/** A booking that holds this table at this time. */
const tableClash = (d: T.Data, tableId: string, b: Pick<T.TableBooking, 'id' | 'date' | 'time'>) =>
  d.tableBookings.find((x) => x.id !== b.id && x.status === 'booked' && x.tableId === tableId && x.date === b.date && Math.abs(mins(x.time) - mins(b.time)) < d.settings.tableMinutes)

/** Someone is physically in the room, even if they were due out already. */
const assertEmpty = (d: T.Data, roomId: string, except: string) => {
  const c = d.stays.find((s) => s.id !== except && s.roomId === roomId && s.status === 'checkedin')
  if (c) fail(`${c.no} has not checked out of room ${roomNo(d, roomId)} yet`)
}

/** One item list for the whole hotel, so the same thing never exists twice. */
function checkItem(d: T.Data, i: T.StockItem) {
  const name = i.name.trim().toLowerCase()
  if (!name) fail('Enter a name')
  if (!i.sections.length) fail('Choose who uses this item')
  if (!(i.min >= 0) || !(i.cost >= 0)) fail('Check the reorder level and the cost')
  if (d.stock.some((x) => x.id !== i.id && x.name.trim().toLowerCase() === name)) fail(`${i.name.trim()} is already in the item list`)
}
/** Takes stock out, and says so the moment it falls to its reorder level. */
function use(d: T.Data, s: T.StockItem, qty: number, storeId = MAIN) {
  const fine = s.qty > s.min
  take(s, qty, storeId)
  if (fine && s.qty <= s.min) tell(d, { kind: 'stock', title: 'Running low', text: `${s.name}: ${s.qty} ${s.unit} left`, to: '/stock?show=low', jobs: ['manager', 'accounts'] })
}
/** The store room of a team. It is made the first time that team asks for something. */
function storeOf(d: T.Data, section: string) {
  const have = sectionStore(d, section)
  if (have) return have
  const station = (section === 'Kitchen' || section === 'Bar') && !d.stores.some((x) => x.station === section) ? section : undefined
  d.stores.push({ id: uid(), name: `${section} store`, section, station })
  return d.stores.at(-1)!
}
/** Ties an asked-for line to an item in the list, and lets that team use the item from now on. */
function tie(l: T.AskLine, item: T.StockItem, section: string) {
  if (!item.sections.includes(section)) item.sections.push(section)
  Object.assign(l, { itemId: item.id, name: undefined, unit: l.unit && l.unit !== item.unit ? l.unit : undefined })
}
/** The page and the job that hear back about a request. */
const TEAM_PAGE: Record<string, [string, T.Role]> = { Kitchen: ['/kitchen?tab=items', 'kitchen'], Bar: ['/pos?tab=items', 'restaurant'], Restaurant: ['/pos?tab=items', 'restaurant'], Housekeeping: ['/housekeeping?tab=items', 'housekeeping'] }
const answer = (d: T.Data, r: T.Requisition, title: string, text: string) => { const [to, job] = TEAM_PAGE[r.section] ?? ['/stock?tab=requests', 'manager']; tell(d, { kind: 'stock', title, text, to, jobs: [job] }) }
/** Books goods in: stock, cost, the supplier's bill and any payment. */
function bookGoods(d: T.Data, su: T.Supplier, p: Omit<BuyInput, 'supplier'>, orderId?: string) {
  const items = p.items.filter((i) => i.itemId && i.qty > 0)
  if (!items.length) fail('Add at least one item')
  const tax = r2(sum(items, (i) => (i.qty * i.cost * (i.taxRate ?? 0)) / 100)), total = r2(sum(items, (i) => i.qty * i.cost) + tax)
  if (items.some((i) => !(i.cost >= 0) || !((i.taxRate ?? 0) >= 0))) fail('Check the cost and GST of each item')
  if (!(p.paid >= 0) || p.paid > total) fail('Paid amount is more than the bill')
  const no = `P${++d.counters.purchase}`
  d.purchases.push({ id: uid(), no, date: d.businessDate, supplierId: su.id, items, tax, total, paid: p.paid, billNo: p.billNo, orderId })
  for (const i of items) {
    // GST that cannot be claimed back is part of what the item costs.
    const cost = r2(i.cost * (1 + (d.settings.claimInputGst ? 0 : i.taxRate ?? 0) / 100))
    put(need(d.stock.find((x) => x.id === i.itemId), 'Item'), i.qty, cost, MAIN, i.expiry || undefined)
    d.moves.push({ id: uid(), ts: Date.now(), date: d.businessDate, itemId: i.itemId, qty: i.qty, cost, reason: 'purchase', note: su.name, by: who() })
  }
  if (p.paid) d.expenses.push({ id: uid(), date: d.businessDate, ts: Date.now(), cat: 'Purchases', amount: p.paid, mode: p.mode ?? 'cash', note: `Bill ${p.billNo || no}`, by: who(), supplierId: su.id })
  log(d, 'Purchase recorded', `${su.name} ${inr(total)}`)
}
function supplierNamed(d: T.Data, name: string) {
  if (!name.trim()) fail('Enter the supplier')
  let su = d.suppliers.find((s) => s.name.toLowerCase() === name.trim().toLowerCase())
  if (!su) { d.suppliers.push({ id: uid(), name: name.trim(), phone: '', gstin: '' }); su = d.suppliers.at(-1)! }
  return su
}
function doTransfer(d: T.Data, t: Pick<T.Transfer, 'from' | 'to' | 'note' | 'items'>, quiet = false) {
  if (t.from === t.to) fail('Choose two different stores')
  if (![t.from, t.to].every((id) => d.stores.some((x) => x.id === id))) fail('Choose two stores')
  const team = quiet ? undefined : d.stores.find((x) => x.id === t.to)?.section, wrong = team && t.items.map((i) => (i.qty > 0 ? d.stock.find((x) => x.id === i.itemId) : undefined)).find((x) => x && !x.sections.includes(team))
  if (wrong) fail(`${wrong.name} is not set up for ${team}. Change who uses it first.`)
  const items = t.items.filter((i) => i.itemId && i.qty > 0)
  if (!items.length) fail('Add at least one item')
  for (const i of items) {
    const s = need(d.stock.find((x) => x.id === i.itemId), 'Item'), have = inStore(s, t.from)
    if (i.qty > have) fail(`Only ${have} ${s.unit} of ${s.name} in ${storeName(d, t.from)}`)
    s.held ??= {}
    if (t.from !== MAIN) s.held[t.from] = r2(have - i.qty)
    if (t.to !== MAIN) s.held[t.to] = r2((s.held[t.to] ?? 0) + i.qty)
  }
  d.transfers.push({ id: uid(), no: nextNo(d.transfers, 'TR'), ts: Date.now(), date: d.businessDate, from: t.from, to: t.to, items, note: t.note, by: who() })
  log(d, 'Stock transferred', `${storeName(d, t.from)} to ${storeName(d, t.to)}`, false, quiet ? false : undefined)
}

export const useStore = create<Store>()(persist(immer((set, get) => {
  /** Runs a change as one step: if anything throws, nothing is saved. */
  const act = <R,>(fn: (d: T.Data) => R): R => { let r!: R; set((d) => { r = fn(d as T.Data) }); return r }
  const stayOf = (d: T.Data, id: string) => need(d.stays.find((s) => s.id === id), 'Stay')
  const orderOf = (d: T.Data, id: string) => { const o = need(d.orders.find((x) => x.id === id), 'Order'); if (o.status !== 'open') fail('This order is already closed'); return o }
  const issue = (d: T.Data, i: Omit<T.Invoice, 'no' | 'date' | 'ts'>) => {
    const inv: T.Invoice = { ...i, no: nextInvoiceNo(d, i.kind), date: d.businessDate, ts: Date.now() }
    d.invoices.push(inv)
    return structuredClone(inv)
  }

  return {
    ...seed(),

    createStay: (n) => act((d) => {
      if (!n.name.trim()) fail('Enter the guest name')
      if (diffDays(n.checkIn, n.checkOut) < 1) fail('Checkout must be after check-in')
      if (n.checkIn < d.businessDate) fail('Check-in cannot be before the current hotel date')
      if (!(n.rooms >= 1) || !(n.rate >= 0)) fail('Check the number of rooms and the rate')
      if (!(n.advance >= 0)) fail('Check the advance')
      assertPeople(n.adults, n.children)
      if (n.roomId) assertFree(d, n.roomId, n.checkIn, n.checkOut)
      const left = sellable(d, n.roomTypeId, n.checkIn, n.checkOut)
      if (n.rooms > left) fail(left ? `Only ${left} of this room type left for these dates` : 'This room type is full for these dates')
      const g = guestFor(d, n)
      const groupId = n.rooms > 1 ? uid() : undefined
      const ids: string[] = []
      for (let i = 0; i < n.rooms; i++) {
        const st: T.Stay = {
          id: uid(), no: `S${++d.counters.stay}`, groupId, guestId: g.id, companyId: n.companyId || undefined, roomTypeId: n.roomTypeId, roomId: i === 0 ? n.roomId : undefined,
          checkIn: n.checkIn, checkOut: n.checkOut, adults: n.adults, children: n.children, rate: n.rate, plan: n.plan, meal: dealFor(d, n.plan, n.meal), source: n.source, status: 'reserved', notes: n.notes, eta: n.eta, createdAt: Date.now(), charges: [],
          segment: n.segment || undefined, ref: n.ref || undefined, holdUntil: (n.advance <= 0 && n.holdUntil) || undefined,
        }
        d.stays.push(st)
        ids.push(st.id)
        if (i === 0 && n.advance > 0) pushPayment(d, { refType: 'stay', refId: st.id, mode: n.advanceMode, amount: n.advance, ref: '', note: 'Advance' })
      }
      log(d, 'Booking created', `${g.name}, ${n.checkIn} to ${n.checkOut}, ${n.rooms} room(s), ${n.source}`, false, false)
      tell(d, { kind: 'booking', title: n.source === 'Website' ? 'New online booking' : 'Booking created', text: `${g.name}, ${fmtDate(n.checkIn)} to ${fmtDate(n.checkOut)}, ${n.source}`, to: desk(ids[0]), guest: n.source === 'Website' })
      return ids
    }),
    editStay: (id, n) => act((d) => {
      const st = stayOf(d, id), bd = d.businessDate
      if (st.status !== 'reserved') fail('Only bookings whose guest has not arrived can be edited')
      if (!n.name.trim()) fail('Enter the guest name')
      if (diffDays(n.checkIn, n.checkOut) < 1) fail('Checkout must be after check-in')
      if (n.checkIn !== st.checkIn && n.checkIn < bd) fail('Cannot move a booking into the past')
      if (!(n.rate >= 0)) fail('Check the rate')
      assertPeople(n.adults, n.children, st)
      const type = need(d.roomTypes.find((t) => t.id === n.roomTypeId), 'Room type')
      const moved = n.checkIn !== st.checkIn || n.checkOut !== st.checkOut || n.roomTypeId !== st.roomTypeId
      if (n.roomId && (moved || n.roomId !== st.roomId)) {
        const room = need(d.rooms.find((r) => r.id === n.roomId), 'Room')
        if (room.typeId !== type.id) fail(`Room ${room.number} is not a ${type.name} room`)
        if (room.hk === 'blocked') fail(`Room ${room.number} is blocked`)
        assertFree(d, room.id, n.checkIn, n.checkOut, id)
      }
      if (moved) {
        assertSpare(d, st, type.id, n.checkIn, n.checkOut)
        const shut = dateRange(n.checkIn, diffDays(n.checkIn, n.checkOut)).find((x) => d.rates[`${type.id}|${x}`]?.closed && !(type.id === st.roomTypeId && x >= st.checkIn && x < st.checkOut))
        if (shut) fail(`${type.name} is closed for sale on ${fmtDate(shut)}`)
      }
      const companyId = n.companyId || undefined
      if (companyId !== st.companyId && d.payments.some((p) => p.refId === id && p.mode === 'company')) fail('Part of this booking is billed to the company, so the company cannot change')
      const old = need(d.guests.find((x) => x.id === st.guestId), 'Guest'), was: string[] = []
      const note = (what: string, a: string | number, b: string | number) => { if (a !== b) was.push(`${what} ${a} to ${b}`) }
      note('guest', old.name, n.name.trim())
      let g = old
      if (n.guestId === old.id) Object.assign(old, { name: n.name.trim(), phone: n.phone, email: n.email ?? '', city: n.city ?? '' })
      else { g = guestFor(d, n); st.mates = st.mates?.filter((x) => x !== g.id); st.preCheckin = undefined }
      if (g.blocked) fail(`${g.name} is on the do-not-host list`)
      const meal = dealFor(d, n.plan, n.meal) ?? st.meal, before = mealOf(d, st)
      note('dates', `${fmtDate(st.checkIn)}–${fmtDate(st.checkOut)}`, `${fmtDate(n.checkIn)}–${fmtDate(n.checkOut)}`)
      note('type', d.roomTypes.find((t) => t.id === st.roomTypeId)?.name ?? '?', type.name)
      note('room', st.roomId ? roomNo(d, st.roomId) : 'none', n.roomId ? roomNo(d, n.roomId) : 'none')
      note('rate', inr(st.rate), inr(n.rate)); note('adults', st.adults, n.adults); note('children', st.children, n.children)
      note('meal plan', before.name, meal?.name ?? n.plan); note('meals', inr(before.adult) + '/' + inr(before.child), inr(meal?.adult ?? 0) + '/' + inr(meal?.child ?? 0)); note('source', st.source, n.source)
      const cheaper = n.rate < st.rate
      Object.assign(st, {
        guestId: g.id, companyId, roomTypeId: type.id, roomId: n.roomId || undefined, checkIn: n.checkIn, checkOut: n.checkOut, adults: n.adults, children: n.children, rate: n.rate, plan: n.plan, meal,
        source: n.source, notes: n.notes, eta: n.eta, segment: n.segment || undefined, ref: n.ref || undefined, holdUntil: (paidFor(d, id) <= 0 && n.holdUntil) || undefined,
      })
      log(d, 'Booking changed', `${st.no}, ${g.name}: ${was.join(', ') || 'details'}`, cheaper, desk(id))
    }),
    updateStay: (id, { meal, ...p }) => act((d) => {
      const st = stayOf(d, id), from = p.checkIn ?? st.checkIn, to = p.checkOut ?? st.checkOut
      if (!holdsRoom(st)) fail('This booking is already closed')
      if (from !== st.checkIn || to !== st.checkOut) {
        if (to <= from) fail('Checkout must be after check-in')
        if (from !== st.checkIn && st.status !== 'reserved') fail('The guest has already checked in, so the arrival date is fixed. You can change the room.')
        if (from !== st.checkIn && from < d.businessDate) fail('Cannot move a booking into the past')
        if (st.roomId) assertFree(d, st.roomId, from, to, id)
        assertSpare(d, st, st.roomTypeId, from, to)
        log(d, 'Dates changed', `${st.no}: ${fmtDate(st.checkIn)}–${fmtDate(st.checkOut)} to ${fmtDate(from)}–${fmtDate(to)}`, false, desk(id))
      }
      if (p.rate !== undefined && p.rate !== st.rate) {
        if (!(p.rate >= 0)) fail('Check the rate')
        log(d, 'Rate changed', `${st.no}: ${inr(st.rate)} to ${inr(p.rate)}`, p.rate < st.rate, desk(id))
      }
      if (p.adults !== undefined || p.children !== undefined) assertPeople(p.adults ?? st.adults, p.children ?? st.children, st)
      if (p.plan !== undefined || meal) {
        const was = mealOf(d, st), now = dealFor(d, p.plan ?? st.plan, meal)
        if (now && (now.name !== was.name || now.adult !== was.adult || now.child !== was.child)) {
          log(d, 'Meal plan changed', `${st.no}: ${was.name} to ${now.name}`, false, desk(id))
          st.meal = now
        }
      }
      Object.assign(st, p)
    }),
    moveStay: (id, roomId, checkIn, checkOut) => act((d) => {
      const st = stayOf(d, id)
      if (!holdsRoom(st)) fail('Only current or upcoming stays can be moved')
      const room = need(d.rooms.find((r) => r.id === roomId), 'Room')
      if (room.hk === 'blocked') fail(`Room ${room.number} is blocked`)
      const inHouse = st.status === 'checkedin'
      if (inHouse && checkIn !== st.checkIn) fail('The guest has already checked in, so the arrival date is fixed. You can change the room.')
      if (!inHouse && checkIn < d.businessDate) fail('Cannot move a booking into the past')
      const out = checkOut ?? addDays(checkIn, diffDays(st.checkIn, st.checkOut))
      assertFree(d, roomId, inHouse ? d.businessDate : checkIn, effectiveOut({ ...st, checkOut: out }, d.businessDate), id)
      assertSpare(d, st, room.typeId, inHouse ? d.businessDate : checkIn, out)
      if (inHouse && st.roomId !== roomId) {
        assertEmpty(d, roomId, id)
        if (d.settings.blockDirtyCheckIn && room.hk !== 'clean') fail(`Room ${room.number} is not clean yet`)
        const old = d.rooms.find((r) => r.id === st.roomId)
        if (old) { soil(d, old, true); tell(d, { kind: 'rooms', title: `Room ${old.number} needs cleaning`, text: `The guest moved to room ${room.number}`, to: '/housekeeping' }) }
        d.shifted.push({ id: uid(), ts: Date.now(), date: d.businessDate, stayId: id, from: old?.number ?? '', to: room.number, by: who() })
      }
      log(d, st.roomId === roomId ? 'Booking moved' : 'Room changed', `${st.no}: room ${roomNo(d, st.roomId)} to ${room.number}, ${checkIn} to ${out}`, false, desk(id))
      Object.assign(st, { roomId, roomTypeId: room.typeId, checkIn, checkOut: out })
    }),
    cancelStay: (id, reason, noShow) => act((d) => {
      const st = stayOf(d, id)
      if (st.status !== 'reserved') fail('Only upcoming bookings can be cancelled')
      st.status = noShow ? 'noshow' : 'cancelled'
      st.cancelReason = reason
      log(d, noShow ? 'Marked no-show' : 'Booking cancelled', `${st.no}: ${reason}`, true, desk(id))
    }),
    checkIn: (id, x) => act((d) => {
      const st = stayOf(d, id)
      if (st.status !== 'reserved') fail('This guest is already checked in')
      if (st.checkIn > d.businessDate) fail(`This booking starts on ${st.checkIn}. Move it to today first.`)
      const room = need(d.rooms.find((r) => r.id === x.roomId), 'Room')
      if (room.hk === 'blocked' || (d.settings.blockDirtyCheckIn && room.hk !== 'clean')) fail(`Room ${room.number} is not ready`)
      if (st.checkOut <= d.businessDate) st.checkOut = addDays(d.businessDate, 1)
      assertEmpty(d, room.id, id)
      assertFree(d, room.id, d.businessDate, st.checkOut, id)
      assertSpare(d, st, room.typeId, d.businessDate, st.checkOut)
      const g = need(d.guests.find((q) => q.id === st.guestId), 'Guest')
      if (g.blocked) fail(`${g.name} is on the do-not-host list`)
      Object.assign(g, { idType: x.idType, idNumber: maskId(x.idType, x.idNumber), nationality: x.nationality, city: x.city })
      Object.assign(st, { status: 'checkedin', roomId: room.id, roomTypeId: room.typeId, arrivedAt: Date.now(), checkIn: d.businessDate, holdUntil: undefined })
      log(d, 'Checked in', `${g.name}, room ${room.number}`, false, desk(id))
    }),
    addCharge: (id, c) => act((d) => {
      const st = stayOf(d, id)
      if (st.status !== 'checkedin') fail('Charges can only be added while the guest is staying')
      if (!(c.qty > 0) || !(c.rate > 0)) fail('Enter a quantity and price above zero')
      st.charges.push({ ...c, id: uid(), date: d.businessDate, ts: Date.now(), discount: 0, by: who() })
      log(d, 'Charge added', `${st.no}: ${c.desc} ${inr(c.qty * c.rate)}`, false, desk(id))
    }),
    voidCharge: (id, cid, reason) => act((d) => {
      const st = stayOf(d, id)
      if (st.status !== 'checkedin') fail('This bill is already closed')
      const c = need(st.charges.find((x) => x.id === cid), 'Charge')
      c.voided = reason
      log(d, 'Charge removed', `${st.no}: ${c.desc} ${inr(c.qty * c.rate)}. ${reason}`, true, desk(id))
    }),
    discountStay: (id, pct, reason) => act((d) => {
      const st = stayOf(d, id)
      if (st.status !== 'checkedin') fail('Discounts can only be given while the guest is staying')
      if (!(pct >= 0 && pct <= 100)) fail('Discount must be between 0 and 100%')
      postNights(d, st, d.businessDate, who())
      for (const c of st.charges) if (c.kind === 'room' && !c.voided) c.discount = r2((c.qty * c.rate * pct) / 100)
      log(d, 'Room discount', `${st.no}: ${pct}%. ${reason}`, pct >= d.settings.discountAlertPct, desk(id))
    }),
    addPayment: (p) => act((d) => {
      if (!p.amount || !Number.isFinite(p.amount)) fail('Enter an amount')
      if (p.refType === 'stay') {
        const st = stayOf(d, p.refId)
        if (p.mode === 'company') {
          const co = need(d.companies.find((c) => c.id === st.companyId), 'Company for this booking')
          if (p.amount > 0 && companyDue(d, co.id) + p.amount > co.creditLimit) fail(`${co.name} would go over its credit limit of ${inr(co.creditLimit)}`)
        }
      }
      if (p.refType === 'company' && p.mode === 'company') fail('Choose how the company paid')
      pushPayment(d, p)
      if (p.refType === 'stay' && p.amount > 0) stayOf(d, p.refId).holdUntil = undefined
      log(d, p.amount < 0 ? 'Refund given' : 'Payment received', `${inr(Math.abs(p.amount))} by ${p.mode}. ${p.note}`, p.amount < 0, p.refType === 'stay' ? desk(p.refId) : undefined)
    }),
    checkOut: (id) => act((d) => {
      const st = stayOf(d, id)
      if (st.status !== 'checkedin') fail('This guest is not checked in')
      if (d.orders.some((o) => o.status === 'open' && o.stayId === id)) fail('There is an open food order for this room. Post or close it first.')
      postNights(d, st, d.businessDate, who())
      const bill = stayBill(st, d.settings), paid = paidFor(d, id)
      if (bill.total !== paid) fail(bill.total > paid ? `${inr(r2(bill.total - paid))} is still to be paid` : `Refund ${inr(r2(paid - bill.total))} before checkout`)
      const g = need(d.guests.find((x) => x.id === st.guestId), 'Guest'), co = d.companies.find((c) => c.id === st.companyId)
      st.checkOut = d.businessDate > st.checkIn ? d.businessDate : addDays(st.checkIn, 1)
      const inv = issue(d, { ...bill, kind: 'stay', refId: id, name: g.name, phone: g.phone, company: co?.name, gstin: co?.gstin, paid, meta: [['Stay', st.no], ['Room', roomNo(d, st.roomId)], ['Arrival', fmtDateY(st.checkIn)], ['Departure', fmtDateY(d.businessDate)]] })
      Object.assign(st, { status: 'checkedout', leftAt: Date.now(), invoiceNo: inv.no })
      const room = d.rooms.find((r) => r.id === st.roomId)
      if (room) { soil(d, room, true); tell(d, { kind: 'rooms', title: `Room ${room.number} needs cleaning`, text: 'The guest has checked out', to: '/housekeeping' }) }
      for (const r of d.requests) if (r.stayId === id && r.status === 'new') Object.assign(r, { status: 'done', doneAt: Date.now() })
      log(d, 'Checked out', `${g.name}, room ${roomNo(d, st.roomId)}, ${inv.no}`, false, desk(id))
      return inv
    }),

    setHk: (roomId, hk, note, tasks) => act((d) => {
      const r = need(d.rooms.find((x) => x.id === roomId), 'Room')
      if (hk === 'blocked' && d.stays.some((s) => s.roomId === roomId && s.status === 'checkedin')) fail('A guest is staying in this room')
      const was = r.hk
      if (hk === 'dirty' && (tasks || was === 'clean' || was === 'blocked' || !r.hkTasks)) soil(d, r, !d.stays.some((s) => s.roomId === roomId && s.status === 'checkedin'))
      r.hk = hk; r.hkSince = Date.now()
      if (tasks) r.hkTasks = todo(tasks)
      if (hk === 'clean' || hk === 'blocked') r.hkTasks = undefined
      if (note !== undefined) r.hkNote = note
      else if (hk === 'clean' || was === 'blocked') r.hkNote = ''
      if (hk === 'cleaning') r.hkBy = useSession.getState().userId ?? undefined
      if (hk === 'blocked') clearRoom(d, roomId, d.businessDate)
      log(d, 'Room status', `Room ${r.number}: ${hk}${note ? `. ${note}` : ''}`, false, false)
      tell(d, { kind: 'rooms', title: `Room ${r.number} ${{ clean: 'is ready', dirty: 'needs cleaning', cleaning: 'is being cleaned', inspect: 'is cleaned and needs a check', blocked: 'is off sale' }[hk]}`, text: note ?? '', to: '/housekeeping' })
    }),
    tickTask: (roomId, name, done) => act((d) => { need(need(d.rooms.find((x) => x.id === roomId), 'Room').hkTasks?.find((t) => t.name === name), 'Task').done = done }),
    patchRoom: (roomId, p) => act((d) => { Object.assign(need(d.rooms.find((x) => x.id === roomId), 'Room'), p) }),

    saveGuest: (g) => act((d) => { if (!g.name.trim()) fail('Enter a name'); upsert(d.guests, g); log(d, 'Guest updated', g.name) }),
    saveCompany: (c) => act((d) => { if (!c.name.trim()) fail('Enter a name'); upsert(d.companies, c); log(d, 'Company updated', c.name) }),

    addMate: (sid, m) => act((d) => {
      const st = stayOf(d, sid)
      if (!m.name.trim()) fail('Enter the guest name')
      const phone = m.phone.replace(/\D/g, '')
      let g = phone ? d.guests.find((x) => x.phone.replace(/\D/g, '') === phone && x.name.toLowerCase() === m.name.trim().toLowerCase()) : undefined
      if (g?.blocked) fail(`${g.name} is on the do-not-host list`)
      if (g && (g.id === st.guestId || st.mates?.includes(g.id))) fail(`${g.name} is already in this room`)
      const seen = { idType: m.idNumber ? m.idType : undefined, idNumber: m.idNumber ? maskId(m.idType ?? '', m.idNumber) : undefined, gender: m.gender || undefined }
      if (!g) { g = { id: uid(), email: '', vip: false, blocked: false, preferences: '', notes: '', name: m.name.trim(), phone: m.phone, city: m.city, nationality: m.nationality, ...seen }; d.guests.push(g) } else if (m.idNumber) Object.assign(g, seen)
      ;(st.mates ??= []).push(g.id)
      if (st.adults + st.children < 1 + st.mates.length) st.adults = 1 + st.mates.length - st.children
      log(d, 'Guest added to room', `${g.name}, ${st.no}`, false, desk(sid))
    }),
    removeMate: (sid, gid) => act((d) => { const st = stayOf(d, sid); st.mates = st.mates?.filter((x) => x !== gid); log(d, 'Guest removed from room', `${d.guests.find((g) => g.id === gid)?.name}, ${st.no}`, false, desk(sid)) }),
    addBlock: (b) => act((d) => {
      if (b.to <= b.from) fail('The last date must be after the first')
      if (!b.reason.trim()) fail('Enter a reason')
      if (blockOn(d, b.roomId, b.from, b.to)) fail('This room is already kept off sale then')
      const guest = d.stays.find((s) => s.roomId === b.roomId && s.status === 'checkedin' && effectiveOut(s, d.businessDate) > b.from)
      if (guest) fail(`${d.guests.find((g) => g.id === guest.guestId)?.name} is staying in this room until ${fmtDate(effectiveOut(guest, d.businessDate))}. Move them to another room first, or start later.`)
      clearRoom(d, b.roomId, b.from, b.to)
      d.blocks.push({ ...b, id: uid(), by: who() })
      log(d, 'Room kept off sale', `Room ${roomNo(d, b.roomId)}, ${b.from} to ${b.to}. ${b.reason}`)
    }),

    openOrder: (o) => act((d) => {
      if (o.fromGuest) tell(d, { kind: 'food', title: 'New order from a guest', text: `Room ${roomNo(d, d.stays.find((x) => x.id === o.stayId)?.roomId)}. Check it and send it to the kitchen.`, to: '/pos', guest: true })
      const same = d.orders.find((x) => x.status === 'open' && ((o.tableId && x.tableId === o.tableId) || (o.stayId && x.stayId === o.stayId && !!x.fromGuest === !!o.fromGuest)))
      if (same) return same.id
      const id = uid()
      d.orders.push({ ...o, outletId: d.tables.find((t) => t.id === o.tableId)?.outletId ?? o.outletId ?? d.outlets[0]?.id, id, no: `R${++d.counters.order}`, items: [], discountPct: 0, status: 'open', openedAt: Date.now(), date: d.businessDate, by: who() })
      // Only the guest who booked for about now is seated. A lunch guest must not use up tonight's booking.
      const now = new Date(), t = now.getHours() * 60 + now.getMinutes()
      const b = d.tableBookings.find((x) => x.tableId && x.tableId === o.tableId && x.date === d.businessDate && x.status === 'booked' && Math.abs(mins(x.time) - t) < d.settings.tableMinutes)
      if (b) b.status = 'seated'
      return id
    }),
    setOrder: (oid, p) => act((d) => { Object.assign(orderOf(d, oid), p) }),
    addItem: (oid, menuId, delta = 1) => act((d) => {
      const o = orderOf(d, oid), m = need(d.menu.find((x) => x.id === menuId), 'Item')
      if (m.soldOut && delta > 0) fail(`${m.name} is finished for today`)
      const line = o.items.find((i) => i.menuId === menuId && i.kot === null)
      if (line) { line.qty += delta; if (line.qty <= 0) o.items = o.items.filter((i) => i !== line) } else if (delta > 0)
        o.items.push({ id: uid(), menuId, name: m.name, price: (o.outletId && m.prices?.[o.outletId]) || m.price, qty: delta, note: '', kot: null, station: m.station, status: 'new', at: Date.now() })
    }),
    noteItem: (oid, iid, note) => act((d) => { need(orderOf(d, oid).items.find((i) => i.id === iid)).note = note }),
    sendKot: (oid) => act((d) => {
      const o = orderOf(d, oid), fresh = o.items.filter((i) => i.kot === null)
      if (!fresh.length) fail('Nothing new to send')
      const kot = ++d.counters.kot
      for (const i of fresh) {
        i.kot = kot; i.at = Date.now()
        for (const r of d.menu.find((m) => m.id === i.menuId)?.recipe ?? []) {
          const s = d.stock.find((x) => x.id === r.stockId)
          if (!s) continue
          // The kitchen's or bar's own store room is used first, then the main store.
          const q = r2(r.qty * i.qty), near = d.stores.find((x) => x.station === i.station), part = near ? Math.min(q, Math.max(0, inStore(s, near.id))) : 0
          if (near && part) use(d, s, part, near.id)
          if (q > part) use(d, s, r2(q - part))
          d.moves.push({ id: uid(), ts: Date.now(), date: d.businessDate, itemId: s.id, qty: -r2(r.qty * i.qty), cost: s.cost, reason: 'sale', note: `${o.no} ${i.name}`, by: who(), storeId: near?.id })
        }
      }
      tell(d, { kind: 'food', title: 'New order for the kitchen', text: `${whereOf(d, o)}: ${fresh.map((i) => `${i.qty} × ${i.name}`).join(', ')}`, to: '/kitchen' })
      return { kot, items: JSON.parse(JSON.stringify(fresh)) as T.OrderItem[] }
    }),
    itemStatus: (oid, ids, status) => act((d) => {
      const o = need(d.orders.find((x) => x.id === oid), 'Order'), hit = o.items.filter((i) => ids.includes(i.id) && i.status !== 'void' && i.status !== status)
      if (!hit.length) return
      for (const i of hit) i.status = status
      const at = whereOf(d, o)
      if (status === 'ready') tell(d, { kind: 'food', title: `${at}: food is ready`, text: hit.map((i) => `${i.qty} × ${i.name}`).join(', '), to: '/pos' })
      if (o.status === 'open' && orderStage(o) === 'bill') tell(d, { kind: 'food', title: `${at}: take the bill`, text: `Everything is served. ${inr(orderBill(o, d.settings).total)} to collect.`, to: '/pos' })
    }),
    voidItem: (oid, iid, reason) => act((d) => {
      const o = orderOf(d, oid), i = need(o.items.find((x) => x.id === iid))
      if (i.kot === null) { o.items = o.items.filter((x) => x !== i); return }
      i.status = 'void'; i.voidReason = reason
      log(d, 'Food item cancelled after KOT', `${o.no}: ${i.qty} x ${i.name} ${inr(i.qty * i.price)}. ${reason}`, true)
    }),
    discountOrder: (oid, pct) => act((d) => {
      if (!(pct >= 0 && pct <= 100)) fail('Discount must be between 0 and 100%')
      const o = orderOf(d, oid); o.discountPct = pct
      log(d, 'Food discount', `${o.no}: ${pct}%`, pct >= d.settings.discountAlertPct)
    }),
    settleOrder: (oid, mode, ref) => act((d) => {
      const o = orderOf(d, oid)
      if (o.items.some((i) => i.kot === null)) fail('Send or remove the new items first')
      const b = orderBill(o, d.settings)
      if (!b.lines.length) fail('The order is empty')
      const inv = issue(d, { ...b, kind: 'order', refId: oid, name: o.customer, phone: '', paid: b.total, meta: [['Order', o.no], ['Table', o.type === 'table' ? d.tables.find((t) => t.id === o.tableId)?.name ?? '' : o.type]] })
      pushPayment(d, { refType: 'order', refId: oid, mode, amount: b.total, ref, note: `Order ${o.no}` })
      Object.assign(o, { status: 'settled', invoiceNo: inv.no })
      for (const i of o.items) if (i.status !== 'void') i.status = 'served'
      log(d, 'Food bill settled', `${o.no} ${inr(b.total)} by ${mode}`)
      return inv
    }),
    postOrder: (oid, stayId) => act((d) => {
      const o = orderOf(d, oid), st = stayOf(d, stayId)
      if (st.status !== 'checkedin') fail('That guest is not staying now')
      if (o.items.some((i) => i.kot === null)) fail('Send or remove the new items first')
      const b = orderBill(o, d.settings)
      if (!b.lines.length) fail('The order is empty')
      st.charges.push({ id: uid(), date: d.businessDate, ts: Date.now(), kind: 'food', desc: `Restaurant order ${o.no}`, qty: 1, rate: b.taxable, discount: 0, taxRate: d.settings.tax.food, sac: '996331', by: who(), refId: oid })
      Object.assign(o, { status: 'posted', stayId })
      log(d, 'Food bill added to room', `${o.no} ${inr(b.total)} to room ${roomNo(d, st.roomId)}`)
    }),
    closeOrder: (oid, how, reason) => act((d) => {
      const o = orderOf(d, oid); o.status = how; o.ncReason = reason
      const v = orderBill(o, d.settings).total
      if (o.items.some((i) => i.kot !== null)) log(d, how === 'nc' ? 'Free order' : 'Order cancelled', `${o.no} worth ${inr(v)}. ${reason}`, true)
    }),
    setSoldOut: (id, on) => act((d) => { const m = need(d.menu.find((x) => x.id === id), 'Dish'); m.soldOut = on || undefined; log(d, on ? 'Dish finished for today' : 'Dish back on the menu', m.name) }),
    saveDish: (m) => act((d) => {
      const name = m.name.trim(), cat = m.cat.trim(), old = d.menu.find((x) => x.id === m.id)
      if (!name) fail('Enter the name of the dish')
      if (!cat) fail('Enter the menu section, such as Starters')
      if (!(m.price > 0)) fail('Enter a price above zero')
      if (d.menu.some((x) => x.id !== m.id && x.name.trim().toLowerCase() === name.toLowerCase())) fail(`${name} is already on the menu`)
      const prices = Object.fromEntries(Object.entries(m.prices ?? {}).filter(([, v]) => v > 0)), recipe = m.recipe?.filter((r) => r.stockId && r.qty > 0)
      upsert(d.menu, { ...m, name, cat, price: r2(m.price), prices: Object.keys(prices).length ? prices : undefined, recipe: recipe?.length ? recipe : undefined })
      log(d, old ? 'Dish changed' : 'Dish added', `${name} ${inr(m.price)}${old && old.price !== m.price ? `, was ${inr(old.price)}` : ''}`, !!old && m.price < old.price)
    }),
    saveMealPlan: (p) => act((d) => {
      const name = p.name.trim()
      if (!name) fail('Enter a name')
      if (d.mealPlans.some((x) => x.id !== p.id && x.name.trim().toLowerCase() === name.toLowerCase())) fail(`${name} is already a meal plan`)
      if (!(p.adult >= 0) || !(p.child >= 0)) fail('Check the meal plan prices')
      if (p.off && !d.mealPlans.some((x) => x.id !== p.id && !x.off)) fail('Keep at least one meal plan on offer')
      upsert(d.mealPlans, { ...p, name, adult: r2(p.adult), child: r2(p.child), off: p.off || undefined })
      log(d, 'Meal plan saved', `${name}: ${inr(p.adult)} an adult, ${inr(p.child)} a child`)
    }),
    saveTableBooking: (b) => act((d) => {
      b = { ...b }
      if (b.status !== 'booked') { upsert(d.tableBookings, b); return b }
      if (!b.name.trim()) fail('Enter a name')
      if (!(b.pax > 0)) fail('Enter how many people are coming')
      const now = new Date()
      if (b.date < d.businessDate || (b.date === iso(now) && mins(b.time) < now.getHours() * 60 + now.getMinutes())) fail('That time has already passed')
      if (b.tableId) {
        const t = need(d.tables.find((x) => x.id === b.tableId), 'Table'), hit = tableClash(d, t.id, b)
        if (hit) fail(`${t.name} is already booked at ${fmtClock(hit.time)} for ${hit.name}. Choose another table or time.`)
        if (b.pax > t.seats) fail(`${t.name} has ${t.seats} seats only`)
      } else {
        const t = [...d.tables].filter((x) => x.seats >= b.pax && !tableClash(d, x.id, b)).sort((x, y) => x.seats - y.seats)[0]
        if (!t) fail(`No table for ${b.pax} is free at ${fmtClock(b.time)}. Try another time.`)
        b.tableId = t.id
      }
      const same = d.tableBookings.filter((x) => x.id !== b.id && x.status === 'booked' && x.date === b.date && x.time.slice(0, 2) === b.time.slice(0, 2)).length
      if (d.settings.tableLimit && same >= d.settings.tableLimit) fail(`Only ${d.settings.tableLimit} table bookings are allowed in one hour`)
      upsert(d.tableBookings, b)
      log(d, 'Table reserved', `${b.name}, ${fmtDate(b.date)} at ${fmtClock(b.time)}`)
      return b
    }),

    saveEvent: (e) => act((d) => {
      if (!e.title.trim()) fail('Give the event a name')
      if (!e.functions.length) fail('Add at least one function')
      if (e.status === 'confirmed') for (const f of e.functions) {
        const cap = need(d.halls.find((h) => h.id === f.hallId), 'Hall')
        if (f.pax > cap.capacity) fail(`${cap.name} holds ${cap.capacity} people`)
        const hit = d.events.find((x) => x.id !== e.id && x.status === 'confirmed' && x.functions.some((q) => q.hallId === f.hallId && q.date === f.date && (q.slot === f.slot || q.slot === 'Full day' || f.slot === 'Full day')))
        if (hit) fail(`${cap.name} is already booked on ${f.date} for ${hit.title}`)
      }
      if (!e.no) e = { ...e, no: `E${++d.counters.event}` }
      upsert(d.events, e)
      log(d, 'Event saved', `${e.title} (${e.status})`)
    }),
    invoiceEvent: (id) => act((d) => {
      const e = need(d.events.find((x) => x.id === id), 'Event')
      if (e.invoiceNo) fail('This event is already invoiced')
      if (e.status !== 'confirmed') fail('Confirm the event first')
      const b = eventBill(e, d.settings, (h) => d.halls.find((x) => x.id === h)?.name ?? 'Hall')
      const inv = issue(d, { ...b, kind: 'event', refId: id, name: e.contact, phone: e.phone, paid: paidFor(d, id), meta: [['Event', e.title], ['Ref', e.no]] })
      Object.assign(e, { status: 'completed', invoiceNo: inv.no })
      log(d, 'Event invoiced', `${e.title} ${inr(b.total)}`)
      return inv
    }),
    quickSale: (x) => act((d) => {
      if (!x.desc.trim() || !(x.qty > 0) || !(x.rate > 0)) fail('Enter what was sold, the quantity and the price')
      const b = makeBill([{ desc: x.desc, sac: x.sac, qty: x.qty, rate: x.rate, amount: r2(x.qty * x.rate), taxRate: x.taxRate }]), id = uid()
      const inv = issue(d, { ...b, kind: 'sale', refId: id, name: x.name, phone: x.phone, paid: b.total, meta: [] })
      pushPayment(d, { refType: 'sale', refId: id, mode: x.mode, amount: b.total, ref: '', note: x.desc })
      log(d, 'Counter sale', `${x.desc} ${inr(b.total)}`)
      return inv
    }),

    moveStock: (itemId, qty, reason, note, storeId = MAIN) => act((d) => {
      const s = need(d.stock.find((x) => x.id === itemId), 'Item')
      if (!qty) fail('Enter a quantity')
      const have = inStore(s, storeId)
      if (have + qty < 0) fail(`Only ${have} ${s.unit} in stock`)
      if (qty < 0) use(d, s, -qty, storeId); else put(s, qty, s.cost, storeId)
      d.moves.push({ id: uid(), ts: Date.now(), date: d.businessDate, itemId, qty, cost: s.cost, reason, note, by: who(), storeId })
      log(d, 'Stock changed', `${s.name} ${qty > 0 ? '+' : ''}${qty} ${s.unit} (${reason})`, reason === 'wastage' || (reason === 'count' && qty < 0))
    }),
    saveStockItem: (i) => act((d) => {
      checkItem(d, i)
      const old = d.stock.some((x) => x.id === i.id)
      upsert(d.stock, { ...i, name: i.name.trim() })
      log(d, old ? 'Item changed' : 'Item added', `${i.name.trim()}, ${i.sections.join(', ')}`, false, '/stock')
    }),
    addPurchase: (p) => act((d) => {
      if (!p.items.some((i) => i.itemId && i.qty > 0) && p.supplier.trim()) fail('Add at least one item')
      bookGoods(d, supplierNamed(d, p.supplier), p)
    }),
    paySupplier: (id, amount, mode = 'cash', tds = 0, section = '') => act((d) => {
      const p = need(d.purchases.find((x) => x.id === id), 'Purchase')
      if (!(amount > 0) || tds < 0 || r2(amount + tds) > owedOn(p)) fail('Enter an amount up to the balance')
      p.paid = r2(p.paid + amount + tds)
      d.expenses.push({ id: uid(), date: d.businessDate, ts: Date.now(), cat: 'Purchases', amount, mode, note: `Bill ${p.billNo || p.no}`, by: who(), supplierId: p.supplierId, tds: tds || undefined, section: tds ? section : undefined })
      log(d, 'Supplier paid', `${p.no} ${inr(amount)}${tds ? `, TDS ${inr(tds)}` : ''}`)
    }),
    saveOrder: (o) => act((d) => {
      const items = o.items.filter((i) => i.itemId && i.qty > 0)
      const su = supplierNamed(d, o.supplier)
      if (!items.length) fail('Add at least one item')
      if (o.due < d.businessDate) fail('The date you need it by has passed')
      const no = nextNo(d.purchaseOrders, 'PO')
      d.purchaseOrders.push({ id: uid(), no, date: d.businessDate, due: o.due, supplierId: su.id, items: items.map((i) => ({ ...i, got: 0 })), status: 'open', note: o.note, by: who() })
      log(d, 'Purchase order made', `${no}, ${su.name}`)
    }),
    receiveOrder: (id, p) => act((d) => {
      const o = need(d.purchaseOrders.find((x) => x.id === id), 'Order')
      if (o.status !== 'open') fail('This order is already closed')
      for (const i of p.items) {
        const l = o.items.find((x) => x.itemId === i.itemId)
        if (!l) continue
        if (i.qty > r2(l.qty - l.got)) fail(`Only ${r2(l.qty - l.got)} left to receive of ${d.stock.find((x) => x.id === i.itemId)?.name}`)
        l.got = r2(l.got + i.qty)
      }
      bookGoods(d, need(d.suppliers.find((s) => s.id === o.supplierId), 'Supplier'), p, id)
      if (o.items.every((i) => i.got >= i.qty)) o.status = 'received'
    }),
    cancelOrder: (id) => act((d) => { const o = need(d.purchaseOrders.find((x) => x.id === id), 'Order'); if (o.status !== 'open') fail('This order is already closed'); o.status = o.items.some((i) => i.got) ? 'received' : 'cancelled'; log(d, 'Purchase order closed', o.no) }),
    requestStock: (r) => act((d) => {
      if (!d.settings.lists.itemCats.includes(r.section)) fail('Choose who needs it')
      if (!sectionsOf(d, me()?.role).includes(r.section)) fail(`You cannot ask for items for ${r.section}`)
      const items: T.AskLine[] = []
      for (const i of r.items) {
        const typed = i.name?.trim() ?? '', same = (x: { name?: string }) => x.name?.trim().toLowerCase() === typed.toLowerCase()
        if (!i.itemId && !typed) continue
        // A name typed by hand may already be in the item list.
        const it = i.itemId ? need(d.stock.find((x) => x.id === i.itemId), 'Item') : d.stock.find((x) => same(x) && x.sections.includes(r.section))
        if (!(i.qty > 0)) fail(`Enter how much ${it?.name ?? typed} you need`)
        if (it && !it.sections.includes(r.section)) fail(`${it.name} is only for ${it.sections.join(' and ')}. Ask the store to add it for ${r.section}.`)
        const twice = items.find((x) => (it ? x.itemId === it.id : !x.itemId && same(x)))
        if (twice) twice.qty = r2(twice.qty + i.qty)
        else items.push(it ? { itemId: it.id, qty: i.qty, given: 0 } : { itemId: '', name: typed, unit: i.unit, qty: i.qty, given: 0 })
      }
      if (!items.length) fail('Add at least one item')
      const no = nextNo(d.requisitions, 'RQ')
      d.requisitions.push({ id: uid(), no, date: d.businessDate, section: r.section, storeId: storeOf(d, r.section).id, items, status: 'open', note: r.note, by: who(), byId: me()?.id })
      log(d, 'Stock requested', `${no}, ${r.section}`, false, false)
      tell(d, { kind: 'stock', title: `${r.section} needs items`, text: items.map((l) => `${l.qty} × ${d.stock.find((x) => x.id === l.itemId)?.name ?? l.name}`).join(', '), to: '/stock?tab=requests', jobs: ['manager', 'accounts'] })
    }),
    addAskedItem: (id, line, item) => act((d) => {
      const r = need(d.requisitions.find((x) => x.id === id), 'Request'), l = need(r.items[line], 'Item'), asked = l.name?.trim().toLowerCase()
      if (l.itemId) fail('This item is already in the list')
      checkItem(d, item)
      d.stock.push({ ...item, sections: [...item.sections] })
      const it = d.stock.at(-1)!
      tie(l, it, r.section)
      // Others may be waiting for the same new item.
      for (const x of d.requisitions) if (x.status === 'open') for (const y of x.items) if (!y.itemId && y.name?.trim().toLowerCase() === asked) tie(y, it, x.section)
      log(d, 'Item added', item.name)
    }),
    linkAskedItem: (id, line, itemId) => act((d) => {
      const r = need(d.requisitions.find((x) => x.id === id), 'Request'), l = need(r.items[line], 'Item'), it = need(d.stock.find((x) => x.id === itemId), 'Item')
      if (l.itemId) fail('This item is already in the list')
      log(d, 'Item changed', `${l.name} is ${it.name}, now also for ${r.section}`, false, '/stock')
      tie(l, it, r.section)
    }),
    answerRequest: (id, given, keepOpen, reply) => act((d) => {
      const r = need(d.requisitions.find((x) => x.id === id), 'Request')
      if (r.status !== 'open') fail('This request is already closed')
      if (!runsStore(me()?.role)) fail('Only the store can answer a request')
      const name = (l: T.AskLine) => d.stock.find((x) => x.id === l.itemId)?.name ?? l.name
      if (given) {
        r.items.forEach((l, n) => {
          const q = given[n] ?? 0, left = r2(l.qty - l.given)
          if (!(q >= 0)) fail('Check the quantities')
          if (q && !l.itemId) fail(`Add ${l.name} to the item list first`)
          if (q > left) fail(`Only ${left} of ${name(l)} was asked for`)
        })
        doTransfer(d, { from: MAIN, to: r.storeId, note: r.no, items: r.items.map((i, n) => ({ itemId: i.itemId, qty: given[n] ?? 0 })) }, true)
        r.items.forEach((i, n) => { i.given = r2(i.given + (given[n] ?? 0)) })
      }
      const short = r.items.some((i) => i.given < i.qty), some = r.items.some((i) => i.given > 0)
      r.status = given ? (short && keepOpen ? 'open' : 'issued') : some ? 'issued' : 'refused'
      r.reply = reply?.trim() || undefined // the latest word only, so "comes tomorrow" does not stay after it came
      log(d, given ? 'Stock request filled' : some ? 'Stock request closed' : 'Stock request refused', r.no, false, false)
      const gave = given ? r.items.flatMap((l, n) => (given[n] ? [`${given[n]} × ${name(l)}`] : [])).join(', ') : r.items.map(name).join(', ')
      answer(d, r, given ? (short ? `Part of ${r.no} is given` : `${r.no} is given`) : some ? `The rest of ${r.no} will not come` : `${r.no} was refused`, [gave, reply?.trim()].filter(Boolean).join('. '))
    }),
    cancelRequest: (id) => act((d) => {
      const r = need(d.requisitions.find((x) => x.id === id), 'Request')
      if (r.status !== 'open') fail('This request is already closed')
      if (!sectionsOf(d, me()?.role).includes(r.section)) fail(`You cannot change requests from ${r.section}`)
      r.status = r.items.some((i) => i.given > 0) ? 'issued' : 'cancelled'
      log(d, 'Stock request taken back', r.no, false, false)
      tell(d, { kind: 'stock', title: `${r.no} is no longer needed`, text: r.section, to: '/stock?tab=requests', jobs: ['manager', 'accounts'] })
    }),
    transferStock: (t) => act((d) => doTransfer(d, t)),
    makeStock: (m) => act((d) => {
      const inputs = m.inputs.filter((i) => i.itemId && i.qty > 0)
      if (!(m.qty > 0)) fail('Enter how much was made')
      if (!inputs.length) fail('Add what was used')
      if (inputs.some((i) => i.itemId === m.itemId)) fail('An item cannot be made from itself')
      let cost = 0
      const base = { ts: Date.now(), date: d.businessDate, by: who(), storeId: m.storeId }
      for (const i of inputs) {
        const s = need(d.stock.find((x) => x.id === i.itemId), 'Item'), have = inStore(s, m.storeId)
        if (i.qty > have) fail(`Only ${have} ${s.unit} of ${s.name} in ${storeName(d, m.storeId)}`)
        cost += i.qty * s.cost; use(d, s, i.qty, m.storeId)
        d.moves.push({ ...base, id: uid(), itemId: s.id, qty: -i.qty, cost: s.cost, reason: 'used', note: m.note })
      }
      const out = need(d.stock.find((x) => x.id === m.itemId), 'Item'), each = r2(cost / m.qty)
      put(out, m.qty, each, m.storeId)
      d.moves.push({ ...base, id: uid(), itemId: out.id, qty: m.qty, cost: each, reason: 'made', note: m.note })
      log(d, 'Stock made', `${out.name} ${m.qty} ${out.unit}`)
    }),
    openingStock: (itemId, qty, cost) => act((d) => {
      const s = need(d.stock.find((x) => x.id === itemId), 'Item')
      if (!(qty > 0)) fail('Enter a quantity')
      put(s, qty, cost)
      d.moves.push({ id: uid(), ts: Date.now(), date: d.businessDate, itemId, qty, cost, reason: 'opening', note: '', by: who() })
      log(d, 'Opening stock', `${s.name} ${qty} ${s.unit}`)
    }),
    returnGoods: (pid, list, reason) => act((d) => {
      const p = need(d.purchases.find((x) => x.id === pid), 'Purchase')
      const items: T.BuyLine[] = []
      for (const i of list) if (i.qty > 0) {
        const l = need(p.items.find((x) => x.itemId === i.itemId), 'Item'), s = need(d.stock.find((x) => x.id === i.itemId), 'Item')
        const back = sum(d.goodsReturns.filter((g) => g.purchaseId === pid).flatMap((g) => g.items).filter((x) => x.itemId === i.itemId), (x) => x.qty)
        if (i.qty > r2(l.qty - back)) fail(`Only ${r2(l.qty - back)} ${s.unit} of ${s.name} can go back`)
        if (i.qty > inStore(s)) fail(`Only ${inStore(s)} ${s.unit} of ${s.name} in ${storeName(d)}`)
        use(d, s, i.qty); items.push({ itemId: i.itemId, qty: i.qty, cost: l.cost, taxRate: l.taxRate })
        d.moves.push({ id: uid(), ts: Date.now(), date: d.businessDate, itemId: s.id, qty: -i.qty, cost: l.cost, reason: 'return', note: reason, by: who() })
      }
      if (!items.length) fail('Enter what goes back')
      const tax = r2(sum(items, (i) => (i.qty * i.cost * (i.taxRate ?? 0)) / 100)), total = r2(sum(items, (i) => i.qty * i.cost) + tax)
      p.returned = r2((p.returned ?? 0) + total)
      d.goodsReturns.push({ id: uid(), no: nextNo(d.goodsReturns, 'GR'), date: d.businessDate, supplierId: p.supplierId, purchaseId: pid, items, tax, total, reason, by: who() })
      log(d, 'Goods returned', `${p.no} ${inr(total)}. ${reason}`)
    }),

    saveVoucher: (v) => act((d) => {
      const lines = v.lines.filter((l) => l.acc && (l.dr > 0 || l.cr > 0)).map((l) => ({ acc: l.acc, dr: r2(l.dr), cr: r2(l.cr) }))
      const dr = r2(sum(lines, (l) => l.dr)), cr = r2(sum(lines, (l) => l.cr))
      if (lines.length < 2 || !dr) fail('Enter an amount and two accounts')
      if (dr !== cr) fail(`The two sides must match. They differ by ${inr(r2(Math.abs(dr - cr)))}`)
      if (v.type === 'contra' && lines.some((l) => !CASHLIKE.includes(l.acc))) fail('A transfer is only between cash and bank accounts')
      if (new Set(lines.map((l) => l.acc)).size < 2) fail('Choose two different accounts')
      if (v.date > d.businessDate) fail('The date cannot be in the future')
      const no = nextNo(d.vouchers, 'V')
      d.vouchers.push({ ...v, lines, id: uid(), no, ts: v.date === d.businessDate ? Date.now() : new Date(`${v.date}T12:00`).getTime(), by: who() })
      log(d, 'Voucher saved', `${no} ${inr(dr)}. ${v.note}`)
    }),
    setOpenings: (o) => act((d) => { d.openings = Object.fromEntries(Object.entries(o).filter(([, v]) => v).map(([k, v]) => [k, r2(v)])); log(d, 'Opening balances changed', '', true) }),
    creditNote: (c) => act((d) => {
      const i = need(d.invoices.find((x) => x.no === c.invoiceNo), 'Bill'), grp = need(i.groups.find((x) => x.rate === c.rate), 'GST rate')
      if (!c.reason.trim()) fail('Enter a reason')
      const used = sum(d.creditNotes.filter((x) => x.invoiceNo === i.no && x.rate === c.rate), (x) => x.taxable)
      if (!(c.taxable > 0) || c.taxable > r2(grp.taxable - used)) fail(`Enter an amount up to ${inr(r2(grp.taxable - used))}`)
      const half = r2((c.taxable * c.rate) / 200), total = Math.round(c.taxable + half * 2), id = uid(), no = nextNo(d.creditNotes, 'CN')
      const co = i.kind === 'stay' ? d.stays.find((s) => s.id === i.refId)?.companyId : undefined
      if (c.mode === 'company' && !co) fail('This bill was not on company credit')
      d.creditNotes.push({ id, no, ts: Date.now(), date: d.businessDate, invoiceNo: i.no, name: i.company || i.name, gstin: i.gstin, rate: c.rate, taxable: r2(c.taxable), cgst: half, sgst: half, total, mode: c.mode, reason: c.reason.trim(), by: who() })
      pushPayment(d, c.mode === 'company' ? { refType: 'company', refId: co!, mode: 'company', amount: total, ref: no, note: `Credit note ${no}` } : { refType: 'credit', refId: id, mode: c.mode, amount: -total, ref: no, note: `Refund for ${no}` })
      log(d, 'Credit note given', `${no} ${inr(total)} against ${i.no}. ${c.reason}`, true)
    }),

    addTicket: (t) => act((d) => { if (!t.title.trim()) fail('Describe the problem'); d.tickets.unshift({ ...t, id: uid(), status: 'open', createdAt: Date.now(), by: who(), cost: 0 }); log(d, 'Repair reported', t.title) }),
    updateTicket: (id, p) => act((d) => { const t = need(d.tickets.find((x) => x.id === id)); Object.assign(t, p); if (p.status === 'done') t.doneAt = Date.now(); if (p.status) tell(d, { kind: 'rooms', title: p.status === 'done' ? 'Repair finished' : 'Repair started', text: `${t.title}${t.roomId ? `, room ${roomNo(d, t.roomId)}` : ''}`, to: '/housekeeping?tab=repairs' }) }),
    saveLost: (l) => act((d) => { if (!l.item.trim()) fail('Describe the item'); upsert(d.lost, l); log(d, 'Lost and found', `${l.item}: ${l.status}`) }),
    addRequest: (stayId, text) => act((d) => {
      d.requests.unshift({ id: uid(), stayId, text, ts: Date.now(), status: 'new' })
      tell(d, { kind: 'rooms', title: `Room ${roomNo(d, d.stays.find((x) => x.id === stayId)?.roomId)} is asking for something`, text, to: '/housekeeping', guest: true })
    }),
    doneRequest: (id) => act((d) => {
      const r = need(d.requests.find((x) => x.id === id))
      Object.assign(r, { status: 'done', doneAt: Date.now() })
      tell(d, { kind: 'rooms', title: 'Guest request finished', text: `Room ${roomNo(d, d.stays.find((x) => x.id === r.stayId)?.roomId)}: ${r.text}`, to: '/housekeeping' })
    }),

    addExpense: (e) => act((d) => { if (!(e.amount > 0)) fail('Enter an amount'); d.expenses.push({ ...e, id: uid(), date: d.businessDate, ts: Date.now(), by: who() }); log(d, 'Expense', `${e.cat} ${inr(e.amount)}`) }),
    openShift: (opening) => act((d) => {
      if (d.shifts.some((s) => !s.closedAt)) fail('A shift is already open')
      d.shifts.push({ id: uid(), by: who(), openedAt: Date.now(), opening }); log(d, 'Shift opened', `Opening cash ${inr(opening)}`)
    }),
    closeShift: (counted, note) => act((d) => {
      const s = need(d.shifts.find((x) => !x.closedAt), 'Open shift')
      const expected = shiftCash(d, s)
      Object.assign(s, { closedAt: Date.now(), counted, expected, note })
      log(d, 'Shift closed', `Counted ${inr(counted)}, expected ${inr(expected)}`, counted !== expected)
      return { ...s }
    }),
    nightAudit: (noShowIds) => act((d) => {
      const bd = d.businessDate
      if (d.orders.some((o) => o.status === 'open')) fail('Close all open food orders first')
      const warnings: string[] = []
      for (const s of d.stays) if (s.status === 'reserved' && s.holdUntil && s.holdUntil <= bd) { s.status = 'cancelled'; s.cancelReason = 'Hold ended'; warnings.push(`${s.no} was on hold and was released`) }
      for (const s of d.stays) if (s.status === 'reserved' && s.checkIn <= bd) {
        if (noShowIds.includes(s.id)) { s.status = 'noshow'; s.cancelReason = 'Did not arrive' } else {
          const n = Math.max(1, diffDays(s.checkIn, s.checkOut) - diffDays(s.checkIn, addDays(bd, 1)))
          s.checkIn = addDays(bd, 1); s.checkOut = addDays(s.checkIn, n)
          if (s.roomId && (roomConflict(d, s.roomId, s.checkIn, s.checkOut, s.id) || blockOn(d, s.roomId, s.checkIn, s.checkOut)) && !reseat(d, s)) warnings.push(`${s.no} needs a room`)
          warnings.push(`${s.no} did not arrive and was kept for the next day`)
        }
      }
      let posted = 0
      const house = d.stays.filter((s) => s.status === 'checkedin')
      for (const s of house) {
        posted += postNights(d, s, addDays(bd, 1), 'Night audit')
        if (s.checkOut <= bd) {
          s.checkOut = addDays(bd, 1); warnings.push(`Room ${roomNo(d, s.roomId)} overstayed and was extended by one night`)
          for (const o of d.stays) if (o.id !== s.id && o.roomId === s.roomId && o.status === 'reserved' && o.checkIn < s.checkOut && !reseat(d, o)) warnings.push(`${o.no} needs a room`)
        }
        const r = d.rooms.find((x) => x.id === s.roomId)
        if (r) { soil(d, r, false); r.hkNote = '' }
      }
      for (const m of d.menu) m.soldOut = undefined
      if (d.shifts.some((s) => !s.closedAt)) warnings.push('A cash shift is still open')
      const charges = d.stays.flatMap((s) => s.charges).filter((c) => c.date === bd && !c.voided)
      const net = (c: T.Charge) => c.qty * c.rate - c.discount
      const rep: T.AuditReport = {
        date: bd, ts: Date.now(), by: who(), occupied: house.length, rooms: d.rooms.length,
        roomRevenue: r2(sum(charges.filter((c) => c.kind === 'room'), net)),
        otherRevenue: r2(sum(charges.filter((c) => c.kind !== 'room'), net) + sum(d.invoices.filter((i) => i.date === bd && i.kind !== 'stay'), (i) => i.taxable)),
        collections: r2(sum(d.payments.filter((p) => p.date === bd && p.mode !== 'company'), (p) => p.amount)), posted, noShows: noShowIds.length, warnings,
      }
      d.audits.push(rep)
      d.businessDate = addDays(bd, 1)
      log(d, 'Night audit', `${bd} closed, ${posted} room nights posted`)
      return structuredClone(rep)
    }),
    setRate: (typeId, date, o) => act((d) => {
      const k = `${typeId}|${date}`
      if (!o || (o.rate === undefined && !o.closed)) delete d.rates[k]
      else d.rates[k] = o
      // One change often covers many nights. They make one notification.
      const last = d.notices[0], title = 'Room prices changed', text = d.roomTypes.find((t) => t.id === typeId)?.name ?? ''
      if (last?.title === title && last.text === text && last.byId === me()?.id && Date.now() - last.ts < 5000) last.ts = Date.now()
      else tell(d, { kind: 'setup', title, text, to: '/rates' })
    }),
    saveEnquiry: (e) => act((d) => { if (!e.name.trim()) fail('Enter a name'); const old = d.enquiries.some((x) => x.id === e.id); upsert(d.enquiries, e); tell(d, { kind: 'events', title: old ? 'Enquiry changed' : 'New enquiry', text: [e.name, e.need].filter(Boolean).join(', '), to: '/enquiries' }) }),
    updateSettings: (s) => act((d) => {
      const teams = s.lists.itemCats
      if (!teams.length) fail('Keep at least one team that uses stock')
      for (const x of d.settings.lists.itemCats) if (!teams.includes(x)) {
        const n = d.stock.filter((i) => i.sections.includes(x)).length
        if (n) fail(`${n} stock items still belong to ${x}. Change them first.`)
        if (d.requisitions.some((r) => r.status === 'open' && r.section === x)) fail(`${x} has a request waiting. Answer it first.`)
        for (const y of d.stores) if (y.section === x) y.section = undefined
      }
      d.settings = s; log(d, 'Settings changed', '', true)
    }),
    saveList: (k, item) => act((d) => {
      if (k === 'stores') { const x = item as T.StoreRoom, twin = x.section && d.stores.find((y) => y.id !== x.id && y.section === x.section); if (twin) fail(`${twin.name} already belongs to ${x.section}`) }
      upsert(d[k] as { id: string }[], item as { id: string })
      const x = item as { name?: string; number?: string }
      tell(d, { kind: 'setup', title: 'Hotel setup changed', text: x.name ?? (x.number ? `Room ${x.number}` : ''), to: '/settings', jobs: ['manager'] })
    }),
    removeFrom: (k, id) => act((d) => {
      if (k === 'rooms' && d.stays.some((s) => s.roomId === id && holdsRoom(s))) fail('This room has current or upcoming stays')
      if (k === 'tables' && d.orders.some((o) => o.tableId === id && o.status === 'open')) fail('This table has an open order')
      if (k === 'halls' && d.events.some((e) => !['lost', 'completed'].includes(e.status) && e.functions.some((f) => f.hallId === id))) fail('This hall has upcoming events')
      if (k === 'stores' && (id === MAIN || d.stock.some((i) => i.held?.[id]))) fail('Move its stock out first. The main store always stays.')
      if (k === 'stores' && d.requisitions.some((r) => r.status === 'open' && r.storeId === id)) fail('A request for this store is waiting. Answer it first.')
      if (k === 'mealPlans' && d.stays.some((s) => holdsRoom(s) && s.plan === id)) fail('Some bookings use this plan. You can stop offering it instead.')
      if (k === 'mealPlans' && !d.mealPlans.some((p) => p.id !== id && !p.off)) fail('Keep at least one meal plan on offer')
      if (k === 'outlets' && (d.outlets.length < 2 || d.tables.some((t) => t.outletId === id))) fail('Move its tables to another outlet first')
      if (k === 'ledgers' && (d.openings[id] || d.vouchers.some((v) => v.lines.some((l) => l.acc === id)))) fail('This account is in use')
      const gone = (d[k] as { id: string; name?: string; number?: string }[]).find((x) => x.id === id)
      ;(d[k] as { id: string }[]) = (d[k] as { id: string }[]).filter((x) => x.id !== id)
      tell(d, { kind: k === 'blocks' ? 'rooms' : 'setup', title: k === 'blocks' ? 'Room back on sale' : 'Removed from the hotel setup', text: k === 'blocks' ? `Room ${roomNo(d, (gone as unknown as T.RoomBlock)?.roomId)}` : gone?.name ?? gone?.number ?? '', to: k === 'blocks' ? '/rooms' : '/settings', jobs: k === 'blocks' ? undefined : ['manager'] })
    }),
    feedback: (id, stars, text, answers) => act((d) => {
      const st = stayOf(d, id)
      st.feedback = { stars, text, ts: Date.now(), answers }
      tell(d, { kind: 'stay', title: `${d.guests.find((g) => g.id === st.guestId)?.name} gave ${stars} of 5`, text, to: desk(id), guest: true })
    }),
    preCheckin: (id, x) => act((d) => {
      const st = stayOf(d, id), g = need(d.guests.find((q) => q.id === st.guestId))
      if (st.status !== 'reserved') fail('You are already checked in')
      Object.assign(g, { idType: x.idType, idNumber: maskId(x.idType, x.idNumber), city: x.city, email: x.email || g.email })
      Object.assign(st, { eta: x.eta, preCheckin: true })
      log(d, 'Online check-in done', `${g.name}, ${st.no}`, false, false)
      tell(d, { kind: 'stay', title: 'Online check-in done', text: `${g.name}, ${st.no}`, to: desk(id), guest: true })
    }),
    replaceAll: (n) => set(() => upgrade(n) as Partial<Store>),
    resetDemo: () => set(() => seed() as Partial<Store>),
    startClean: () => set((d) => emptied(dataOf(d as Store)) as Partial<Store>),
  }
}), { name: KEY, storage: storage as PersistStorage<any>, version: 1, partialize: (s) => dataOf(s as Store), merge: (saved, now) => (saved ? { ...now, ...upgrade(saved as T.Data) } : now) }))

export function dataOf(s: Store): T.Data {
  return Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function')) as unknown as T.Data
}
export function shiftCash(d: T.Data, s: T.Shift) {
  const end = s.closedAt ?? Infinity
  const within = (ts: number) => ts >= s.openedAt && ts <= end
  return r2(s.opening + sum(d.payments.filter((p) => p.mode === 'cash' && within(p.ts)), (p) => p.amount) - sum(d.expenses.filter((e) => e.mode === 'cash' && within(e.ts)), (e) => e.amount)
    + sum(d.vouchers.filter((v) => within(v.ts)).flatMap((v) => v.lines).filter((l) => l.acc === 'cash'), (l) => l.dr - l.cr))
}

// Save the first load straight away. Its records get new ids each time, so an unsaved one would be lost on refresh.
const offFirst = inBrowser ? useStore.persist?.onFinishHydration(() => { offFirst?.(); void Promise.resolve(storage.getItem(KEY)).then((x) => { if (!x) useStore.setState({}) }) }) : undefined
if (bus) bus.onmessage = () => { void useStore.persist.rehydrate() }

// Lets test scripts read the data and call actions while developing. Never part of a release.
if (inBrowser && process.env.NODE_ENV === 'development') Object.assign(window, { __hms: { useStore, useSession } })
