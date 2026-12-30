import QRCode from 'qrcode'
import type { Data, Invoice, Order, OrderItem, Settings, Shift } from '../types'
import { layout, type Block } from './escpos'
import { fmtDateY, fmtTs, r2, rs, sum } from './util'

export const upiLink = (s: Settings, amount: number, note: string) =>
  s.property.upiId ? `upi://pay?${new URLSearchParams({ pa: s.property.upiId, pn: s.property.name, am: amount.toFixed(2), cu: 'INR', tn: note })}` : ''

const head = (s: Settings): Block[] => [
  { t: 'text', v: s.property.name, align: 'c', bold: true, big: true },
  { t: 'text', v: `${s.property.address}, ${s.property.city}`, align: 'c' },
  { t: 'text', v: `Ph ${s.property.phone}`, align: 'c' },
  ...(s.property.gstin ? [{ t: 'text', v: `GSTIN ${s.property.gstin}`, align: 'c' } as Block] : []),
  { t: 'rule' },
]

export const invoiceTitle = (i: Invoice, s: Settings) => (i.provisional ? 'Provisional bill' : s.property.gstin ? 'Tax invoice' : 'Bill')

export function invoiceReceipt(i: Invoice, s: Settings): Block[] {
  const due = r2(i.total - i.paid)
  const upi = due > 0 ? upiLink(s, due, i.no) : ''
  return [
    ...head(s),
    { t: 'text', v: invoiceTitle(i, s).toUpperCase(), align: 'c', bold: true },
    { t: 'row', l: i.provisional ? 'Ref' : 'No', r: i.no },
    { t: 'row', l: 'Date', r: fmtDateY(i.date) },
    ...(i.name ? [{ t: 'row', l: 'Guest', r: i.name } as Block] : []),
    ...(i.company ? [{ t: 'row', l: 'Company', r: i.company } as Block] : []),
    ...(i.gstin ? [{ t: 'row', l: 'GSTIN', r: i.gstin } as Block] : []),
    ...i.meta.map(([l, r]): Block => ({ t: 'row', l, r })),
    { t: 'rule' },
    ...i.lines.map((l): Block => ({ t: 'row', l: l.qty === 1 ? l.desc : `${l.qty} x ${l.desc}`, r: rs(l.amount) })),
    { t: 'rule' },
    { t: 'row', l: 'Taxable value', r: rs(i.taxable) },
    ...i.groups.filter((g) => g.rate).flatMap((g): Block[] => [
      { t: 'row', l: `CGST ${g.rate / 2}%`, r: rs(g.cgst) }, { t: 'row', l: `SGST ${g.rate / 2}%`, r: rs(g.sgst) }]),
    ...(i.roundOff ? [{ t: 'row', l: 'Round off', r: rs(i.roundOff) } as Block] : []),
    { t: 'row', l: 'TOTAL Rs', r: rs(i.total), bold: true },
    ...(i.paid ? [{ t: 'row', l: 'Paid', r: rs(i.paid) } as Block] : []),
    ...(due ? [{ t: 'row', l: due > 0 ? 'BALANCE DUE' : 'REFUND DUE', r: rs(Math.abs(due)), bold: true } as Block] : []),
    ...(upi ? [{ t: 'gap' }, { t: 'text', v: 'Scan to pay by UPI', align: 'c' }, { t: 'qr', v: upi }] as Block[] : []),
    { t: 'rule' },
    { t: 'text', v: s.property.footer, align: 'c' },
  ]
}

export function kotReceipt(o: Order, items: OrderItem[], where: string, kot: number, by: string): Block[] {
  return [
    { t: 'text', v: `KOT ${kot}`, align: 'c', bold: true, big: true },
    { t: 'text', v: where, align: 'c', bold: true, big: true },
    { t: 'row', l: `Order ${o.no}`, r: fmtTs(Date.now()) },
    { t: 'row', l: 'By', r: by },
    { t: 'rule' },
    ...items.flatMap((i): Block[] => [
      { t: 'text', v: `${i.qty} x ${i.name}`, bold: true },
      ...(i.note ? [{ t: 'text', v: `   >> ${i.note}` } as Block] : []),
    ]),
    { t: 'rule' },
    { t: 'text', v: `${sum(items, (i) => i.qty)} items` },
  ]
}

export function shiftReceipt(s: Settings, sh: Shift, byMode: [string, number][]): Block[] {
  return [
    ...head(s), { t: 'text', v: 'SHIFT CLOSING', align: 'c', bold: true },
    { t: 'row', l: 'Staff', r: sh.by }, { t: 'row', l: 'Opened', r: fmtTs(sh.openedAt) }, { t: 'row', l: 'Closed', r: fmtTs(sh.closedAt ?? Date.now()) }, { t: 'rule' },
    ...byMode.map(([l, r]): Block => ({ t: 'row', l, r: rs(r) })), { t: 'rule' },
    { t: 'row', l: 'Expected cash', r: rs(sh.expected ?? 0) }, { t: 'row', l: 'Counted cash', r: rs(sh.counted ?? 0) },
    { t: 'row', l: 'Difference', r: rs((sh.counted ?? 0) - (sh.expected ?? 0)), bold: true }, { t: 'gap' }, { t: 'text', v: 'Signature: ____________' },
  ]
}

export const testReceipt = (s: Settings): Block[] => [
  ...head(s), { t: 'text', v: 'Printer is working', align: 'c', bold: true }, { t: 'row', l: 'Paper width', r: `${s.printer.width} mm` },
  { t: 'row', l: 'Printed', r: fmtTs(Date.now()) }, { t: 'rule' },
]

export function invoiceText(i: Invoice, s: Settings) {
  const due = r2(i.total - i.paid)
  return [
    `*${s.property.name}*`, `${invoiceTitle(i, s)} ${i.no}, ${fmtDateY(i.date)}`, i.name ? `Guest: ${i.name}` : '', '',
    ...i.lines.map((l) => `${l.desc}${l.qty !== 1 ? ` x ${l.qty}` : ''}: ₹${rs(l.amount)}`), '',
    `GST: ₹${rs(i.cgst + i.sgst)}`, `*Total: ₹${rs(i.total)}*`, i.paid ? `Paid: ₹${rs(i.paid)}` : '', due > 0 ? `Balance: ₹${rs(due)}` : '', '', s.property.footer,
  ].filter((x, k, a) => x !== '' || a[k - 1] !== '').join('\n')
}

/** wa.me needs digits with the country code; Indian 10-digit numbers get 91. */
export function waLink(phone: string, text: string) {
  let n = phone.replace(/\D/g, '')
  if (n.length === 10) n = '91' + n
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
/** Print through any installed printer using the browser's print window. */
export async function printSystem(doc: Block[], mm: 58 | 80) {
  const px = mm === 58 ? 9.6 : 9.4
  const body = await Promise.all(layout(doc, mm).map(async (l) => l.qr
    ? `<div style="text-align:center">${await QRCode.toString(l.qr, { type: 'svg', width: 130, margin: 1 })}</div>`
    : `<div style="${l.bold ? 'font-weight:700;' : ''}${l.big ? 'font-size:2em;line-height:1.1;' : ''}">${esc(l.text) || '&nbsp;'}</div>`))
  const f = document.createElement('iframe')
  f.style.cssText = 'position:fixed;width:0;height:0;border:0'
  document.body.append(f)
  f.contentDocument!.write(`<style>@page{size:${mm}mm auto;margin:3mm}body{margin:0;font:${px}px/1.35 Consolas,'Courier New',monospace;white-space:pre}</style>${body.join('')}`)
  f.contentDocument!.close()
  f.contentWindow!.focus()
  f.contentWindow!.print()
  setTimeout(() => f.remove(), 60000)
}

export const whereOf = (d: Data, o: Order) =>
  o.type === 'table' ? d.tables.find((t) => t.id === o.tableId)?.name ?? 'Table'
    : o.type === 'room' ? `Room ${d.rooms.find((r) => r.id === d.stays.find((s) => s.id === o.stayId)?.roomId)?.number ?? '?'}` : 'Takeaway'
