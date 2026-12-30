import type { Invoice, Settings } from '../types'
import { ascii } from './escpos'
import { invoiceTitle, upiLink } from './receipts'
import { fmtDateY, r2, rs } from './util'

export async function invoicePdf(i: Invoice, s: Settings): Promise<Blob> {
  const [{ jsPDF }, { default: QRCode }] = await Promise.all([import('jspdf'), import('qrcode')])
  const p = new jsPDF({ unit: 'mm', format: 'a4' })
  const L = 16, R = 194
  let y = 20
  const text = (v: string, x: number, yy: number, o: { size?: number; bold?: boolean; right?: boolean; grey?: boolean } = {}) => {
    p.setFont('helvetica', o.bold ? 'bold' : 'normal').setFontSize(o.size ?? 9.5).setTextColor(o.grey ? 95 : 20)
    p.text(ascii(v), x, yy, { align: o.right ? 'right' : 'left' })
  }
  const pageIf = (need: number) => { if (y + need > 280) { p.addPage(); y = 20 } }

  p.setFillColor(10, 107, 128).rect(0, 0, 210, 5, 'F').setFillColor(247, 168, 35).rect(0, 5, 210, 1.2, 'F')
  text(s.property.name, L, y, { size: 18, bold: true })
  text(invoiceTitle(i, s), R, y, { size: 14, bold: true, right: true })
  y += 6
  text(`${s.property.address}, ${s.property.city}`, L, y, { grey: true }); text(i.no, R, y, { right: true })
  y += 5
  text(`Phone ${s.property.phone}   ${s.property.email}`, L, y, { grey: true }); text(fmtDateY(i.date), R, y, { right: true })
  if (s.property.gstin) { y += 5; text(`GSTIN ${s.property.gstin}`, L, y, { grey: true }) }
  y += 6
  p.setDrawColor(210).line(L, y, R, y)
  y += 7
  text('Billed to', L, y, { grey: true, size: 8.5 })
  text(i.company || i.name || 'Walk-in customer', L, y + 5, { bold: true, size: 11 })
  let ly = y + 10
  if (i.company && i.name) { text(`Guest: ${i.name}`, L, ly); ly += 5 }
  if (i.gstin) { text(`GSTIN ${i.gstin}`, L, ly); ly += 5 }
  if (i.phone) { text(i.phone, L, ly); ly += 5 }
  i.meta.forEach(([k, v], n) => { text(k, 130, y + n * 5, { grey: true }); text(v, R, y + n * 5, { right: true }) })
  y = Math.max(ly, y + i.meta.length * 5) + 5

  const header = () => {
    p.setFillColor(225, 241, 245).rect(L, y - 4.5, R - L, 7, 'F')
    text('Description', L + 2, y, { bold: true, size: 8.5 }); text('SAC', 104, y, { bold: true, size: 8.5 })
    text('Qty', 128, y, { bold: true, size: 8.5, right: true }); text('Rate', 150, y, { bold: true, size: 8.5, right: true })
    text('GST', 165, y, { bold: true, size: 8.5, right: true }); text('Amount', R - 2, y, { bold: true, size: 8.5, right: true })
    y += 7.5
  }
  header()
  for (const l of i.lines) {
    p.setFont('helvetica', 'normal').setFontSize(9.5)
    const d = p.splitTextToSize(ascii(l.desc), 84) as string[]
    if (y + d.length * 5 > 275) { p.addPage(); y = 20; header() }
    d.forEach((x, n) => text(x, L + 2, y + n * 4.6))
    text(l.sac, 104, y); text(String(l.qty), 128, y, { right: true }); text(rs(l.rate), 150, y, { right: true })
    text(`${l.taxRate}%`, 165, y, { right: true }); text(rs(l.amount), R - 2, y, { right: true })
    y += d.length * 4.6 + 2
  }
  pageIf(60)
  p.line(L, y, R, y); y += 6
  const top = y
  const row = (k: string, v: number, bold = false) => { text(k, 130, y, { bold, size: bold ? 11 : 9.5 }); text(rs(v), R - 2, y, { bold, right: true, size: bold ? 11 : 9.5 }); y += bold ? 6.5 : 5 }
  row('Taxable value', i.taxable)
  for (const g of i.groups) if (g.rate) { row(`CGST ${g.rate / 2}%`, g.cgst); row(`SGST ${g.rate / 2}%`, g.sgst) }
  if (i.roundOff) row('Round off', i.roundOff)
  y += 1.5; row('Total Rs', i.total, true)
  if (i.paid) row('Paid', i.paid)
  const due = r2(i.total - i.paid)
  if (due) row(due > 0 ? 'Balance due' : 'Refund due', Math.abs(due), true)
  const upi = due > 0 ? upiLink(s, due, i.no) : ''
  if (upi) { p.addImage(await QRCode.toDataURL(upi, { margin: 1, width: 300 }), 'PNG', L, top - 3, 32, 32); text('Scan to pay by UPI', L, top + 33, { size: 8.5, grey: true }) }
  y = Math.max(y, top + 38) + 8
  pageIf(12)
  text(s.property.footer, L, y, { grey: true }); text('Authorised signatory', R, y, { grey: true, right: true })
  return p.output('blob')
}
