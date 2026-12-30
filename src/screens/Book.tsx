'use client'
import { CalendarCheck, Mail, MapPin, Phone } from 'lucide-react'
import { useState } from 'react'
import { useLang } from '../i18n'
import { roomTaxRate } from '../lib/billing'
import { rateFor, sellable } from '../lib/insights'
import { addDays, dateRange, diffDays, fmtClock, fmtDateY, inr, plural, r2, sum } from '../lib/util'
import { useStore } from '../store'
import { attempt, Button, Field, Input, Num } from '../ui/kit'
import { DateInput, TimeInput } from '../ui/picker'
import { LangSwitch } from '../ui/Lang'
import { Qr } from '../ui/shared'
import { upiLink } from '../lib/receipts'

/** Public booking page. Shows only prices and rooms left, never guest data. */
export default function Book() {
  useLang()
  const s = useStore()
  const p = s.settings.property, bk = s.settings.booking
  const [inn, setIn] = useState(s.businessDate), [out, setOut] = useState(addDays(s.businessDate, 1)), [adults, setAdults] = useState(2)
  const [type, setType] = useState<string | null>(null)
  const [f, set] = useState({ name: '', phone: '', email: '', eta: '', notes: '' })
  const [done, setDone] = useState<string | null>(null)
  const n = Math.max(1, diffDays(inn, out)), days = dateRange(inn, n)
  // One nightly rate per booking, averaged so the stay total equals the daily prices shown.
  const avg = (id: string) => Math.round(sum(days, (d) => rateFor(s, id, d)) / n)
  const total = (id: string) => { const a = avg(id); return Math.round(a * n * (1 + roomTaxRate(a, s.settings) / 100)) }
  const t = s.roomTypes.find((x) => x.id === type), b = s.stays.find((x) => x.id === done)
  const ask = b && bk.advancePct > 0 && p.upiId ? Math.round(b.rate * Math.max(1, diffDays(b.checkIn, b.checkOut)) * (1 + roomTaxRate(b.rate, s.settings) / 100) * bk.advancePct / 100) : 0
  const submit = () => {
    if (!bk.open) return
    if (f.phone.replace(/\D/g, '').length < 10) return attempt(() => { throw new Error('Enter a 10-digit phone number') })
    const ids = attempt(() => s.createStay({ ...f, roomTypeId: type!, rooms: 1, checkIn: inn, checkOut: out, adults, children: 0, rate: avg(type!), plan: 'EP', source: 'Website', advance: 0, advanceMode: 'upi' }))
    if (ids) setDone(ids[0])
  }
  return (
    <div className="min-h-dvh bg-bg">
      <header className="bg-linear-to-br from-nav via-nav-2 to-[#0a7180] px-5 pt-6 pb-24 text-white"><div className="mx-auto max-w-4xl"><div className="mb-6 flex sm:justify-end"><LangSwitch full onDark /></div><h1 className="text-4xl font-semibold md:text-5xl">{p.name}</h1><p className="mt-2 flex items-center gap-2 text-nav-ink"><MapPin size={16} />{p.address}, {p.city}</p><p className="mt-4 max-w-md text-lg">Book directly with us. No booking fees, and you pay at the hotel.</p>{bk.about && <p className="mt-3 max-w-xl text-nav-ink">{bk.about}</p>}</div></header>
      <main className="mx-auto -mt-14 max-w-4xl px-4 pb-16">
        {!bk.open && !b ? <section className="rounded-2xl border border-line bg-surface p-8 text-center"><h2 className="text-2xl font-semibold">Online booking is closed for now</h2><p className="mt-2 text-mute">{`Please call us on ${p.phone}.`}</p></section> : b ? <section className="rounded-2xl border border-line bg-surface p-8 text-center"><CalendarCheck size={40} className="mx-auto mb-3 text-ok" /><h2 className="text-2xl font-semibold">Your room is booked</h2><p className="mt-2">Booking number <b>{b.no}</b>. {fmtDateY(b.checkIn)} to {fmtDateY(b.checkOut)}.</p><p className="text-mute">Check-in starts at {fmtClock(p.checkInTime)}. Bring an ID card for each adult.</p>{ask > 0 && <div className="mx-auto mt-5 flex max-w-sm flex-col items-center gap-2 rounded-xl bg-sunk p-4"><p className="font-medium">{`Pay an advance of ${inr(ask)} by UPI`}</p><Qr value={upiLink(s.settings, ask, b.no)} /><p className="text-[14px] text-mute">The hotel confirms your payment.</p></div>}<a href={`/stay/${b.id}`} className="mt-5 inline-flex h-11 items-center rounded-lg bg-brand px-5 font-medium text-on-brand">Check in online and skip the queue</a></section> : <>
          <section className="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-3"><Field label="Check-in"><DateInput min={s.businessDate} value={inn} onChange={(v) => { if (v >= s.businessDate) { setIn(v); if (out <= v) setOut(addDays(v, 1)) } }} /></Field><Field label="Checkout"><DateInput from={inn} min={addDays(inn, 1)} value={out} onChange={(v) => v > inn && setOut(v)} /></Field><Field label="Adults"><Num min={1} max={6} value={adults} onChange={setAdults} /></Field></section>
          <div className="mt-5 space-y-3">{s.roomTypes.map((x, xi) => { const left = sellable(s, x.id, inn, out), fits = adults <= x.maxAdults; return (
            <article key={x.id} className={`relative flex flex-wrap items-center gap-4 overflow-hidden rounded-2xl border bg-surface p-5 pl-7 ${type === x.id ? 'border-brand ring-2 ring-brand/25' : 'border-line'}`}><span aria-hidden className="absolute inset-y-0 left-0 w-2" style={{ background: `var(--s${(xi % 4) + 1})` }} /><div className="min-w-52 flex-1"><h2 className="text-xl font-semibold">{x.name} room</h2><p className="text-mute">{x.amenities.join(', ')}. Up to {x.maxAdults} adults.</p>{left > 0 && left < 3 && <p className="mt-1 font-medium text-warn">Only {left} left for these dates</p>}</div><div className="max-sm:mr-auto sm:text-right"><div className="num font-display text-2xl font-semibold">{inr(total(x.id))}</div><div className="text-[14px] text-mute">{plural(n, 'night')}, GST included</div></div><Button kind={type === x.id ? 'primary' : 'plain'} className="h-11" disabled={!left || !fits} onClick={() => setType(x.id)}>{!left ? 'Sold out' : !fits ? 'Too small' : type === x.id ? 'Selected' : 'Choose'}</Button></article>) })}</div>
          {t && sellable(s, t.id, inn, out) > 0 && <form className="mt-5 rounded-2xl border border-line bg-surface p-5" onSubmit={(e) => { e.preventDefault(); submit() }}><h2 className="mb-3 text-xl font-semibold">Your details</h2><div className="grid gap-3 sm:grid-cols-2"><Field label="Full name"><Input required autoComplete="name" value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field><Field label="Mobile number"><Input required type="tel" autoComplete="tel" value={f.phone} onChange={(e) => set({ ...f, phone: e.target.value })} /></Field><Field label="Email (optional)"><Input type="email" autoComplete="email" value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} /></Field><Field label="Arrival time (optional)"><TimeInput optional value={f.eta} onChange={(v) => set({ ...f, eta: v })} /></Field><Field label="Anything we should know?" className="sm:col-span-2"><Input value={f.notes} onChange={(e) => set({ ...f, notes: e.target.value })} /></Field></div><Button kind="primary" type="submit" className="mt-4 h-12 w-full sm:w-auto sm:px-8">Book for {inr(r2(total(t.id)))}</Button></form>}
          {bk.policy && <p className="mt-5 text-mute">{bk.policy}</p>}
        </>}
        <footer className="mt-8 flex flex-wrap gap-6 text-mute"><span className="flex items-center gap-2"><Phone size={16} />{p.phone}</span><span className="flex items-center gap-2"><Mail size={16} />{p.email}</span></footer>
      </main>
    </div>
  )
}
