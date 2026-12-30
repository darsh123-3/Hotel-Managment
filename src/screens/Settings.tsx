'use client'
import { Download, Plus, Printer, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useLang } from '../i18n'
import type { Data, Hall, MenuItem, Role, Room, RoomType, Settings as S, Staff, Table } from '../types'
import { download, inr, today, uid } from '../lib/util'
import { testReceipt } from '../lib/receipts'
import { useQuery } from '../hooks/nav'
import { dataOf, me, useStore } from '../store'
import { attempt, Badge, Button, Card, Check, Field, Input, Modal, Num, Page, Select, Tabs, toast } from '../ui/kit'
import { TimeInput } from '../ui/picker'
import { PrinterButtons, printDoc, ReceiptView } from '../ui/shared'
import { canSetUp, roleName } from '../ui/Shell'
import { Preferences } from './Preferences'
import { Diet } from './Pos'
import { DishForm, newDish } from './DishForm'
import { Access, Billing, GuestPages, Lists } from './SettingsMore'

type T = 'me' | 'hotel' | 'billing' | 'lists' | 'pages' | 'rooms' | 'menu' | 'staff' | 'printer' | 'data'
type Ed = { k: 'type'; v: RoomType } | { k: 'room'; v: Room } | { k: 'table'; v: Table } | { k: 'hall'; v: Hall } | { k: 'staff'; v: Staff }
/** Everyone can set their own language and theme. Only those who run the hotel see the rest. */
export default function Settings() {
  useLang()
  const s = useStore(), role = me()?.role
  return role && canSetUp(role, s.settings.access) ? <Setup /> : <Page title="Settings"><Preferences /></Page>
}
function Setup() {
  const s = useStore()
  const [qs, setQs] = useQuery(), tab = (qs.get('tab') ?? 'me') as T, setTab = (t: T) => setQs({ tab: t })
  const [f, setF] = useState<S>(s.settings)
  const [ed, setEd] = useState<Ed | null>(null), [dish, setDish] = useState<MenuItem | null>(null)
  const [wipe, setWipe] = useState<null | 'demo' | 'clean'>(null)
  const file = useRef<HTMLInputElement>(null)
  const prop = (p: Partial<S['property']>) => setF({ ...f, property: { ...f.property, ...p } })
  const dirty = JSON.stringify(f) !== JSON.stringify(s.settings)
  const save = () => attempt(() => s.updateSettings(f), 'Settings saved')
  const P = (k: keyof S['property'], label: string, hint?: string, time = false) => <Field key={k} label={label} hint={hint}>{time ? <TimeInput value={f.property[k]} onChange={(v) => prop({ [k]: v })} /> : <Input value={f.property[k]} onChange={(e) => prop({ [k]: e.target.value })} />}</Field>
  return (
    <Page title="Settings" actions={dirty && <><Button onClick={() => setF(s.settings)}>Undo changes</Button><Button kind="primary" onClick={save}>Save settings</Button></>}>
      <div className="mb-5"><Tabs value={tab} onChange={setTab} items={[['me', 'Language and display'], ['hotel', 'Hotel and tax'], ['billing', 'Billing'], ['rooms', 'Rooms and halls'], ['menu', 'Menu and tables'], ['lists', 'Lists'], ['staff', 'Staff'], ['pages', 'Guest pages'], ['printer', 'Printer'], ['data', 'Backup']]} /></div>
      {tab === 'me' && <Preferences />}
      {tab === 'hotel' && <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Hotel"><div className="grid gap-3 sm:grid-cols-2">{P('name', 'Hotel name')}{P('phone', 'Phone')}{P('address', 'Address')}{P('city', 'City')}{P('email', 'Email')}{P('gstin', 'GSTIN', 'Printed on every tax invoice')}{P('upiId', 'UPI ID', 'Adds a scan-to-pay code to bills')}{P('wifi', 'Wi-Fi name', 'Shown on the guest room page')}{P('checkInTime', 'Check-in time', undefined, true)}{P('checkOutTime', 'Checkout time', undefined, true)}<Field label="Line at the bottom of bills" className="sm:col-span-2"><Input value={f.property.footer} onChange={(e) => prop({ footer: e.target.value })} /></Field></div></Card>
        <div className="space-y-5"><Card title="GST rates"><p className="mb-3 text-mute">Set to the hotel rates in force since 22 September 2025. Confirm with your accountant.</p>
          {f.tax.roomSlabs.map((x, i) => <div key={i} className="mb-3 grid grid-cols-2 gap-3"><Field label={x.upto === null ? 'Rooms above that' : 'Rooms up to, per night'}>{x.upto === null ? <Input disabled value="Any higher price" /> : <Num value={x.upto} onChange={(upto) => setF({ ...f, tax: { ...f.tax, roomSlabs: f.tax.roomSlabs.map((q, j) => (j === i ? { ...q, upto } : q)) } })} />}</Field><Field label="GST %"><Num value={x.rate} onChange={(rate) => setF({ ...f, tax: { ...f.tax, roomSlabs: f.tax.roomSlabs.map((q, j) => (j === i ? { ...q, rate } : q)) } })} /></Field></div>)}
          <div className="grid grid-cols-3 gap-3">{(['food', 'hall', 'other'] as const).map((k) => <Field key={k} label={{ food: 'Restaurant %', hall: 'Events %', other: 'Other services %' }[k]}><Num value={f.tax[k]} onChange={(n) => setF({ ...f, tax: { ...f.tax, [k]: n } })} /></Field>)}</div></Card>
          <Card title="Rules"><div className="grid grid-cols-3 gap-3"><Field label="Bill prefix" hint="Up to 4 letters"><Input maxLength={4} value={f.invoicePrefix} onChange={(e) => setF({ ...f, invoicePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} /></Field><Field label="Warn if a guest owes over"><Num value={f.creditLimit} onChange={(creditLimit) => setF({ ...f, creditLimit })} /></Field><Field label="Flag discounts from %"><Num value={f.discountAlertPct} onChange={(discountAlertPct) => setF({ ...f, discountAlertPct })} /></Field></div><div className="mt-3"><Check label="Only allow check-in to clean rooms" checked={f.blockDirtyCheckIn} onChange={(blockDirtyCheckIn) => setF({ ...f, blockDirtyCheckIn })} /></div></Card></div>
      </div>}
      {tab === 'billing' && <Billing f={f} set={setF} />}
      {tab === 'lists' && <Lists f={f} set={setF} />}
      {tab === 'pages' && <GuestPages f={f} set={setF} />}
      {tab === 'rooms' && <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Room types" pad={false} action={<Button small icon={Plus} onClick={() => setEd({ k: 'type', v: { id: uid(), name: '', rate: 2000, maxAdults: 2, extraBed: 500, amenities: [] } })}>Add type</Button>}><table className="tbl"><tbody>{s.roomTypes.map((t) => <tr key={t.id}><td><span className="font-medium">{t.name}</span><div className="text-[14px] text-mute">{t.amenities.join(', ')}</div></td><td className="r">{inr(t.rate)}</td><td className="r"><Button small onClick={() => setEd({ k: 'type', v: t })}>Edit</Button></td></tr>)}</tbody></table></Card>
        <Card title={`Rooms (${s.rooms.length})`} action={<Button small icon={Plus} onClick={() => setEd({ k: 'room', v: { id: uid(), number: '', floor: 1, typeId: s.roomTypes[0].id, hk: 'clean', hkSince: Date.now() } })}>Add room</Button>}><div className="flex flex-wrap gap-2">{s.rooms.map((r) => <button key={r.id} onClick={() => setEd({ k: 'room', v: r })} className="rounded-lg border border-line px-3 py-1.5 text-left hover:bg-sunk"><b className="font-display">{r.number}</b> <span className="text-[13.5px] text-mute">{s.roomTypes.find((t) => t.id === r.typeId)?.name}</span></button>)}</div></Card>
        <Card title="Event halls" pad={false} action={<Button small icon={Plus} onClick={() => setEd({ k: 'hall', v: { id: uid(), name: '', capacity: 100, rate: 10000 } })}>Add hall</Button>}><table className="tbl"><tbody>{s.halls.map((h) => <tr key={h.id}><td className="font-medium">{h.name}</td><td className="r">{h.capacity} people</td><td className="r">{inr(h.rate)}</td><td className="r"><Button small onClick={() => setEd({ k: 'hall', v: h })}>Edit</Button></td></tr>)}</tbody></table></Card>
      </div>}
      {tab === 'menu' && <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Card title={`Menu (${s.menu.length})`} pad={false} action={<Button small icon={Plus} onClick={() => setDish(newDish(s.menu[0]?.cat))}>Add menu item</Button>}><table className="tbl"><tbody>{[...s.menu].sort((a, b) => a.cat.localeCompare(b.cat)).map((m) => <tr key={m.id}><td><span className="flex gap-2 font-medium"><Diet veg={m.veg} />{m.name}{!m.active && <Badge>Hidden</Badge>}</span></td><td className="text-mute">{m.cat}</td><td className="r">{inr(m.price)}</td><td className="r"><Button small onClick={() => setDish(m)}>Edit</Button></td></tr>)}</tbody></table></Card>
        <Card title="Tables" action={<Button small icon={Plus} onClick={() => setEd({ k: 'table', v: { id: uid(), name: '', seats: 4, area: s.tables[0]?.area ?? 'Dining hall' } })}>Add table</Button>}><div className="flex flex-wrap gap-2">{s.tables.map((t) => <button key={t.id} onClick={() => setEd({ k: 'table', v: t })} className="rounded-lg border border-line px-3 py-1.5 hover:bg-sunk"><b className="font-display">{t.name}</b> <span className="text-[13.5px] text-mute">{t.seats} seats</span></button>)}</div></Card>
      </div>}
      {tab === 'staff' && <div className="grid items-start gap-5 xl:grid-cols-2"><Card title="Staff" pad={false} action={<Button small icon={Plus} onClick={() => setEd({ k: 'staff', v: { id: uid(), name: '', role: 'frontdesk', pin: '', active: true } })}>Add staff</Button>}><table className="tbl"><tbody>{s.staff.map((x) => <tr key={x.id}><td className="font-medium">{x.name}</td><td>{roleName[x.role]}</td><td>{x.active ? <Badge tone="ok">Active</Badge> : <Badge>Off</Badge>}</td><td className="r"><Button small onClick={() => setEd({ k: 'staff', v: x })}>Edit</Button></td></tr>)}</tbody></table><p className="border-t border-line px-4 py-3 text-mute">PINs decide which screens each person sees. They are a convenience on this computer, not strong security. Real logins come with the backend.</p></Card><Access f={f} set={setF} /></div>}
      {tab === 'printer' && <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Receipt printer"><div className="space-y-5"><PrinterButtons /><Field label="Paper width"><Select className="!w-44" value={String(f.printer.width)} onChange={(v) => { const n = { ...f, printer: { ...f.printer, width: Number(v) as 58 | 80 } }; setF(n); s.updateSettings({ ...s.settings, printer: n.printer }) }} options={[['58', '58 mm (2 inch)'], ['80', '80 mm (3 inch)']]} /></Field>
          <div><Check label="Print kitchen tickets as soon as an order is sent" checked={f.printer.autoKot} onChange={(autoKot) => { const p = { ...f.printer, autoKot }; setF({ ...f, printer: p }); s.updateSettings({ ...s.settings, printer: p }) }} /><Check label="Print restaurant bills as soon as they are paid" checked={f.printer.autoBill} onChange={(autoBill) => { const p = { ...f.printer, autoBill }; setF({ ...f, printer: p }); s.updateSettings({ ...s.settings, printer: p }) }} /></div>
          <Button icon={Printer} onClick={() => void printDoc(testReceipt(s.settings))}>Print a test</Button>
          <div className="border-t border-line pt-4 text-mute"><p className="font-medium text-ink">Which button to use</p><p className="mt-1"><b>Connect Bluetooth printer</b> is for newer Bluetooth LE printers, on a computer or Android phone.</p><p className="mt-1"><b>USB or paired printer</b> is for USB printers and older Bluetooth ones. Pair it in Windows Bluetooth settings first, then pick its COM port.</p><p className="mt-1">Both need Chrome or Edge. iPhones do not allow browser Bluetooth; use the normal print window there.</p></div></div></Card>
        <div className="overflow-x-auto rounded-xl bg-sunk p-5"><ReceiptView doc={testReceipt(s.settings)} mm={s.settings.printer.width} /></div>
      </div>}
      {tab === 'data' && <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Backup"><p className="mb-4 text-mute">Everything is stored in this browser on this computer. Clearing browser data erases it, so save a backup every day until the backend is connected.</p><div className="flex flex-wrap gap-2"><Button kind="primary" icon={Download} onClick={() => download(`hotel-backup-${today()}.json`, JSON.stringify(dataOf(s)), 'application/json')}>Save backup file</Button><Button icon={Upload} onClick={() => file.current?.click()}>Restore from file</Button>
          <input ref={file} type="file" accept="application/json" hidden onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ''; if (!x) return; try { const d = JSON.parse(await x.text()) as Data; if (d.version !== 1 || !Array.isArray(d.stays) || !Array.isArray(d.rooms) || !d.settings?.property) throw 0; if (!confirm('Replace everything on this computer with this backup?')) return; s.replaceAll(d); setF(d.settings); toast('Backup restored') } catch { toast('This is not a hotel backup file', true) } }} /></div></Card>
        <Card title="Start using it for your hotel"><p className="mb-4 text-mute">Clears the demo guests, bookings, bills and suppliers. Keeps the rooms, menu, staff and settings so you can edit them.</p><div className="flex flex-wrap gap-2"><Button kind="danger" onClick={() => setWipe('clean')}>Clear demo records</Button><Button onClick={() => setWipe('demo')}>Load demo hotel again</Button></div></Card>
      </div>}
      {wipe && <Modal title={wipe === 'clean' ? 'Clear all records?' : 'Load the demo hotel?'} onClose={() => setWipe(null)} footer={<><Button onClick={() => setWipe(null)}>Keep my data</Button><Button kind="danger" onClick={() => { if (wipe === 'clean') s.startClean(); else s.resetDemo(); setF(useStore.getState().settings); setWipe(null); toast('Done') }}>{wipe === 'clean' ? 'Clear records' : 'Replace with demo'}</Button></>}><p>Every guest, booking, bill and payment on this computer is erased. This cannot be undone. Save a backup first if you may need them.</p></Modal>}
      {ed && <Edit ed={ed} onClose={() => setEd(null)} />}
      {dish && <DishForm dish={dish} onClose={() => setDish(null)} />}
    </Page>
  )
}

function Edit({ ed, onClose }: { ed: Ed; onClose: () => void }) {
  const s = useStore()
  const [v, set] = useState<any>(ed.v)
  const up = (p: object) => set((x: any) => ({ ...x, ...p }))
  const key = ({ type: 'roomTypes', room: 'rooms', table: 'tables', hall: 'halls', staff: 'staff' } as const)[ed.k]
  const old = (s[key] as { id: string }[]).some((x) => x.id === ed.v.id)
  const save = () => attempt(() => {
    const label = String(v.name ?? v.number ?? '').trim()
    if (!label) throw new Error(ed.k === 'room' ? 'Enter the room number' : 'Enter a name')
    if (ed.k === 'room' && s.rooms.some((r) => r.id !== v.id && r.number === label)) throw new Error('That room number is already used')
    if (ed.k === 'staff') {
      if (!/^\d{4,6}$/.test(v.pin)) throw new Error('The PIN must be 4 to 6 digits')
      if (!s.staff.some((x) => x.id !== v.id && x.active && x.role === 'owner') && (v.role !== 'owner' || !v.active)) throw new Error('Keep at least one active owner')
    }
    s.saveList(key, v); return true
  }, 'Saved')
  const canDelete = old && ['room', 'table', 'hall'].includes(ed.k)
  const text = (k: string, l: string, p = {}) => <Field label={l}><Input value={v[k]} onChange={(e) => up({ [k]: e.target.value })} {...p} /></Field>
  const num = (k: string, l: string) => <Field label={l}><Num value={v[k]} onChange={(n) => up({ [k]: n })} /></Field>
  return (
    <Modal title={old ? 'Edit' : 'Add'} onClose={onClose} footer={<>{canDelete && <Button kind="danger" icon={Trash2} className="mr-auto" onClick={() => { if (attempt(() => { s.removeFrom(key as 'rooms', v.id); return true }, 'Deleted')) onClose() }}>Delete</Button>}<Button kind="primary" onClick={() => { if (save()) onClose() }}>Save</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        {ed.k === 'type' && <>{text('name', 'Name')}{num('rate', 'Usual price per night')}{num('maxAdults', 'Adults allowed')}{num('extraBed', 'Extra bed price')}<Field label="Features, separated by commas" className="col-span-2"><Input defaultValue={v.amenities.join(', ')} onChange={(e) => up({ amenities: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field></>}
        {ed.k === 'room' && <>{text('number', 'Room number')}{num('floor', 'Floor')}<Field label="Type" className="col-span-2"><Select value={v.typeId} onChange={(e) => up({ typeId: e })} options={s.roomTypes.map((t): [string, string] => [t.id, t.name])} /></Field></>}
        {ed.k === 'table' && <>{text('name', 'Table')}{num('seats', 'Seats')}{text('area', 'Area')}{s.outlets.length > 1 && <Field label="Outlet"><Select value={v.outletId ?? s.outlets[0].id} onChange={(e) => up({ outletId: e })} options={s.outlets.map((o): [string, string] => [o.id, o.name])} /></Field>}</>}
        {ed.k === 'hall' && <>{text('name', 'Hall')}{num('capacity', 'People')}{num('rate', 'Hall charge')}</>}
        {ed.k === 'staff' && <>{text('name', 'Name')}<Field label="Job"><Select value={v.role} onChange={(e) => up({ role: e as Role })} options={Object.entries(roleName)} /></Field>{text('pin', 'PIN, 4 to 6 digits', { inputMode: 'numeric', maxLength: 6, autoComplete: 'off' })}<div className="self-end"><Check label="Can sign in" checked={v.active} onChange={(active) => up({ active })} /></div></>}
      </div>
    </Modal>
  )
}
