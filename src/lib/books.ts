import type { AccGroup, Data, Invoice, ISODate, Ledger, PayMode, VoucherLine } from '../types'
import { diffDays, r2, sum } from './util'

/**
 * Double-entry books. Nothing is typed twice: bills, payments, expenses, purchases, returns and credit notes
 * turn into entries here, and only journal, contra and other vouchers are stored. Every entry balances, so the trial balance does too.
 */
export interface Account extends Ledger { party?: 'company' | 'supplier'; own?: boolean }
export interface Entry { id: string; no: string; date: ISODate; ts: number; kind: string; text: string; lines: VoucherLine[] }

const FIXED: [string, string, AccGroup][] = [
  ['cash', 'Cash in hand', 'asset'], ['bank', 'Bank account', 'asset'], ['upi', 'UPI payments', 'asset'], ['card', 'Card payments', 'asset'], ['ota', 'OTAs owe the hotel', 'asset'], ['gstin', 'GST paid on purchases', 'asset'],
  ['guest', 'Guest advances and balances', 'liability'], ['cgst', 'CGST collected', 'liability'], ['sgst', 'SGST collected', 'liability'], ['tds', 'TDS to deposit', 'liability'],
  ['room', 'Room income', 'income'], ['food', 'Food and drink income', 'income'], ['events', 'Event income', 'income'], ['other', 'Other service income', 'income'], ['returns', 'Credit notes given', 'income'],
  ['purchases', 'Purchases of stock', 'expense'], ['commission', 'OTA commission', 'expense'], ['round', 'Rounding', 'expense'], ['capital', 'Owner’s capital', 'equity'],
]
export const CASHLIKE = ['cash', 'bank', 'upi', 'card']
export const GROUPS: Record<AccGroup, string> = { asset: 'What the hotel has', liability: 'What the hotel owes', income: 'Income', expense: 'Expenses', equity: 'Owner’s money' }

export function accounts(d: Data): Account[] {
  return [
    ...FIXED.map(([id, name, group]) => ({ id, name, group })),
    ...d.companies.map((c) => ({ id: `co:${c.id}`, name: c.name, group: 'asset' as const, party: 'company' as const })),
    ...d.suppliers.map((s) => ({ id: `su:${s.id}`, name: s.name, group: 'liability' as const, party: 'supplier' as const })),
    ...[...new Set(d.expenses.filter((e) => e.cat !== 'Purchases').map((e) => e.cat))].map((c) => ({ id: `ex:${c}`, name: c, group: 'expense' as const })),
    ...(d.expenses.some((e) => e.cat === 'Purchases' && !supplierOf(d, e)) ? [{ id: 'su:?', name: 'Other suppliers', group: 'liability' as const }] : []),
    ...d.ledgers.map((l) => ({ ...l, own: true })),
  ]
}
/** Payments saved before suppliers were linked only carry a note, so they are matched by it. */
function supplierOf(d: Data, e: Data['expenses'][number]) {
  return e.supplierId ?? d.suppliers.find((s) => s.name === e.note)?.id ?? d.purchases.find((p) => e.note === `Bill ${p.billNo || p.no}`)?.supplierId
}
/** A positive amount is a debit, a negative one a credit. */
const L = (acc: string, v: number): VoucherLine => ({ acc, dr: v > 0 ? r2(v) : 0, cr: v < 0 ? r2(-v) : 0 })
const incomeOf = (i: Invoice, sac: string) => i.kind === 'order' ? 'food' : i.kind === 'event' ? 'events' : i.kind === 'sale' ? 'other' : sac.startsWith('996311') ? 'room' : sac.startsWith('99633') ? 'food' : 'other'

export function entries(d: Data): Entry[] {
  const out: Entry[] = []
  const add = (e: Omit<Entry, 'lines'>, lines: VoucherLine[]) => out.push({ ...e, lines: lines.filter((l) => l.dr || l.cr) })
  const stays = new Map(d.stays.map((s) => [s.id, s])), guests = new Map(d.guests.map((g) => [g.id, g.name]))
  const modeAcc = (m: PayMode, refId: string) => { if (m !== 'company') return m; const c = stays.get(refId)?.companyId; return c ? `co:${c}` : 'guest' }
  const openings = Object.entries(d.openings).filter(([, v]) => v)
  if (openings.length) add({ id: 'open', no: 'Opening', date: '0000-01-01', ts: 0, kind: 'Opening balance', text: 'Balances when these books began' }, [...openings.map(([a, v]) => L(a, v)), L('capital', -r2(sum(openings, ([, v]) => v)))])
  for (const p of d.payments) {
    const st = stays.get(p.refId)
    const to = p.refType === 'company' ? `co:${p.refId}` : 'guest'
    add({ id: p.id, no: p.ref || '', date: p.date, ts: p.ts, kind: p.amount < 0 ? 'Refund' : 'Receipt', text: [st && guests.get(st.guestId), p.note].filter(Boolean).join(', ') }, [L(modeAcc(p.mode, p.refId), p.amount), L(to, -p.amount)])
  }
  for (const i of d.invoices) {
    const by = new Map<string, number>()
    for (const l of i.lines) { const a = incomeOf(i, l.sac); by.set(a, r2((by.get(a) ?? 0) + l.amount)) }
    const parts = [...by].map(([a, v]) => L(a, -v))
    const rest = r2(sum([...by.values()], (v) => v) + i.cgst + i.sgst - i.total)
    add({ id: `i${i.no}`, no: i.no, date: i.date, ts: i.ts, kind: 'Bill', text: i.company || i.name || 'Walk-in customer' }, [L('guest', i.total), ...parts, L('cgst', -i.cgst), L('sgst', -i.sgst), L('round', rest)])
  }
  for (const c of d.creditNotes) add({ id: c.id, no: c.no, date: c.date, ts: c.ts, kind: 'Credit note', text: `${c.name || 'Walk-in customer'}, ${c.invoiceNo}` }, [L('returns', c.taxable), L('cgst', c.cgst), L('sgst', c.sgst), L('round', r2(c.total - c.taxable - c.cgst - c.sgst)), L('guest', -c.total)])
  const buy = (id: string, no: string, date: string, kind: string, su: string, total: number, tax: number) => {
    const claim = d.settings.claimInputGst ? tax : 0
    add({ id, no, date, ts: new Date(`${date}T12:00`).getTime(), kind, text: d.suppliers.find((s) => s.id === su)?.name ?? '' }, [L('purchases', r2(total - claim)), L('gstin', claim), L(`su:${su}`, -total)])
  }
  for (const p of d.purchases) buy(p.id, p.billNo || p.no, p.date, 'Purchase', p.supplierId, p.total, p.tax ?? 0)
  for (const g of d.goodsReturns) buy(g.id, g.no, g.date, 'Goods returned', g.supplierId, -g.total, -g.tax)
  for (const e of d.expenses) {
    const su = e.cat === 'Purchases' ? `su:${supplierOf(d, e) ?? '?'}` : `ex:${e.cat}`
    add({ id: e.id, no: '', date: e.date, ts: e.ts, kind: e.cat === 'Purchases' ? 'Supplier payment' : 'Expense', text: [e.cat, e.note].filter(Boolean).join(', ') }, [L(su, r2(e.amount + (e.tds ?? 0))), L(e.mode, -e.amount), L('tds', -(e.tds ?? 0))])
  }
  for (const v of d.vouchers) add({ id: v.id, no: v.no, date: v.date, ts: v.ts, kind: { receipt: 'Receipt', payment: 'Payment', contra: 'Contra', journal: 'Journal' }[v.type], text: v.note }, v.lines)
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts)
}

/** Debit less credit for each account. Leave out `from` for everything up to a date. */
export function balances(es: Entry[], to: ISODate, from = '') {
  const m = new Map<string, number>()
  for (const e of es) if (e.date <= to && e.date >= from) for (const l of e.lines) m.set(l.acc, r2((m.get(l.acc) ?? 0) + l.dr - l.cr))
  return m
}
export interface Line { acc: Account; amount: number }
const pick = (d: Data, m: Map<string, number>, g: AccGroup, sign: 1 | -1): Line[] =>
  accounts(d).filter((a) => a.group === g && m.get(a.id)).map((acc) => ({ acc, amount: r2(m.get(acc.id)! * sign) })).sort((a, b) => b.amount - a.amount)

export function profitLoss(d: Data, es: Entry[], from: ISODate, to: ISODate) {
  const m = balances(es, to, from), income = pick(d, m, 'income', -1), expense = pick(d, m, 'expense', 1)
  const a = r2(sum(income, (x) => x.amount)), b = r2(sum(expense, (x) => x.amount))
  return { income, expense, totalIncome: a, totalExpense: b, profit: r2(a - b) }
}
export function balanceSheet(d: Data, es: Entry[], at: ISODate) {
  const m = balances(es, at), has = pick(d, m, 'asset', 1), owes = pick(d, m, 'liability', -1), own = pick(d, m, 'equity', -1)
  const profit = profitLoss(d, es, '0001-01-01', at).profit
  const left = r2(sum(has, (x) => x.amount)), right = r2(sum([...owes, ...own], (x) => x.amount) + profit)
  return { has, owes, own, profit, left, right }
}

export const BUCKETS = ['0 to 30 days', '31 to 60 days', '61 to 90 days', 'Over 90 days']
/** Splits what is still owed by age. Payments settle the oldest amounts first. */
export function ageing(items: { date: ISODate; amount: number }[], paid: number, at: ISODate): number[] {
  const out = [0, 0, 0, 0]; let left = paid
  for (const x of [...items].sort((a, b) => a.date.localeCompare(b.date))) {
    const cut = Math.min(left, x.amount); left = r2(left - cut)
    const age = diffDays(x.date, at)
    out[age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3] += x.amount - cut
  }
  return out.map(r2)
}
export const companyAgeing = (d: Data, id: string, at = d.businessDate) => {
  const on = d.payments.filter((p) => p.date <= at && p.mode === 'company' && p.refType === 'stay' && d.stays.find((s) => s.id === p.refId)?.companyId === id)
  return ageing(on.filter((p) => p.amount > 0), r2(sum(d.payments.filter((p) => p.refType === 'company' && p.refId === id && p.date <= at), (p) => p.amount) - sum(on.filter((p) => p.amount < 0), (p) => p.amount)), at)
}
export const supplierAgeing = (d: Data, id: string, at = d.businessDate) => {
  const out = [0, 0, 0, 0]
  for (const p of d.purchases) if (p.supplierId === id && p.date <= at) ageing([{ date: p.date, amount: p.total }], r2(p.paid + (p.returned ?? 0)), at).forEach((v, i) => { out[i] = r2(out[i] + v) })
  return out
}

const x = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** Tally import file: ledgers first, then one voucher per entry. In Tally a debit is a negative amount. */
export function tallyXml(d: Data, from: ISODate, to: ISODate) {
  const acc = new Map(accounts(d).map((a) => [a.id, a]))
  const list = entries(d).filter((e) => e.date >= from && e.date <= to && e.lines.length)
  const used = [...new Set(list.flatMap((e) => e.lines.map((l) => l.acc)))]
  const parent = (a?: Account) => !a ? 'Suspense A/c' : a.id === 'cash' ? 'Cash-in-Hand' : a.id === 'bank' ? 'Bank Accounts' : a.party === 'company' ? 'Sundry Debtors' : a.party === 'supplier' ? 'Sundry Creditors' : ['cgst', 'sgst', 'gstin', 'tds'].includes(a.id) ? 'Duties & Taxes'
    : a.id === 'purchases' ? 'Purchase Accounts' : { asset: 'Current Assets', liability: 'Current Liabilities', income: ['room', 'food', 'events', 'other', 'returns'].includes(a.id) ? 'Sales Accounts' : 'Indirect Incomes', expense: 'Indirect Expenses', equity: 'Capital Account' }[a.group]
  const type: Record<string, string> = { Receipt: 'Receipt', Refund: 'Payment', Bill: 'Sales', 'Credit note': 'Credit Note', Purchase: 'Purchase', 'Goods returned': 'Debit Note', 'Supplier payment': 'Payment', Expense: 'Payment', Payment: 'Payment', Contra: 'Contra' }
  const name = (id: string) => x(acc.get(id)?.name ?? id)
  const msg = (s: string) => `<TALLYMESSAGE xmlns:UDF="TallyUDF">${s}</TALLYMESSAGE>`
  const ledgers = used.map((id) => msg(`<LEDGER NAME="${name(id)}" ACTION="Create"><NAME>${name(id)}</NAME><PARENT>${x(parent(acc.get(id)))}</PARENT></LEDGER>`))
  const vouchers = list.map((e) => { const t = type[e.kind] ?? 'Journal'; return msg(`<VOUCHER VCHTYPE="${t}" ACTION="Create"><DATE>${e.date.replace(/-/g, '')}</DATE><VOUCHERTYPENAME>${t}</VOUCHERTYPENAME>${e.no ? `<VOUCHERNUMBER>${x(e.no)}</VOUCHERNUMBER>` : ''}<NARRATION>${x(e.text)}</NARRATION>${e.lines.map((l) => `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${name(l.acc)}</LEDGERNAME><ISDEEMEDPOSITIVE>${l.dr ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE><AMOUNT>${(l.cr - l.dr).toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>`).join('')}</VOUCHER>`) })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME></REQUESTDESC><REQUESTDATA>\n${[...ledgers, ...vouchers].join('\n')}\n</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`
}
