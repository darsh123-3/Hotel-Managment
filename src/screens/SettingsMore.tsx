import { Plus, Trash2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { ChargeItem, ChargeKind, Meal, MealPlan, Outlet, PayMode, Role, SetMenu, Settings as S, StoreRoom } from '../types'
import { inr, uid } from '../lib/util'
import { MAIN } from '../lib/stock'
import { t as tr } from '../i18n'
import { useStore } from '../store'
import { attempt, Badge, Button, Card, Check, Chips, Field, Input, Modal, Num, Select } from '../ui/kit'
import { PAY } from '../ui/shared'
import { NAV, roleName, screensFor } from '../ui/Shell'

type P = { f: S; set: (s: S) => void }

/** A list of plain words, shown as removable chips. */
function Words({ title, hint, list, onChange }: { title: string; hint?: string; list: string[]; onChange: (l: string[]) => void }) {
  const [v, set] = useState('')
  const add = () => { const x = v.trim(); if (x && !list.some((y) => y.toLowerCase() === x.toLowerCase())) onChange([...list, x]); set('') }
  return <Card title={title}>{hint && <p className="-mt-1 mb-3 text-mute">{hint}</p>}<div className="mb-3 flex flex-wrap gap-2">{list.map((x) => <span key={x} className="inline-flex h-9 items-center gap-1 rounded-full bg-sunk pr-1 pl-3.5 font-medium">{x}<button aria-label={`Remove ${x}`} className="flex size-7 items-center justify-center rounded-full text-mute hover:bg-surface hover:text-bad" onClick={() => onChange(list.filter((y) => y !== x))}><X size={14} /></button></span>)}{!list.length && <span className="text-mute">Nothing here</span>}</div><form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add() }}><Input aria-label={title} placeholder="Add another" value={v} onChange={(e) => set(e.target.value)} /><Button type="submit" icon={Plus} disabled={!v.trim()}>Add</Button></form></Card>
}

type Ed = { k: 'chargeItems'; v: ChargeItem } | { k: 'outlets'; v: Outlet } | { k: 'stores'; v: StoreRoom } | { k: 'setMenus'; v: SetMenu } | { k: 'mealPlans'; v: MealPlan }
export function Lists({ f, set }: P) {
  const s = useStore(), [ed, setEd] = useState<Ed | null>(null)
  const w = (k: keyof S['lists']) => (l: string[]) => set({ ...f, lists: { ...f.lists, [k]: l } })
  const add = (e: Ed) => <Button small icon={Plus} onClick={() => setEd(e)}>Add</Button>
  const table = (rows: { id: string; a: ReactNode; b?: string; c?: ReactNode; e: Ed }[]) => <table className="tbl"><tbody>{rows.map((r) => <tr key={r.id}><td><span className="font-medium">{r.a}</span>{r.b && <div className="text-[14px] text-mute">{r.b}</div>}</td>{r.c !== undefined && <td className="r">{r.c}</td>}<td className="r"><Button small onClick={() => setEd(r.e)}>Edit</Button></td></tr>)}</tbody></table>
  return <div className="grid items-start gap-5 xl:grid-cols-2">
    <Card title="Meal plans" pad={false} action={<Button small icon={Plus} onClick={() => setEd({ k: 'mealPlans', v: { id: uid(), name: '', meals: ['Breakfast'], adult: 0, child: 0 } })}>Add meal plan</Button>}><p className="px-4 pb-3 text-mute">{`Charged for each person, each night, on its own line of the bill with ${f.tax.food}% GST. A price change here applies to new bookings only.`}</p>{table(s.mealPlans.map((c) => ({ id: c.id, a: <>{c.name} {c.off && <Badge>Not offered</Badge>}</>, b: c.meals.length ? c.meals.join(', ') : 'No meals', c: c.adult || c.child ? <span className="whitespace-nowrap">{inr(c.adult)} an adult<span className="block text-[14px] text-mute">{inr(c.child)} a child</span></span> : 'No charge', e: { k: 'mealPlans', v: c } })))}</Card>
    <Words title="What to clean after checkout" hint="Housekeeping ticks these off when a guest leaves." list={f.lists.cleanFull} onChange={w('cleanFull')} />
    <Words title="What to clean each day" hint="For rooms where the guest is staying on." list={f.lists.cleanDaily} onChange={w('cleanDaily')} />
    <Words title="Teams that use stock" hint="Each stock item belongs to one or more of these. A team sees and asks for only its own items." list={f.lists.itemCats} onChange={w('itemCats')} />
    <Words title="Units for items" list={f.lists.units} onChange={w('units')} />
    <Card title="Extra charges" pad={false} action={add({ k: 'chargeItems', v: { id: uid(), name: '', kind: 'other', rate: 0, taxRate: f.tax.other, sac: '999799' } })}>{table(s.chargeItems.map((c) => ({ id: c.id, a: c.name, b: `${c.taxRate}% GST, SAC ${c.sac}`, c: inr(c.rate), e: { k: 'chargeItems', v: c } })))}</Card>
    <Card title="Set menus for events" pad={false} action={add({ k: 'setMenus', v: { id: uid(), name: '', rate: 500, items: '' } })}>{table(s.setMenus.map((c) => ({ id: c.id, a: c.name, b: c.items, c: `${inr(c.rate)} a plate`, e: { k: 'setMenus', v: c } })))}</Card>
    <Card title="Restaurant outlets" pad={false} action={add({ k: 'outlets', v: { id: uid(), name: '' } })}>{table(s.outlets.map((c) => ({ id: c.id, a: c.name, b: `${s.tables.filter((t) => t.outletId === c.id).length} tables`, e: { k: 'outlets', v: c } })))}</Card>
    <Card title="Store rooms" pad={false} action={add({ k: 'stores', v: { id: uid(), name: '' } })}>{table(s.stores.map((c) => ({ id: c.id, a: c.name, b: c.id === MAIN ? 'Purchases arrive here' : c.section ? `For ${tr(c.section)}` : c.station ? `Dishes made in the ${c.station.toLowerCase()} use this stock first` : 'Gives out stock by hand', e: { k: 'stores', v: c } })))}</Card>
    <Words title="Where bookings come from" list={f.lists.sources} onChange={w('sources')} />
    <Words title="Guest types" hint="For the report that shows who books most." list={f.lists.segments} onChange={w('segments')} />
    <Words title="Stewards" hint="Picked on each food order." list={f.lists.stewards} onChange={w('stewards')} />
    <Words title="Reasons for a free order" list={f.lists.freeReasons} onChange={w('freeReasons')} />
    <Words title="Event types" list={f.lists.eventTypes} onChange={w('eventTypes')} />
    <Words title="Repair types" list={f.lists.repairTypes} onChange={w('repairTypes')} />
    {ed && <EditList ed={ed} onClose={() => setEd(null)} />}
  </div>
}
const KINDS: [ChargeKind, string][] = [['laundry', 'Laundry'], ['transport', 'Transport'], ['minibar', 'Minibar'], ['food', 'Food'], ['damage', 'Damage'], ['other', 'Other']]
function EditList({ ed, onClose }: { ed: Ed; onClose: () => void }) {
  const s = useStore(), [v, setV] = useState<any>(ed.v), up = (p: object) => setV((x: object) => ({ ...x, ...p }))
  const old = (s[ed.k] as { id: string }[]).some((x) => x.id === ed.v.id)
  return <Modal title={old ? 'Edit' : 'Add'} onClose={onClose} footer={<>{old && <Button kind="danger" icon={Trash2} className="mr-auto" onClick={() => { if (attempt(() => { s.removeFrom(ed.k, ed.v.id); return true }, 'Deleted')) onClose() }}>Delete</Button>}<Button kind="primary" onClick={() => { if (attempt(() => { if (ed.k === 'mealPlans') { s.saveMealPlan(v); return true } if (!v.name.trim()) throw new Error('Enter a name'); s.saveList(ed.k, v); return true }, 'Saved')) onClose() }}>Save</Button></>}>
    <div className="grid grid-cols-2 gap-3"><Field label="Name" className="col-span-2"><Input value={v.name} onChange={(e) => up({ name: e.target.value })} /></Field>
      {ed.k === 'chargeItems' && <><Field label="Type"><Select value={v.kind} onChange={(e) => up({ kind: e })} options={KINDS} /></Field><Field label="Price before GST"><Num value={v.rate} onChange={(rate) => up({ rate })} /></Field><Field label="GST %"><Num value={v.taxRate} onChange={(taxRate) => up({ taxRate })} /></Field><Field label="SAC or HSN code"><Input value={v.sac} onChange={(e) => up({ sac: e.target.value })} /></Field></>}
      {ed.k === 'mealPlans' && <><div className="col-span-2"><div className="mb-1.5 text-[14px] font-medium text-mute">Meals included</div><Chips label="Meals included" options={['Breakfast', 'Lunch', 'Dinner']} value={v.meals} onChange={(m) => up({ meals: (['Breakfast', 'Lunch', 'Dinner'] as Meal[]).filter((x) => m.includes(x)) })} /></div><Field label="Each adult, per night"><Num value={v.adult} onChange={(adult) => up({ adult })} /></Field><Field label="Each child, per night"><Num value={v.child} onChange={(child) => up({ child })} /></Field><div className="col-span-2"><Check label="Offer this plan on new bookings" checked={!v.off} onChange={(on) => up({ off: !on })} /></div></>}
      {ed.k === 'setMenus' && <><Field label="Price per plate"><Num value={v.rate} onChange={(rate) => up({ rate })} /></Field><Field label="What is served" className="col-span-2"><textarea className="field" rows={3} value={v.items} onChange={(e) => up({ items: e.target.value })} /></Field></>}
      {ed.k === 'stores' && v.id !== MAIN && <Field label="Belongs to" hint="What this team asks for is moved here."><Select value={v.section ?? ''} onChange={(e) => up({ section: e || undefined })} options={[['', 'Nobody'], ...s.settings.lists.itemCats]} /></Field>}
      {ed.k === 'stores' && v.id !== MAIN && <Field label="Used by dishes made in"><Select value={v.station ?? ''} onChange={(e) => up({ station: e || undefined })} options={[['', 'None'], 'Kitchen', 'Bar']} /></Field>}</div></Modal>
}

const JOBS = Object.keys(roleName).filter((r) => r !== 'owner') as Role[]
export function Access({ f, set }: P) {
  const [job, setJob] = useState<Role>('manager')
  const on = screensFor(job, f.access).map((n) => n.to)
  const flip = (to: string) => { const next = on.includes(to) ? on.filter((x) => x !== to) : [...on, to]; if (next.length) set({ ...f, access: { ...f.access, [job]: next } }) }
  return <Card title="What each job can open"><p className="-mt-1 mb-4 text-mute">The owner can always open everything.</p><div className="mb-4 flex flex-wrap items-end gap-3"><Field label="Job" className="w-52"><Select value={job} onChange={(v) => setJob(v as Role)} options={JOBS.map((r): [string, string] => [r, roleName[r]])} /></Field>{f.access[job] && <Button onClick={() => { const { [job]: _, ...rest } = f.access; set({ ...f, access: rest }) }}>Back to usual</Button>}</div><div className="grid gap-x-6 sm:grid-cols-2">{NAV.filter((n) => n.to !== '/settings' || job === 'manager').map((n) => <Check key={n.to} label={<span className="flex items-center gap-2"><n.icon size={16} className={n.hue} aria-hidden />{n.label}</span>} checked={on.includes(n.to)} onChange={() => flip(n.to)} />)}</div></Card>
}

export function Billing({ f, set }: P) {
  const clean = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return <div className="grid items-start gap-5 xl:grid-cols-2">
    <Card title="Bill numbers"><p className="-mt-1 mb-3 text-mute">{`Leave a box empty to use ${f.invoicePrefix || 'the bill prefix'} for it. Set these at the start of a financial year.`}</p><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([['stay', 'Stays'], ['order', 'Restaurant'], ['event', 'Events'], ['sale', 'Counter sales']] as const).map(([k, l]) => <Field key={k} label={l}><Input maxLength={4} placeholder={f.invoicePrefix} value={f.series[k]} onChange={(e) => set({ ...f, series: { ...f.series, [k]: clean(e.target.value) } })} /></Field>)}</div></Card>
    <Card title="Ways to pay"><p className="-mt-1 mb-2 text-mute">Untick any you do not take.</p><div className="grid grid-cols-2">{PAY.map(([m, l]) => <Check key={m} label={l} checked={!f.payOff.includes(m)} onChange={(on) => { const off: PayMode[] = on ? f.payOff.filter((x) => x !== m) : [...f.payOff, m]; if (off.length < PAY.length) set({ ...f, payOff: off }) }} />)}</div></Card>
    <Card title="Foreign money" action={<Button small icon={Plus} onClick={() => set({ ...f, currencies: [...f.currencies, { code: '', rate: 1 }] })}>Add</Button>}><p className="-mt-1 mb-3 text-mute">Shows guests from abroad what they owe in their money. Bills stay in rupees. Update the rates yourself.</p>{f.currencies.map((c, i) => <div key={i} className="mb-2 flex items-end gap-2"><Field label="Code" className="w-24"><Input maxLength={3} value={c.code} onChange={(e) => set({ ...f, currencies: f.currencies.map((x, j) => (j === i ? { ...x, code: clean(e.target.value) } : x)) })} /></Field><Field label="Rupees for one" className="w-36"><Num value={c.rate} onChange={(rate) => set({ ...f, currencies: f.currencies.map((x, j) => (j === i ? { ...x, rate } : x)) })} /></Field><Button kind="ghost" icon={Trash2} aria-label="Remove" onClick={() => set({ ...f, currencies: f.currencies.filter((_, j) => j !== i) })} /></div>)}</Card>
    <Card title="Purchases and tables"><Check label="We claim back GST paid on purchases" checked={f.claimInputGst} onChange={(claimInputGst) => set({ ...f, claimInputGst })} /><p className="mt-1 mb-4 text-mute">Hotels that charge 5% usually cannot claim it. Ask your accountant.</p><Field label="Most table bookings in one hour" hint="0 means no limit" className="w-60"><Num value={f.tableLimit} onChange={(n) => set({ ...f, tableLimit: Math.floor(n) })} /></Field><Field label="Keep a booked table for (minutes)" hint="The same table cannot be booked again within this time." className="mt-4 w-60"><Num value={f.tableMinutes} onChange={(n) => set({ ...f, tableMinutes: Math.floor(n) })} /></Field></Card>
  </div>
}

export function GuestPages({ f, set }: P) {
  const fb = (p: Partial<S['feedback']>) => set({ ...f, feedback: { ...f.feedback, ...p } }), bk = (p: Partial<S['booking']>) => set({ ...f, booking: { ...f.booking, ...p } })
  return <div className="grid items-start gap-5 xl:grid-cols-2">
    <Card title="Booking page" action={<a className="font-medium text-brand underline" href="/book" target="_blank" rel="noreferrer">See your booking page</a>}><div className="space-y-3"><Check label="Take bookings online" checked={f.booking.open} onChange={(open) => bk({ open })} /><Field label="About the hotel"><textarea className="field" rows={3} value={f.booking.about} onChange={(e) => bk({ about: e.target.value })} /></Field><Field label="Cancellation rules"><textarea className="field" rows={2} value={f.booking.policy} onChange={(e) => bk({ policy: e.target.value })} /></Field><Field label="Ask for an advance of %" hint="Shows a UPI code after booking. Needs a UPI ID." className="w-60"><Num max={100} value={f.booking.advancePct} onChange={(advancePct) => bk({ advancePct: Math.min(100, advancePct) })} /></Field></div></Card>
    <div className="space-y-5"><Words title="Feedback questions" hint="Guests give each one 1 to 5 stars after checkout." list={f.feedback.questions} onChange={(questions) => fb({ questions })} />
      <Card title="Reviews"><div className="space-y-3"><Field label="Google review link"><Input type="url" value={f.feedback.googleUrl} onChange={(e) => fb({ googleUrl: e.target.value })} /></Field><Field label="TripAdvisor link"><Input type="url" value={f.feedback.tripUrl} onChange={(e) => fb({ tripUrl: e.target.value })} /></Field><Field label="Warn me when stars are below" className="w-60"><Num min={1} max={5} value={f.feedback.alertBelow} onChange={(alertBelow) => fb({ alertBelow })} /></Field></div></Card></div>
  </div>
}
