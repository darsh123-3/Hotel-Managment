'use client'
import { Banknote, CreditCard, Landmark, Plus, Printer, ReceiptText, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useLang } from '../i18n'
import type { Invoice, PayMode, Shift } from '../types'
import { dailyStats, paidBy } from '../lib/insights'
import { useQuery } from '../hooks/nav'
import { CASHLIKE } from '../lib/books'
import { shiftReceipt } from '../lib/receipts'
import { addDays, diffDays, fmtDate, fmtTime, fmtTs, inr, plural, r2, sum } from '../lib/util'
import { shiftCash, useStore } from '../store'
import { attempt, Badge, Button, Card, Empty, Field, Input, Modal, Num, Page, Select, Showing, Stat, Tabs } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { BillDialog, PAY, payName, printDoc } from '../ui/shared'
import { ModePick } from './StayDesk'

const NOTES = [500, 200, 100, 50, 20, 10]
const CATS = ['Vegetables', 'Laundry', 'Diesel', 'Electricity', 'Repairs', 'Salaries', 'Staff meals', 'Stationery', 'Marketing', 'Other']
export default function Accounts() {
  useLang()
  const s = useStore()
  const [qs, setQs] = useQuery(), tab = (qs.get('tab') ?? 'day') as 'day' | 'expenses' | 'shifts' | 'profit', setTab = (t: string) => setQs({ tab: t })
  const only = qs.get('method')
  const [dlg, setDlg] = useState<null | 'expense' | 'open' | 'close' | 'sale'>(null), [inv, setInv] = useState<Invoice | null>(null)
  const [day, setDay] = useState(s.businessDate)
  const shift = s.shifts.find((x) => !x.closedAt)
  const pays = s.payments.filter((p) => p.date === day), exps = s.expenses.filter((e) => e.date === day)
  const book = [...pays.map((p) => ({ ts: p.ts, what: paidBy(s, p.refId), note: p.note, mode: p.mode, amt: p.amount })), ...(only ? [] : exps).map((e) => ({ ts: e.ts, what: e.cat, note: e.note, mode: e.mode, amt: -e.amount })), ...(only ? [] : s.vouchers).filter((v) => v.date === day).flatMap((v) => v.lines.filter((l) => CASHLIKE.includes(l.acc)).map((l) => ({ ts: v.ts, what: `Voucher ${v.no}`, note: v.note, mode: l.acc as PayMode, amt: r2(l.dr - l.cr) })))].filter((b) => !only || b.mode === only).sort((a, b) => b.ts - a.ts)
  return (
    <Page title="Cash and accounts" actions={<><Button icon={ReceiptText} onClick={() => setDlg('sale')}>Counter sale</Button><Button icon={Plus} onClick={() => setDlg('expense')}>Add expense</Button>{shift ? <Button kind="primary" onClick={() => setDlg('close')}>Close shift</Button> : <Button kind="primary" onClick={() => setDlg('open')}>Open shift</Button>}</>}>
      {shift && <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-xl bg-brand-soft px-4 py-3"><span><b>{shift.by}</b> opened the shift {fmtTs(shift.openedAt)}</span><span className="num ml-auto">Cash that should be in the drawer: <b>{inr(shiftCash(s, shift))}</b></span></div>}
      <div className="mb-4 flex flex-wrap items-center gap-3"><Tabs value={tab} onChange={setTab} items={[['day', 'Day book'], ['expenses', 'Expenses'], ['shifts', 'Shifts'], ['profit', 'Profit']]} />{tab === 'day' && <DateInput aria-label="Day" className="!w-44" max={s.businessDate} value={day} onChange={(v) => v && setDay(v)} />}</div>
      {tab === 'day' && <><div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{(['cash', 'upi', 'card', 'bank'] as PayMode[]).map((m) => <Stat key={m} icon={{ cash: Banknote, upi: Smartphone, card: CreditCard, bank: Landmark }[m as 'cash']} hue={({ cash: 'green', upi: 'violet', card: 'blue', bank: 'amber' } as const)[m as 'cash']} label={`${payName(m)} received`} value={inr(r2(sum(pays.filter((p) => p.mode === m), (p) => p.amount)))} note={plural(pays.filter((p) => p.mode === m).length, 'payment')} on={only === m} onClick={() => setQs(only === m ? { tab: 'day' } : { tab: 'day', method: m })} />)}</div>
        {only && <Showing onClear={() => setQs({ tab: 'day' })}>{`Showing payments by ${payName(only)}`}</Showing>}
        <Card pad={false}>{book.length ? <table className="tbl"><thead><tr><th>Time</th><th>For</th><th>Method</th><th className="r">In</th><th className="r">Out</th></tr></thead><tbody>{book.map((b, i) => <tr key={i}><td>{fmtTime(b.ts)}</td><td><span className="font-medium">{b.what}</span><div className="text-[14px] text-mute">{b.note}</div></td><td>{payName(b.mode)}</td><td className="r">{b.amt > 0 && inr(b.amt)}</td><td className="r text-bad">{b.amt < 0 && inr(-b.amt)}</td></tr>)}</tbody></table> : <Empty title="Nothing recorded on this day" />}</Card></>}
      {tab === 'expenses' && <Card pad={false}><table className="tbl"><thead><tr><th>Date</th><th>For</th><th>Method</th><th>By</th><th className="r">Amount</th></tr></thead><tbody>{[...s.expenses].reverse().slice(0, 150).map((e) => <tr key={e.id}><td>{fmtDate(e.date)}</td><td><span className="font-medium">{e.cat}</span><div className="text-[14px] text-mute">{e.note}</div></td><td>{payName(e.mode)}</td><td>{e.by}</td><td className="r">{inr(e.amount)}</td></tr>)}</tbody></table>{!s.expenses.length && <Empty title="No expenses yet" />}</Card>}
      {tab === 'shifts' && <Card pad={false}><table className="tbl"><thead><tr><th>Staff</th><th>Opened</th><th>Closed</th><th className="r">Expected</th><th className="r">Counted</th><th className="r">Difference</th></tr></thead><tbody>{[...s.shifts].reverse().map((x) => { const d = r2((x.counted ?? 0) - (x.expected ?? 0)); return <tr key={x.id}><td className="font-medium">{x.by}{x.note && <div className="text-[14px] font-normal text-mute">{x.note}</div>}</td><td>{fmtTs(x.openedAt)}</td><td>{x.closedAt ? fmtTs(x.closedAt) : <Badge tone="ok">Open</Badge>}</td><td className="r">{inr(x.expected ?? shiftCash(s, x))}</td><td className="r">{x.closedAt && inr(x.counted ?? 0)}</td><td className="r">{x.closedAt && (d ? <Badge tone="bad">{inr(d)}</Badge> : <Badge tone="ok">Matches</Badge>)}</td></tr> })}</tbody></table></Card>}
      {tab === 'profit' && <Profit />}
      {dlg === 'expense' && <ExpenseForm onClose={() => setDlg(null)} />}
      {dlg === 'open' && <OpenShift onClose={() => setDlg(null)} />}
      {dlg === 'close' && shift && <CloseShift shift={shift} onClose={() => setDlg(null)} />}
      {dlg === 'sale' && <Sale onClose={() => setDlg(null)} onDone={(i) => { setDlg(null); setInv(i) }} />}
      {inv && <BillDialog inv={inv} onClose={() => setInv(null)} />}
    </Page>
  )
}
function Profit() {
  const s = useStore()
  const [from, setFrom] = useState(addDays(s.businessDate, -29)), [to, setTo] = useState(s.businessDate)
  const days = dailyStats(s, from, Math.max(1, diffDays(from, to) + 1))
  const ex = s.expenses.filter((e) => e.date >= from && e.date <= to)
  const inc: [string, number][] = [['Rooms', sum(days, (d) => d.rooms)], ['Food and drinks', sum(days, (d) => d.food)], ['Other services', sum(days, (d) => d.other)], ['Events', sum(days, (d) => d.events)]]
  const cats = [...new Set(ex.map((e) => e.cat))].map((c): [string, number] => [c, sum(ex.filter((e) => e.cat === c), (e) => e.amount)]).sort((a, b) => b[1] - a[1])
  const a = sum(inc, (x) => x[1]), b = sum(cats, (x) => x[1])
  const rows = (l: [string, number][], total: string, t: number) => <table className="tbl"><tbody>{l.map(([k, v]) => <tr key={k}><td>{k}</td><td className="r">{inr(Math.round(v))}</td></tr>)}<tr className="font-semibold"><td>{total}</td><td className="r">{inr(Math.round(t))}</td></tr></tbody></table>
  return <><div className="mb-4 flex flex-wrap items-end gap-3"><Field label="From"><DateInput value={from} max={to} onChange={(v) => v && setFrom(v)} /></Field><Field label="To"><DateInput value={to} min={from} onChange={(v) => v && setTo(v)} /></Field></div><div className="grid gap-5 lg:grid-cols-3"><Card title="Income before GST" pad={false}>{rows(inc, 'Total income', a)}</Card><Card title="Expenses" pad={false}>{rows(cats, 'Total expenses', b)}</Card><Card title="What is left"><p className={`num font-display text-4xl font-semibold ${a - b < 0 ? 'text-bad' : 'text-ok'}`}>{inr(Math.round(a - b))}</p><p className="mt-2 text-mute">Income less recorded expenses. It leaves out OTA commission, unpaid supplier bills and anything not entered here.</p></Card></div></>
}
function ExpenseForm({ onClose }: { onClose: () => void }) {
  const s = useStore(); const [f, set] = useState({ cat: CATS[0], amount: 0, mode: 'cash' as PayMode, note: '' })
  return <Modal title="Add expense" onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.addExpense(f); return true }, 'Expense saved')) onClose() }}>Save expense</Button>}><div className="grid grid-cols-2 gap-3"><Field label="Amount"><Num value={f.amount} onChange={(amount) => set({ ...f, amount })} /></Field><Field label="For"><Select value={f.cat} onChange={(v) => set({ ...f, cat: v })} options={CATS} /></Field><Field label="Paid by"><Select value={f.mode} onChange={(v) => set({ ...f, mode: v as PayMode })} options={PAY.slice(0, 4)} /></Field><Field label="Note"><Input value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} /></Field></div></Modal>
}
function OpenShift({ onClose }: { onClose: () => void }) {
  const s = useStore(); const last = [...s.shifts].reverse().find((x) => x.closedAt); const [a, set] = useState(last?.counted ?? 0)
  return <Modal title="Open shift" onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.openShift(a); return true }, 'Shift opened')) onClose() }}>Open shift</Button>}><Field label="Cash in the drawer now" hint={last ? `Last shift closed with ${inr(last.counted ?? 0)}` : undefined}><Num value={a} onChange={set} /></Field></Modal>
}
function CloseShift({ shift, onClose }: { shift: Shift; onClose: () => void }) {
  const s = useStore()
  const [n, set] = useState<Record<number, number>>({}), [coins, setCoins] = useState(0), [note, setNote] = useState('')
  const counted = r2(sum(NOTES, (x) => x * (n[x] ?? 0)) + coins), exp = shiftCash(s, shift), diff = r2(counted - exp)
  const done = () => {
    const modes = PAY.map(([m, l]): [string, number] => [l, r2(sum(s.payments.filter((p) => p.mode === m && p.ts >= shift.openedAt), (p) => p.amount))]).filter((x) => x[1])
    const r = attempt(() => s.closeShift(counted, note), 'Shift closed'); if (!r) return
    onClose(); void printDoc(shiftReceipt(s.settings, r, modes))
  }
  return <Modal title="Count cash and close" onClose={onClose} footer={<Button kind="primary" icon={Printer} disabled={diff !== 0 && !note.trim()} onClick={done}>Close and print slip</Button>}>
    <div className="grid grid-cols-2 gap-x-6 gap-y-2">{NOTES.map((x) => <label key={x} className="flex items-center gap-3"><span className="num w-12 font-medium">₹{x}</span><Num value={n[x] ?? 0} onChange={(v) => set({ ...n, [x]: Math.floor(v) })} /></label>)}<label className="flex items-center gap-3"><span className="w-12 font-medium">Coins</span><Num value={coins} onChange={setCoins} /></label></div>
    <dl className="num mt-4 rounded-xl bg-sunk p-4 [&>div]:flex [&>div]:justify-between"><div><dt>Counted</dt><dd>{inr(counted)}</dd></div><div><dt>Expected</dt><dd>{inr(exp)}</dd></div><div className={`font-semibold ${diff ? 'text-bad' : 'text-ok'}`}><dt>{diff ? (diff > 0 ? 'Extra' : 'Short') : 'Matches'}</dt><dd>{inr(Math.abs(diff))}</dd></div></dl>
    <Field label={diff ? 'Explain the difference' : 'Note for the next shift'} className="mt-3"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field></Modal>
}
function Sale({ onClose, onDone }: { onClose: () => void; onDone: (i: Invoice) => void }) {
  const s = useStore(); const [f, set] = useState({ name: '', phone: '', desc: '', qty: 1, rate: 0, taxRate: s.settings.tax.other, sac: '999799', mode: 'upi' as PayMode })
  return <Modal title="Counter sale" onClose={onClose} footer={<><span className="num mr-auto self-center font-display text-xl font-semibold">{inr(Math.round(f.qty * f.rate * (1 + f.taxRate / 100)))}</span><Button kind="primary" onClick={() => { const i = attempt(() => s.quickSale(f), 'Sale saved'); if (i) onDone(i) }}>Take payment</Button></>}><p className="mb-3 text-mute">For anyone not staying: pool pass, parking, day use of a room.</p><div className="grid grid-cols-2 gap-3"><Field label="What was sold" className="col-span-2"><Input value={f.desc} onChange={(e) => set({ ...f, desc: e.target.value })} /></Field><Field label="Quantity"><Num value={f.qty} onChange={(qty) => set({ ...f, qty })} /></Field><Field label="Price each"><Num value={f.rate} onChange={(rate) => set({ ...f, rate })} /></Field><Field label="GST %"><Num value={f.taxRate} onChange={(taxRate) => set({ ...f, taxRate })} /></Field><Field label="SAC or HSN code"><Input value={f.sac} onChange={(e) => set({ ...f, sac: e.target.value })} /></Field><Field label="Customer name"><Input value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field><Field label="Phone"><Input value={f.phone} onChange={(e) => set({ ...f, phone: e.target.value })} /></Field></div><div className="mt-4"><ModePick ota={false} value={f.mode} onChange={(mode) => set({ ...f, mode })} /></div></Modal>
}
