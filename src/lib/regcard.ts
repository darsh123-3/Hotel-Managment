import type { Data, Stay } from '../types'
import { mealOf } from './billing'
import { ascii } from './escpos'
import { fmtClock, fmtDateY, fmtTs, rs } from './util'

/** A4 guest registration card, filled in from a booking, or blank to write on. */
export async function regCardPdf(d: Data, st?: Stay): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const p = new jsPDF({ unit: 'mm', format: 'a4' }), P = d.settings.property, L = 16, R = 194
  const text = (v: string, x: number, y: number, size = 10, bold = false, grey = false) => { p.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(grey ? 95 : 20); p.text(ascii(v), x, y) }
  let y = 20
  p.setFillColor(10, 107, 128).rect(0, 0, 210, 5, 'F').setFillColor(247, 168, 35).rect(0, 5, 210, 1.2, 'F')
  text(P.name, L, y, 18, true); y += 6; text(`${P.address}, ${P.city}   Phone ${P.phone}`, L, y, 9.5, false, true); y += 10
  text('Guest registration card', L, y, 14, true); if (st) text(st.no, 170, y, 11, true); y += 8
  p.setDrawColor(190)
  const box = (label: string, v: string, x: number, w: number) => { p.rect(x, y, w, 13); text(label, x + 2, y + 4.2, 7.5, false, true); if (v) text((p.setFontSize(10).splitTextToSize(ascii(v), w - 4) as string[])[0], x + 2, y + 10, 10) }
  const row = (cells: [string, string, number][]) => { let x = L; for (const [a, b, w] of cells) { box(a, b, x, w * 178); x += w * 178 } y += 13 }
  const g = d.guests.find((q) => q.id === st?.guestId), room = d.rooms.find((q) => q.id === st?.roomId), type = d.roomTypes.find((q) => q.id === st?.roomTypeId), co = d.companies.find((q) => q.id === st?.companyId)
  row([['Full name', g?.name ?? '', 0.6], ['Phone', g?.phone ?? '', 0.4]])
  row([['Address', g?.address ?? '', 0.6], ['City', g?.city ?? '', 0.4]])
  row([['Email', g?.email ?? '', 0.4], ['Nationality', g?.nationality ?? '', 0.3], ['Date of birth', g?.dob ? fmtDateY(g.dob) : '', 0.3]])
  row([['ID type', g?.idType ?? '', 0.4], ['ID number', g?.idNumber ?? '', 0.6]])
  row([['Arrival', st ? (st.arrivedAt ? fmtTs(st.arrivedAt) : fmtDateY(st.checkIn)) : '', 0.35], ['Departure', st ? fmtDateY(st.checkOut) : '', 0.35], ['Adults / children', st ? `${st.adults} / ${st.children}` : '', 0.3]])
  row([['Room', room?.number ?? '', 0.2], ['Room type', type?.name ?? '', 0.3], ['Rate per night, before GST', st ? `Rs ${rs(st.rate)}` : '', 0.25], ['Meal plan', st ? mealOf(d, st).name : '', 0.25]])
  row([['Company', co?.name ?? '', 0.6], ['Company GSTIN', co?.gstin ?? '', 0.4]])
  y += 7; text('Other guests in the room', L, y, 10.5, true); y += 3
  const mates = (st?.mates ?? []).map((id) => d.guests.find((q) => q.id === id))
  for (let i = 0; i < Math.max(3, mates.length); i++) row([['Name', mates[i]?.name ?? '', 0.45], ['ID type and number', mates[i]?.idNumber ? `${mates[i]!.idType} ${mates[i]!.idNumber}` : '', 0.4], ['Age', '', 0.15]])
  y += 7; text('For guests from abroad', L, y, 10.5, true); y += 3
  row([['Passport number', '', 0.34], ['Place and date of issue', '', 0.33], ['Valid until', '', 0.33]])
  row([['Visa number', '', 0.34], ['Visa valid until', '', 0.33], ['Arrived from / going to', '', 0.33]])
  y += 8
  for (const l of [`Check-in from ${fmtClock(P.checkInTime)}, checkout by ${fmtClock(P.checkOutTime)}. Please keep valuables in the hotel safe.`, 'I agree to follow the hotel rules and to pay my bill before leaving.']) { text(l, L, y, 9, false, true); y += 5 }
  y += 14; p.line(L, y, 80, y); p.line(125, y, R, y); text('Guest signature', L, y + 4.5, 8.5, false, true); text('Front desk', 125, y + 4.5, 8.5, false, true)
  return p.output('blob')
}
