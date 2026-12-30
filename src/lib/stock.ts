import type { Data, Purchase, Role, StockItem } from '../types'
import { r2, sum } from './util'

export const MAIN = 'main'
/** What one store room holds. The main store has whatever the others do not. */
export const inStore = (i: StockItem, storeId = MAIN) =>
  storeId === MAIN ? r2(i.qty - sum(Object.values(i.held ?? {}), (n) => n)) : i.held?.[storeId] ?? 0

/** Takes stock out of a store room, oldest expiry first. */
export function take(i: StockItem, qty: number, storeId = MAIN) {
  i.qty = r2(i.qty - qty)
  if (storeId !== MAIN) (i.held ??= {})[storeId] = r2((i.held[storeId] ?? 0) - qty)
  let left = qty
  for (const b of (i.batches ?? []).sort((a, z) => a.expiry.localeCompare(z.expiry))) { const n = Math.min(b.qty, left); b.qty = r2(b.qty - n); left = r2(left - n) }
  if (i.batches) i.batches = i.batches.filter((b) => b.qty > 0)
}
/** Adds stock and works out the weighted average cost. */
export function put(i: StockItem, qty: number, cost = i.cost, storeId = MAIN, expiry?: string) {
  const have = Math.max(0, i.qty)
  if (qty > 0) i.cost = r2((have * i.cost + qty * cost) / (have + qty))
  i.qty = r2(i.qty + qty)
  if (storeId !== MAIN) (i.held ??= {})[storeId] = r2((i.held[storeId] ?? 0) + qty)
  if (expiry) (i.batches ??= []).push({ expiry, qty })
}
/** The sections each team works in. Other jobs look after all of them. */
const TEAM: Partial<Record<Role, string[]>> = { kitchen: ['Kitchen'], restaurant: ['Bar', 'Restaurant'], housekeeping: ['Housekeeping'] }
export function sectionsOf(d: Pick<Data, 'settings'>, role?: Role): string[] {
  const all = d.settings.lists.itemCats, own = role && TEAM[role]?.filter((x) => all.includes(x))
  return own?.length ? own : all
}
/** Teams ask for stock. Everyone else buys it and gives it out. */
export const runsStore = (role?: Role) => !role || !TEAM[role]
export const inSections = (i: Pick<StockItem, 'sections'>, sections: string[]) => i.sections.some((x) => sections.includes(x))
export const sectionStore = (d: Pick<Data, 'stores'>, section: string) => d.stores.find((x) => x.id !== MAIN && x.section === section)
export const owedOn = (p: Purchase) => r2(p.total - p.paid - (p.returned ?? 0))
export const supplierDue = (d: Pick<Data, 'purchases'>, id: string) => r2(sum(d.purchases.filter((p) => p.supplierId === id), owedOn))
export const storeName = (d: Pick<Data, 'stores'>, id = MAIN) => d.stores.find((x) => x.id === id)?.name ?? 'Main store'
