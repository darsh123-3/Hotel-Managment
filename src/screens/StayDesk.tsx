'use client'
import { ArrowLeft, BadgeIndianRupee, BedDouble, CalendarClock, FileText, LogIn, LogOut, MessageCircle, Pencil, Percent, Plus, QrCode, ReceiptText, Star, Undo2, UserPlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathId, useQuery } from '../hooks/nav'
import { useLang } from '../i18n'
import type { ChargeKind, Invoice, PayMode, Stay } from '../types'
import { chargeLine, mealOf, mealPerNight, nightsOf, paidFor, stayBill } from '../lib/billing'
import { freeRooms } from '../lib/insights'
import { waLink } from '../lib/receipts'
import { addDays, fmtClock, fmtDate, fmtDateY, fmtTs, inr, plural, r2 } from '../lib/util'
import { useStore } from '../store'
import { attempt, Badge, Button, Card, Check, Empty, Field, Input, Modal, Num, Page, ReasonDialog, Select } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { regCardPdf } from '../lib/regcard'
import { BillDialog, ID_TYPES, PAY, payName, Qr, StayBadge } from '../ui/shared'
import { useUi } from '../ui/Shell'
import { MealPick } from './BookingDialog'

type Dlg = null | 'mate' | 'checkin' | 'charge' | 'pay' | 'refund' | 'discount' | 'change' | 'out' | 'link' | 'cancel' | 'noshow' | { voidId: string } | { inv: Invoice }
export default function StayDesk() {
  useLang()
  const id = usePathId()
  const [qs, setQs] = useQuery()
  const s = useStore()
  const st = s.stays.find((x) => x.id === id)
  const [dlg, setDlg] = useState<Dlg>(null)
  useEffect(() => { if (qs.get('checkin') && st?.status === 'reserved') { setDlg('checkin'); setQs({}) } }, [qs]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!st) return <Page title="Booking not found"><Link href="/bookings" className="text-brand underline">Back to bookings</Link></Page>
  const g = s.guests.find((x) => x.id === st.guestId)!, co = s.companies.find((c) => c.id === st.companyId)
  const room = s.rooms.find((r) => r.id === st.roomId), type = s.roomTypes.find((t) => t.id === st.roomTypeId)
  const live = st.status === 'checkedin', ahead = st.status === 'reserved'
  const now = stayBill(st, s.settings), final = stayBill(st, s.settings, st.checkOut)
  const pays = s.payments.filter((p) => p.refId === id), paid = paidFor(s, id)
  const due = r2((live || st.status === 'checkedout' ? now.total : ahead ? final.total : 0) - paid)
  const group = st.groupId ? s.stays.filter((x) => x.groupId === st.groupId && x.id !== id) : []
  const close = () => setDlg(null), edit = () => useUi.getState().newBooking({ stayId: id }), plan = mealOf(s, st)
  const invoice = s.invoices.find((i) => i.refId === id)
  const provisional = (): Invoice => ({ ...final, no: st.no, date: s.businessDate, ts: Date.now(), kind: 'stay', refId: id, name: g.name, phone: g.phone, company: co?.name, gstin: co?.gstin, provisional: true, paid, meta: [['Room', room?.number ?? type?.name ?? ''], ['Arrival', fmtDateY(st.checkIn)], ['Departure', fmtDateY(st.checkOut)]] })
  const link = `${location.origin}/stay/${st.id}`
  const p = s.settings.property
  const msgs: [string, string][] = [
    ...(ahead ? [['Send booking confirmation', `Hello ${g.name}, your booking at ${p.name} is confirmed.\n${fmtDateY(st.checkIn)} to ${fmtDateY(st.checkOut)}, ${type?.name} room.\nTotal ${inr(final.total)} with GST, paid ${inr(paid)}.\nCheck-in from ${fmtClock(p.checkInTime)}. ${p.address}, ${p.city}.\nBooking no. ${st.no}`] as [string, string], ['Ask for an advance', `Hello ${g.name}, please pay an advance of ${inr(Math.round(final.total / 2))} to hold your room at ${p.name} for ${fmtDate(st.checkIn)}.${p.upiId ? ` UPI: ${p.upiId}` : ''} Booking no. ${st.no}`] as [string, string]] : []),
    ...(live ? [['Send balance reminder', `Hello ${g.name}, your balance at ${p.name} is ${inr(due)} so far. Please pay at the desk when convenient. Thank you.`] as [string, string]] : []),
    ...(st.status === 'checkedout' ? [['Say thank you', `Hello ${g.name}, thank you for staying at ${p.name}. We hope to see you again. Book directly with us next time for our best rate: ${p.phone}`] as [string, string]] : []),
  ]
  return (
    <Page title={<span className="flex flex-wrap items-center gap-3"><Link href="/bookings" aria-label="Back to bookings" className="rounded-lg p-1 text-mute hover:bg-sunk"><ArrowLeft size={20} /></Link>{g.name}<StayBadge s={st.status} />{ahead && st.holdUntil && <Badge tone="warn">{`On hold until ${fmtDate(st.holdUntil)}`}</Badge>}{g.vip && <Badge tone="warn">VIP</Badge>}</span>}
      sub={`${st.no}, ${room ? `room ${room.number}` : 'no room yet'}, ${fmtDate(st.checkIn)} to ${fmtDate(st.checkOut)} (${plural(nightsOf(st), 'night')})`}
      actions={<>
        {invoice && <Button kind="primary" icon={ReceiptText} onClick={() => setDlg({ inv: invoice })}>Open bill</Button>}
        {(live || ahead) && <Button icon={ReceiptText} onClick={() => setDlg({ inv: provisional() })}>Provisional bill</Button>}
        {ahead && <Button icon={Pencil} onClick={edit}>Edit booking</Button>}
        {ahead && st.holdUntil && <Button onClick={() => attempt(() => s.updateStay(id, { holdUntil: undefined }), 'Booking confirmed')}>Confirm booking</Button>}
        {ahead && <Button kind="primary" icon={LogIn} disabled={st.checkIn > s.businessDate} title={st.checkIn > s.businessDate ? 'Available on the arrival date' : undefined} onClick={() => setDlg('checkin')}>Check in</Button>}
        {live && <Button kind="primary" icon={LogOut} onClick={() => setDlg('out')}>Check out</Button>}
      </>}>
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Card title="Charges" pad={false} action={live && <div className="flex flex-wrap gap-2"><Button small icon={Plus} onClick={() => setDlg('charge')}>Add charge</Button><Button small icon={Percent} onClick={() => setDlg('discount')}>Discount</Button></div>}>
            {st.charges.length ? <table className="tbl"><thead><tr><th>Date</th><th>Details</th><th className="r">Amount</th><th className="r">GST</th><th /></tr></thead><tbody>
              {st.charges.map((c) => { const l = chargeLine(c, s.settings); return <tr key={c.id} className={c.voided ? 'text-mute line-through' : ''}><td className="whitespace-nowrap">{fmtDate(c.date)}</td><td>{l.desc}{c.qty !== 1 && ` × ${c.qty}`}<div className="text-[13.5px] text-mute">{c.voided ? `Removed: ${c.voided}` : c.by}</div></td><td className="r">{inr(l.amount)}</td><td className="r">{l.taxRate}%</td><td className="r">{live && !c.voided && <Button small kind="ghost" icon={X} aria-label={`Remove ${c.desc}`} onClick={() => setDlg({ voidId: c.id })} />}</td></tr> })}</tbody></table>
              : <Empty icon={BadgeIndianRupee} title="No charges yet">{ahead ? `Room rate ${inr(st.rate)} a night${mealPerNight(st) > 0 ? `, meals ${inr(mealPerNight(st))} a night` : ''}. Charges start after check-in.` : live ? 'Room charges are added each night, or at checkout.' : undefined}</Empty>}
            <dl className="num space-y-1 border-t border-line px-4 py-3 [&>div]:flex [&>div]:justify-between">
              <div><dt className="text-mute">Before GST</dt><dd>{inr(now.taxable)}</dd></div><div><dt className="text-mute">CGST and SGST</dt><dd>{inr(r2(now.cgst + now.sgst))}</dd></div>
              <div className="font-semibold"><dt>Bill so far</dt><dd>{inr(now.total)}</dd></div>
              {final.total !== now.total && (live || ahead) && <div className="text-mute"><dt>Expected on {fmtDate(st.checkOut)}</dt><dd>{inr(final.total)}</dd></div>}
            </dl>
          </Card>
          <Card title="Payments" pad={false} action={!['cancelled', 'noshow'].includes(st.status) ? <Button small icon={Plus} onClick={() => setDlg('pay')}>Take payment</Button> : paid > 0 && <Button small icon={Undo2} onClick={() => setDlg('refund')}>Refund advance</Button>}>
            {pays.length ? <table className="tbl"><tbody>{pays.map((x) => <tr key={x.id}><td>{fmtDate(x.date)}</td><td>{payName(x.mode)}{x.ref && ` (${x.ref})`}<div className="text-[13.5px] text-mute">{x.note} {x.by && `by ${x.by}`}</div></td><td className="r font-medium">{inr(x.amount)}</td></tr>)}</tbody></table> : <p className="px-4 py-5 text-mute">Nothing paid yet.</p>}
          </Card>
        </div>
        <div className="space-y-5">
          <div className={`rounded-xl p-4 ${due > 0 ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok'}`}><div className="font-medium">{due > 0 ? (ahead ? 'To collect' : 'Balance due') : due < 0 ? 'Paid in advance' : 'Fully paid'}</div><div className="num font-display text-3xl font-semibold">{inr(Math.abs(due))}</div><div>{inr(paid)} received</div>{due > 0 && g.nationality.trim().toLowerCase() !== 'india' && s.settings.currencies.some((c) => c.code && c.rate) && <div className="num mt-1 text-[14px]" translate="no">≈ {s.settings.currencies.filter((c) => c.code && c.rate).map((c) => `${c.code} ${(due / c.rate).toFixed(2)}`).join(' · ')}</div>}</div>
          <Card title="Stay" action={ahead ? <Button small icon={Pencil} onClick={edit}>Edit</Button> : live && <Button small icon={CalendarClock} onClick={() => setDlg('change')}>Change</Button>}>
            <dl className="space-y-1.5 [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&_dt]:text-mute [&_dd]:text-right">
              <div><dt>Room</dt><dd>{room ? `${room.number}, ${type?.name}` : type?.name}</dd></div><div><dt>Rate</dt><dd className="num">{inr(st.rate)} a night</dd></div><div><dt>Meal plan</dt><dd>{plan.name}{mealPerNight(st) > 0 && <span className="num block text-[14px] text-mute">{`${inr(mealPerNight(st))} a night`}</span>}{!st.meal && plan.meals.length > 0 && <span className="block text-[14px] text-mute">Included in the room rate</span>}</dd></div>
              <div><dt>Guests</dt><dd>{st.adults} adult{st.adults > 1 && 's'}{st.children > 0 && `, ${st.children} child`}</dd></div><div><dt>Booked through</dt><dd>{st.source}</dd></div>{st.ref && <div><dt>Their booking no.</dt><dd className="num">{st.ref}</dd></div>}{st.segment && <div><dt>Guest type</dt><dd>{st.segment}</dd></div>}
              {co && <div><dt>Company</dt><dd>{co.name}</dd></div>}{st.arrivedAt && <div><dt>Arrived</dt><dd>{fmtTs(st.arrivedAt)}</dd></div>}{st.leftAt && <div><dt>Left</dt><dd>{fmtTs(st.leftAt)}</dd></div>}{st.cancelReason && <div><dt>Reason</dt><dd>{st.cancelReason}</dd></div>}
            </dl>
            {st.notes && <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-warn">{st.notes}</p>}
          </Card>

          <Card title="Guest"><div className="space-y-1"><div>{g.phone || 'No phone'}</div>{g.email && <div>{g.email}</div>}<div className="text-mute">{[g.city, g.nationality].filter(Boolean).join(', ')}</div><div>{g.idNumber ? `${g.idType} ${g.idNumber}` : <span className="text-warn">No ID on file</span>}</div>{g.preferences && <Badge tone="brand">Likes: {g.preferences}</Badge>}</div></Card>
          {!['cancelled', 'noshow'].includes(st.status) && <Card title="Others in the room" action={(live || ahead) && <Button small icon={UserPlus} onClick={() => setDlg('mate')}>Add guest</Button>}>{st.mates?.length ? <ul className="space-y-2">{st.mates.map((m) => { const q = s.guests.find((x) => x.id === m); return q && <li key={m} className="flex items-center justify-between gap-2"><span><span className="block font-medium">{q.name}</span><span className="block text-[14px]">{q.idNumber ? <span className="text-mute">{`${q.idType} ${q.idNumber}`}</span> : <span className="text-warn">No ID on file</span>}</span></span>{(live || ahead) && <Button small kind="ghost" icon={X} aria-label={`Remove ${q.name}`} onClick={() => s.removeMate(id, m)} />}</li> })}</ul> : <p className="text-mute">{st.adults + st.children > 1 ? `${st.adults + st.children - 1} more staying. Add their names and IDs.` : 'Staying alone.'}</p>}</Card>}
          <Card title="Message and share"><div className="flex flex-col items-stretch gap-2">
            {msgs.map(([l, t]) => <Button key={l} icon={MessageCircle} disabled={!g.phone} className="justify-start" onClick={() => open(waLink(g.phone, t), '_blank', 'noopener')}>{l}</Button>)}
            {(live || ahead) && <Button icon={QrCode} className="justify-start" onClick={() => setDlg('link')}>{ahead ? 'Online check-in link' : 'Guest room page'}</Button>}
            <Button icon={FileText} className="justify-start" onClick={() => void regCardPdf(s, st).then((b) => open(URL.createObjectURL(b), '_blank'))}>Registration card</Button>
          </div></Card>
          {st.feedback && <Card title="Feedback"><div className="flex gap-0.5 text-gold" aria-label={`${st.feedback.stars} of 5`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} size={18} fill={i < st.feedback!.stars ? 'currentColor' : 'none'} />)}</div>{st.feedback.text && <p className="mt-1">{st.feedback.text}</p>}{st.feedback.answers && <dl className="mt-2 space-y-1 text-[14.5px]">{st.feedback.answers.map((x) => <div key={x.q} className="flex justify-between"><dt className="text-mute">{x.q}</dt><dd className="num">{`${x.stars} of 5`}</dd></div>)}</dl>}</Card>}
          {group.length > 0 && <Card title="Same group"><ul className="space-y-1">{group.map((x) => <li key={x.id}><Link className="text-brand hover:underline" href={`/stay-desk/${x.id}`}>{x.no}, {s.rooms.find((r) => r.id === x.roomId)?.number ?? 'no room yet'}</Link></li>)}</ul></Card>}
          {ahead && <div className="flex gap-2"><Button kind="danger" onClick={() => setDlg('cancel')}>Cancel booking</Button>{st.checkIn <= s.businessDate && <Button onClick={() => setDlg('noshow')}>Mark no-show</Button>}</div>}
        </div>
      </div>
      {dlg === 'checkin' && <CheckIn st={st} onClose={close} />}
      {dlg === 'mate' && <MateForm st={st} onClose={close} />}
      {dlg === 'charge' && <AddCharge id={id} onClose={close} />}
      {(dlg === 'pay' || dlg === 'refund') && <Pay st={st} refund={dlg === 'refund'} suggested={dlg === 'refund' ? paid : Math.max(0, due)} onClose={close} />}
      {dlg === 'discount' && <Discount id={id} onClose={close} />}
      {dlg === 'change' && <Change st={st} onClose={close} />}
      {dlg === 'out' && <CheckOut st={st} onClose={close} onDone={(inv) => setDlg({ inv })} />}
      {dlg === 'cancel' && <ReasonDialog title="Cancel this booking?" note={paid > 0 ? `${inr(paid)} was paid in advance. You can refund it after cancelling.` : undefined} action="Cancel booking" presets={['Guest cancelled', 'Duplicate booking', 'Payment not received']} onClose={close} onDone={(r) => attempt(() => s.cancelStay(id, r), 'Booking cancelled')} />}
      {dlg === 'noshow' && <ReasonDialog title="Mark as no-show?" note="The room is released for sale." action="Mark no-show" presets={['Did not arrive', 'Phone not answered']} onClose={close} onDone={(r) => attempt(() => s.cancelStay(id, r, true), 'Marked as no-show')} />}
      {dlg === 'link' && <Modal title={ahead ? 'Online check-in link' : 'Guest room page'} onClose={close}><div className="flex flex-col items-center gap-3 text-center"><Qr value={link} size={190} /><p>{ahead ? 'The guest fills in ID details before arriving.' : 'The guest sees the bill, orders food and asks for service.'}</p><a className="break-all text-brand underline" href={link} target="_blank" rel="noreferrer">{link}</a><p className="text-mute">Works on this computer for now. Guests’ own phones can open it once the backend is connected.</p></div></Modal>}
      {dlg && typeof dlg === 'object' && 'voidId' in dlg && <ReasonDialog title="Remove this charge?" action="Remove charge" presets={['Entered by mistake', 'Guest complaint', 'Manager approved']} onClose={close} onDone={(r) => attempt(() => s.voidCharge(id, dlg.voidId, r), 'Charge removed')} />}
      {dlg && typeof dlg === 'object' && 'inv' in dlg && <BillDialog inv={dlg.inv} onClose={close} />}
    </Page>
  )
}

function CheckIn({ st, onClose }: { st: Stay; onClose: () => void }) {
  const s = useStore()
  const g = s.guests.find((x) => x.id === st.guestId)!
  const out = st.checkOut > s.businessDate ? st.checkOut : addDays(s.businessDate, 1)
  const taken = new Set(s.stays.filter((x) => x.status === 'checkedin').map((x) => x.roomId))
  const rooms = freeRooms(s, null, s.businessDate, out, st.id).filter((r) => !taken.has(r.id) && (!s.settings.blockDirtyCheckIn || r.hk === 'clean')).sort((a, b) => Number(b.typeId === st.roomTypeId) - Number(a.typeId === st.roomTypeId))
  const mine = s.rooms.find((r) => r.id === st.roomId)
  const [f, set] = useState({ roomId: rooms.some((r) => r.id === st.roomId) ? st.roomId! : rooms[0]?.id ?? '', idType: g.idType ?? 'Aadhaar', idNumber: g.idNumber ?? '', nationality: g.nationality, city: g.city })
  const up = (p: Partial<typeof f>) => set((x) => ({ ...x, ...p }))
  const foreign = f.nationality.trim().toLowerCase() !== 'india'
  return (
    <Modal title={`Check in ${g.name}`} onClose={onClose} footer={<><Button onClick={onClose}>Not now</Button><Button kind="primary" icon={LogIn} disabled={!f.roomId || !f.idNumber.trim()} onClick={() => { if (attempt(() => { s.checkIn(st.id, f); return true }, `${g.name} is checked in`)) onClose() }}>Check in</Button></>}>
      <div className="space-y-4">
        {st.preCheckin && <p className="rounded-lg bg-ok-soft px-3 py-2 text-ok">The guest filled this in online. Match it with the ID card.</p>}
        {mine && !rooms.some((r) => r.id === mine.id) && <p className="rounded-lg bg-warn-soft px-3 py-2 text-warn">Room {mine.number} is not ready. A ready room is suggested below.</p>}
        <Field label="Room" hint={!rooms.length ? 'No clean, free room right now. Ask housekeeping to finish one.' : undefined}><Select value={f.roomId} onChange={(v) => up({ roomId: v })} options={rooms.map((r): [string, string] => [r.id, `${r.number}, ${s.roomTypes.find((t) => t.id === r.typeId)?.name}${r.typeId === st.roomTypeId ? '' : ' (different type, same rate)'}`])} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="ID type"><Select value={f.idType} onChange={(v) => up({ idType: v, idNumber: '' })} options={ID_TYPES} /></Field><Field label="ID number" hint={f.idType === 'Aadhaar' ? 'Only the last 4 digits are saved' : undefined}><Input value={f.idNumber} onChange={(e) => up({ idNumber: e.target.value })} /></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Nationality"><Input value={f.nationality} onChange={(e) => up({ nationality: e.target.value })} /></Field><Field label="City"><Input value={f.city} onChange={(e) => up({ city: e.target.value })} /></Field></div>
        {foreign && <p className="rounded-lg bg-info-soft px-3 py-2 text-info">Foreign guest: Form C must be filed with the FRRO within 24 hours. This stay is marked in the police register report.</p>}
      </div>
    </Modal>
  )
}

/** Adds one more person who sleeps in the room. The police register needs every adult. */
export function MateForm({ st, onClose }: { st: Stay; onClose: () => void }) {
  const s = useStore(), g = s.guests.find((x) => x.id === st.guestId)
  const [f, set] = useState({ name: '', phone: '', city: g?.city ?? '', nationality: g?.nationality ?? 'India', idType: 'Aadhaar', idNumber: '', gender: '' })
  const up = (p: Partial<typeof f>) => set((x) => ({ ...x, ...p }))
  const save = () => attempt(() => { s.addMate(st.id, f); return true }, 'Guest added')
  return <Modal title={`Add guest to room ${s.rooms.find((r) => r.id === st.roomId)?.number ?? st.no}`} onClose={onClose} footer={<><Button onClick={() => { if (save()) up({ name: '', phone: '', idNumber: '', gender: '' }) }}>Save and add another</Button><Button kind="primary" onClick={() => { if (save()) onClose() }}>Save guest</Button></>}><div className="grid grid-cols-2 gap-3"><Field label="Full name" className="col-span-2"><Input value={f.name} onChange={(e) => up({ name: e.target.value })} /></Field><Field label="ID type"><Select value={f.idType} onChange={(v) => up({ idType: v, idNumber: '' })} options={ID_TYPES} /></Field><Field label="ID number" hint={f.idType === 'Aadhaar' ? 'Only the last 4 digits are saved' : undefined}><Input value={f.idNumber} onChange={(e) => up({ idNumber: e.target.value })} /></Field><Field label="Phone"><Input type="tel" value={f.phone} onChange={(e) => up({ phone: e.target.value })} /></Field><Field label="City"><Input value={f.city} onChange={(e) => up({ city: e.target.value })} /></Field><Field label="Nationality"><Input value={f.nationality} onChange={(e) => up({ nationality: e.target.value })} /></Field><Field label="Gender"><Select value={f.gender} onChange={(v) => up({ gender: v })} options={[['', 'Not set'], 'Male', 'Female', 'Other']} /></Field></div></Modal>
}

function AddCharge({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useStore()
  const [f, set] = useState(() => { const c = s.chargeItems[0]; return { kind: c?.kind ?? ('other' as ChargeKind), desc: c?.name ?? '', qty: 1, rate: c?.rate ?? 0, taxRate: c?.taxRate ?? s.settings.tax.other, sac: c?.sac ?? '999799' } })
  const up = (p: Partial<typeof f>) => set((x) => ({ ...x, ...p }))
  return (
    <Modal title="Add a charge" onClose={onClose} footer={<><div className="mr-auto self-center text-mute">With GST <span className="num font-semibold text-ink">{inr(r2(f.qty * f.rate * (1 + f.taxRate / 100)))}</span></div><Button kind="primary" onClick={() => { if (attempt(() => { s.addCharge(id, f); return true }, 'Charge added')) onClose() }}>Add charge</Button></>}>
      <div className="mb-4 flex flex-wrap gap-2">{s.chargeItems.map((q) => <Button key={q.id} small kind={f.desc === q.name ? 'primary' : 'plain'} onClick={() => up({ kind: q.kind, desc: q.name, rate: q.rate, sac: q.sac, taxRate: q.taxRate })}>{q.name}</Button>)}</div>
      <div className="grid grid-cols-3 gap-3"><Field label="Description" className="col-span-3"><Input value={f.desc} onChange={(e) => up({ desc: e.target.value })} /></Field><Field label="Quantity"><Num value={f.qty} onChange={(qty) => up({ qty })} /></Field><Field label="Price each"><Num value={f.rate} onChange={(rate) => up({ rate })} /></Field><Field label="GST %"><Num value={f.taxRate} onChange={(taxRate) => up({ taxRate })} /></Field></div>
    </Modal>
  )
}

function Pay({ st, refund, suggested, onClose }: { st: Stay; refund: boolean; suggested: number; onClose: () => void }) {
  const s = useStore()
  const [amount, setAmount] = useState(suggested), [mode, setMode] = useState<PayMode>('upi'), [ref, setRef] = useState('')
  return (
    <Modal title={refund ? 'Refund advance' : 'Take payment'} onClose={onClose} footer={<Button kind="primary" disabled={!(amount > 0) || (refund && amount > suggested)} onClick={() => { if (attempt(() => { s.addPayment({ refType: 'stay', refId: st.id, mode, amount: refund ? -amount : amount, ref, note: refund ? 'Refund' : st.status === 'reserved' ? 'Advance' : 'Part payment' }); return true }, refund ? 'Refund recorded' : 'Payment saved')) onClose() }}>{refund ? 'Record refund' : 'Save payment'} {inr(amount)}</Button>}>
      <div className="space-y-4"><Field label="Amount"><Num className="h-13 font-display text-2xl" value={amount} onChange={setAmount} /></Field><ModePick value={mode} onChange={setMode} company={!!st.companyId && !refund} /><Field label="Reference (optional)"><Input placeholder="UPI or card reference" value={ref} onChange={(e) => setRef(e.target.value)} /></Field></div>
    </Modal>
  )
}
export const ModePick = ({ value, onChange, company, ota = true }: { value: PayMode; onChange: (m: PayMode) => void; company?: boolean; ota?: boolean }) => (
  <div role="radiogroup" aria-label="Payment method" className="flex flex-wrap gap-2">{PAY.filter(([m]) => m === value || !useStore.getState().settings.payOff.includes(m)).filter(([m]) => (m !== 'company' || company) && (m !== 'ota' || ota)).map(([m, l]) => <Button key={m} role="radio" aria-checked={m === value} kind={m === value ? 'primary' : 'plain'} onClick={() => onChange(m)}>{l}</Button>)}</div>
)

function Discount({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useStore()
  const [pct, set] = useState(10), [why, setWhy] = useState('')
  return (
    <Modal title="Room discount" onClose={onClose} footer={<Button kind="primary" disabled={!why.trim()} onClick={() => { if (attempt(() => { s.discountStay(id, pct, why); return true }, `${pct}% discount applied`)) onClose() }}>Apply {pct}%</Button>}>
      <div className="space-y-4"><Field label="Percent off room charges" hint="Applies to nights charged so far. For coming nights, change the rate instead. GST is worked out again on the lower price."><Num max={100} value={pct} onChange={set} /></Field><Field label="Reason"><Input value={why} onChange={(e) => setWhy(e.target.value)} /></Field>{pct >= s.settings.discountAlertPct && <p className="rounded-lg bg-warn-soft px-3 py-2 text-warn">Discounts of {s.settings.discountAlertPct}% or more are highlighted to the owner.</p>}</div>
    </Modal>
  )
}

/** For a guest who is already here. Bookings still to come use the booking form. */
function Change({ st, onClose }: { st: Stay; onClose: () => void }) {
  const s = useStore(), m = mealOf(s, st)
  const [f, set] = useState({ checkOut: st.checkOut, roomId: st.roomId ?? '', rate: st.rate, notes: st.notes, adults: st.adults, children: st.children, plan: st.plan, adult: m.adult, child: m.child })
  const up = (p: Partial<typeof f>) => set((x) => ({ ...x, ...p }))
  const free = freeRooms(s, null, s.businessDate, f.checkOut > s.businessDate ? f.checkOut : addDays(s.businessDate, 1), st.id)
  const mine = s.rooms.find((r) => r.id === st.roomId)
  const list = mine && !free.includes(mine) ? [mine, ...free] : free
  const save = () => attempt(() => {
    if (f.roomId !== st.roomId) s.moveStay(st.id, f.roomId, st.checkIn, f.checkOut)
    const meal = f.plan !== st.plan || f.adult !== m.adult || f.child !== m.child ? { plan: f.plan, meal: { adult: f.adult, child: f.child } } : {}
    s.updateStay(st.id, { checkOut: f.checkOut, rate: f.rate, notes: f.notes, ...(f.adults !== st.adults || f.children !== st.children ? { adults: f.adults, children: f.children } : {}), ...meal })
    return true
  }, 'Changes saved')
  return (
    <Modal title="Change stay" onClose={onClose} footer={<Button kind="primary" onClick={() => { if (save()) onClose() }}>Save changes</Button>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Checkout"><DateInput from={st.checkIn} min={s.businessDate > st.checkIn ? s.businessDate : addDays(st.checkIn, 1)} value={f.checkOut} onChange={(v) => v && up({ checkOut: v })} /></Field>
        <Field label="Room"><Select value={f.roomId} onChange={(v) => up({ roomId: v })} options={list.map((r): [string, string] => [r.id, `${r.number}, ${s.roomTypes.find((t) => t.id === r.typeId)?.name}${r.hk === 'clean' ? '' : ' (not clean)'}`])} /></Field>
        <Field label="Adults"><Num min={1} value={f.adults} onChange={(n) => up({ adults: Math.floor(n) })} /></Field><Field label="Children"><Num value={f.children} onChange={(n) => up({ children: Math.floor(n) })} /></Field>
        <div className="col-span-2 space-y-3"><MealPick plan={f.plan} adult={f.adult} child={f.child} onChange={up} /></div>
        <Field label="Rate per night"><Num value={f.rate} onChange={(rate) => up({ rate })} /></Field><p className="self-end pb-2 text-[14px] text-mute">Rate, meals and people apply to nights not charged yet.</p>
        <Field label="Notes" className="col-span-2"><textarea className="field" rows={2} value={f.notes} onChange={(e) => up({ notes: e.target.value })} /></Field>
      </div>
    </Modal>
  )
}

function CheckOut({ st, onClose, onDone }: { st: Stay; onClose: () => void; onDone: (i: Invoice) => void }) {
  const s = useStore()
  const bill = stayBill(st, s.settings, s.businessDate), paid = paidFor(s, st.id), due = r2(bill.total - paid)
  const [mode, setMode] = useState<PayMode>(st.companyId ? 'company' : 'upi'), [ref, setRef] = useState(''), [seen, setSeen] = useState(false)
  const orders = s.orders.filter((o) => o.status === 'open' && o.stayId === st.id)
  const go = () => {
    const inv = attempt(() => {
      if (due) s.addPayment({ refType: 'stay', refId: st.id, mode, amount: due, ref, note: due > 0 ? 'Settlement' : 'Refund' })
      return s.checkOut(st.id)
    }, 'Checked out')
    if (inv) onDone(inv)
  }
  return (
    <Modal title="Check out" onClose={onClose} footer={<Button kind="primary" icon={LogOut} disabled={!seen || orders.length > 0} onClick={go}>{due > 0 ? `Take ${inr(due)} and check out` : due < 0 ? `Refund ${inr(-due)} and check out` : 'Check out'}</Button>}>
      <div className="space-y-4">
        <dl className="num space-y-1 rounded-xl bg-sunk p-4 [&>div]:flex [&>div]:justify-between"><div><dt>{plural(bill.lines.filter((l) => l.desc.startsWith('Room charge')).length, 'night')} and extras</dt><dd>{inr(bill.taxable)}</dd></div><div><dt>GST</dt><dd>{inr(r2(bill.cgst + bill.sgst))}</dd></div><div><dt>Total</dt><dd>{inr(bill.total)}</dd></div><div><dt>Already paid</dt><dd>{inr(paid)}</dd></div><div className="border-t border-line pt-2 text-lg font-semibold"><dt>{due < 0 ? 'Refund' : 'Balance'}</dt><dd>{inr(Math.abs(due))}</dd></div></dl>
        {orders.length > 0 && <p className="rounded-lg bg-warn-soft px-3 py-2 text-warn">Food order {orders[0].no} is still open for this room. <Link className="underline" href={`/pos?stay=${st.id}`}>Open it</Link></p>}
        {due !== 0 && <><ModePick value={mode} onChange={setMode} company={!!st.companyId && due > 0} /><Field label="Reference (optional)"><Input value={ref} onChange={(e) => setRef(e.target.value)} /></Field></>}
        <Check label={<span className="flex items-center gap-2"><BedDouble size={16} /> Room checked: key returned, minibar and items fine</span>} checked={seen} onChange={setSeen} />
      </div>
    </Modal>
  )
}
