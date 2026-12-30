import type { Bill, Charge, Data, HotelEvent, InvLine, ISODate, MealDeal, Order, OrderItem, Settings, Stay, TaxGroup } from '../types'
import { addDays, diffDays, r2, sum } from './util'

type S = Pick<Settings, 'tax'>

/** GST on a room depends on the value of that room for that night, after discount. */
export function roomTaxRate(perNight: number, s: S) {
  const slab = s.tax.roomSlabs.find((x) => x.upto === null || perNight <= x.upto)
  return slab?.rate ?? 0
}

export function makeBill(lines: InvLine[]): Bill {
  const by = new Map<number, number>()
  for (const l of lines) by.set(l.taxRate, r2((by.get(l.taxRate) ?? 0) + l.amount))
  const groups: TaxGroup[] = [...by].sort((a, b) => a[0] - b[0]).map(([rate, taxable]) => {
    const half = r2((taxable * rate) / 200)
    return { rate, taxable, cgst: half, sgst: half }
  })
  const taxable = r2(sum(groups, (g) => g.taxable))
  const cgst = r2(sum(groups, (g) => g.cgst))
  const sgst = r2(sum(groups, (g) => g.sgst))
  const exact = r2(taxable + cgst + sgst)
  const total = Math.round(exact)
  return { lines, groups, taxable, cgst, sgst, roundOff: r2(total - exact), total }
}

export const chargeNet = (c: Charge) => r2(c.qty * c.rate - c.discount)
export function chargeLine(c: Charge, s: S): InvLine {
  const amount = chargeNet(c)
  const taxRate = c.kind === 'room' ? roomTaxRate(amount / (c.qty || 1), s) : c.taxRate
  return { desc: c.desc + (c.discount ? ` (less ${c.discount})` : ''), sac: c.sac, qty: c.qty, rate: c.rate, amount, taxRate }
}

export const nightsOf = (st: Pick<Stay, 'checkIn' | 'checkOut'>) => Math.max(1, diffDays(st.checkIn, st.checkOut))

/** Nights that should be on the folio up to (not including) `until`, but are not posted yet. A stay always owes one night. */
export function pendingNights(st: Stay, until: ISODate): ISODate[] {
  const posted = new Set(st.charges.filter((c) => c.kind === 'room' && !c.voided).map((c) => c.date))
  const waived = new Set(st.charges.filter((c) => c.kind === 'room' && c.voided).map((c) => c.date))
  const n = Math.max(1, diffDays(st.checkIn, until))
  return Array.from({ length: n }, (_, i) => addDays(st.checkIn, i)).filter((d) => !posted.has(d) && !waived.has(d))
}

/** What one night puts on the bill: the room, then the meal plan for each adult and child. */
export function nightCharges(st: Pick<Stay, 'rate' | 'plan' | 'meal' | 'adults' | 'children'>, date: ISODate, s: S, by = '', ts = 0, id = () => date): Charge[] {
  const base = { date, ts, discount: 0, by }
  const meal = (who: string, qty: number, rate: number): Charge[] => (qty > 0 && rate > 0 ? [{ ...base, id: id(), kind: 'food', desc: `${st.meal!.name}, ${who}`, qty, rate, taxRate: s.tax.food, sac: '996331', planId: st.plan }] : [])
  return [{ ...base, id: id(), kind: 'room', desc: 'Room charge', qty: 1, rate: st.rate, taxRate: 0, sac: '996311' }, ...(st.meal ? [...meal('adults', st.adults, st.meal.adult), ...meal('children', st.children, st.meal.child)] : [])]
}
/** The plan on a booking. Older ones only carry its code, and their rate already includes the meals. */
export const mealOf = (d: Pick<Data, 'mealPlans'>, st: Pick<Stay, 'plan' | 'meal'>): MealDeal => st.meal ?? { name: st.plan, meals: [], ...d.mealPlans.find((p) => p.id === st.plan), adult: 0, child: 0 }
export const mealPerNight = (st: Pick<Stay, 'meal' | 'adults' | 'children'>) => (st.meal ? r2(st.meal.adult * st.adults + st.meal.child * st.children) : 0)

/** Bill for a stay. `projectTo` also includes nights still to be posted, so staff can quote the final amount. */
export function stayBill(st: Stay, s: S, projectTo?: ISODate): Bill {
  const live = st.charges.filter((c) => !c.voided)
  const pending = projectTo ? pendingNights(st, projectTo).flatMap((d) => nightCharges(st, d, s)) : []
  return makeBill([...live, ...pending].sort((a, b) => a.date.localeCompare(b.date)).map((c) => chargeLine(c, s)))
}

export const paidFor = (d: Pick<Data, 'payments'>, refId: string) => r2(sum(d.payments.filter((p) => p.refId === refId), (p) => p.amount))

export const orderItems = (o: Order) => o.items.filter((i) => i.status !== 'void')
export type OrderStage = 'empty' | 'new' | 'cooking' | 'ready' | 'bill'
/** Where an order has got to. Ready food comes first, because it is getting cold. `bill` means everything has been served. */
export function orderStage(o: { items: Pick<OrderItem, 'status' | 'kot'>[] }): OrderStage {
  const l = o.items.filter((i) => i.status !== 'void')
  return !l.length ? 'empty' : l.some((i) => i.status === 'ready') ? 'ready' : l.some((i) => i.kot === null) ? 'new' : l.some((i) => i.status !== 'served') ? 'cooking' : 'bill'
}
export function orderBill(o: Order, s: S): Bill {
  return makeBill(orderItems(o).map((i) => ({
    desc: i.name, sac: '996331', qty: i.qty, rate: i.price, amount: r2(i.qty * i.price * (1 - o.discountPct / 100)), taxRate: s.tax.food,
  })))
}

export function eventBill(e: HotelEvent, s: S, hallName: (id: string) => string): Bill {
  const lines: InvLine[] = []
  for (const f of e.functions) {
    if (f.hallRate) lines.push({ desc: `${f.name}: ${hallName(f.hallId)} (${f.slot})`, sac: '996334', qty: 1, rate: f.hallRate, amount: f.hallRate, taxRate: s.tax.hall })
    if (f.pax && f.plateRate) lines.push({ desc: `${f.name}: food, per plate`, sac: '996334', qty: f.pax, rate: f.plateRate, amount: r2(f.pax * f.plateRate), taxRate: s.tax.hall })
  }
  for (const x of e.extras) lines.push({ desc: x.desc, sac: '998596', qty: 1, rate: x.amount, amount: x.amount, taxRate: s.tax.hall })
  const gross = sum(lines, (l) => l.amount)
  if (e.discount && gross) {
    const share = Math.min(1, e.discount / gross)
    let left = Math.min(e.discount, gross)
    lines.forEach((l, i) => { const cut = i === lines.length - 1 ? r2(left) : r2(l.amount * share); left -= cut; l.amount = r2(l.amount - cut) })
  }
  return makeBill(lines)
}
