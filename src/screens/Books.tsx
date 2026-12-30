'use client'
import clsx from 'clsx'
import { ArrowLeft, BookOpenText, Download, FileMinus2, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useLang } from '../i18n'
import type { AccGroup, PayMode, Voucher, VoucherLine } from '../types'
import { type Account, accounts, balances, balanceSheet, BUCKETS, CASHLIKE, companyAgeing, entries, type Entry, GROUPS, type Line, profitLoss, supplierAgeing, tallyXml } from '../lib/books'
import { addDays, download, fmtDate, fmtDateY, inr, r2, sum, uid } from '../lib/util'
import { useStore } from '../store'
import { attempt, Badge, Button, Card, Empty, Field, Input, Modal, Num, Page, Select, Tabs } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { ModePick } from './StayDesk'

type Tab = 'accounts' | 'vouchers' | 'pl' | 'sheet' | 'age' | 'credit'
const TYPES: [Voucher['type'], string, string][] = [['receipt', 'Money in', 'Money received that is not a guest or company payment, such as an OTA payout'], ['payment', 'Money out', 'Money paid that is not an expense or supplier bill, such as a loan or GST'], ['contra', 'Cash and bank', 'Cash put in the bank, or taken out of it'], ['journal', 'Journal', 'Any other correction between two accounts']]
export default function Books() {
  useLang()
  const s = useStore()
  const [tab, setTab] = useState<Tab>('accounts'), [acc, setAcc] = useState<string | null>(null)
  const [dlg, setDlg] = useState<null | 'voucher' | 'credit' | 'open' | 'account' | 'tally'>(null)
  const y = +s.businessDate.slice(0, 4), fy = `${+s.businessDate.slice(5, 7) >= 4 ? y : y - 1}-04-01`
  const [from, setFrom] = useState(fy), [to, setTo] = useState(s.businessDate)
  const all = useMemo(() => entries(s), [s]), list = useMemo(() => accounts(s), [s])
  const one = list.find((x) => x.id === acc)
  if (one) return <Statement a={one} all={all} list={list} back={() => setAcc(null)} />
  const dates = (only?: boolean) => <div className="no-print mb-4 flex flex-wrap items-end gap-3">{!only && <Field label="From"><DateInput max={to} value={from} onChange={(v) => v && setFrom(v)} /></Field>}<Field label={only ? 'As on' : 'To'}><DateInput min={only ? undefined : from} value={to} onChange={(v) => v && setTo(v)} /></Field></div>
  return (
    <Page title="Account books" sub="Bills, payments, purchases and expenses are entered here for you." actions={<><Button icon={Download} onClick={() => setDlg('tally')}>Send to Tally</Button><Button icon={FileMinus2} onClick={() => setDlg('credit')}>Credit note</Button><Button kind="primary" icon={Plus} onClick={() => setDlg('voucher')}>New voucher</Button></>}>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} items={[['accounts', 'Accounts'], ['vouchers', 'Vouchers'], ['pl', 'Profit and loss'], ['sheet', 'Balance sheet'], ['age', 'Dues by age'], ['credit', 'Credit notes']]} /></div>
      {tab === 'accounts' && <Ledgers list={list} all={all} at={to} open={setAcc} onOpening={() => setDlg('open')} onNew={() => setDlg('account')} />}
      {tab === 'vouchers' && <Card pad={false}>{s.vouchers.length ? <table className="tbl"><thead><tr><th>Date</th><th>Type</th><th>Accounts</th><th className="r">Amount</th><th>By</th></tr></thead><tbody>{[...s.vouchers].sort((a, b) => b.ts - a.ts).map((v) => <tr key={v.id}><td>{fmtDate(v.date)}<div className="text-[14px] text-mute">{v.no}</div></td><td>{TYPES.find((t) => t[0] === v.type)![1]}</td><td><div>{v.lines.map((l) => <span key={l.acc} className="mr-3 inline-block">{`${list.find((x) => x.id === l.acc)?.name ?? ''} ${l.dr ? '+' : '−'}${inr(l.dr || l.cr)}`}</span>)}</div>{v.note && <div className="text-[14px] text-mute">{v.note}</div>}</td><td className="r font-medium">{inr(r2(sum(v.lines, (l) => l.dr)))}</td><td>{v.by}</td></tr>)}</tbody></table> : <Empty icon={BookOpenText} title="No vouchers yet">Most entries are made for you. Use a voucher for bank deposits, OTA payouts, loans and corrections.</Empty>}</Card>}
      {tab === 'pl' && <>{dates()}<PL all={all} from={from} to={to} open={setAcc} /></>}
      {tab === 'sheet' && <>{dates(true)}<Sheet all={all} at={to} open={setAcc} /></>}
      {tab === 'age' && <div className="space-y-5"><Ages title="Companies owe the hotel" rows={s.companies.map((c) => [c.name, companyAgeing(s, c.id)])} /><Ages title="The hotel owes suppliers" rows={s.suppliers.map((c) => [c.name, supplierAgeing(s, c.id)])} /></div>}
      {tab === 'credit' && <Card pad={false}>{s.creditNotes.length ? <table className="tbl stack"><thead><tr><th>Credit note</th><th>Bill</th><th>Reason</th><th className="r">Before GST</th><th className="r">GST</th><th className="r">Total</th></tr></thead><tbody>{[...s.creditNotes].reverse().map((c) => <tr key={c.id}><td className="font-medium">{c.no}<div className="text-[14px] font-normal text-mute">{fmtDate(c.date)}, {c.name || 'Walk-in customer'}</div></td><td>{c.invoiceNo}</td><td>{c.reason}</td><td className="r" data-label="Before GST">{inr(c.taxable)}</td><td className="r" data-label="GST">{inr(r2(c.cgst + c.sgst))}</td><td className="r" data-label="Total">{inr(c.total)}</td></tr>)}</tbody></table> : <Empty icon={FileMinus2} title="No credit notes yet">Use one to reduce a bill that was already given to a guest.</Empty>}</Card>}
      {dlg === 'voucher' && <VoucherForm list={list} onClose={() => setDlg(null)} />}
      {dlg === 'credit' && <CreditForm onClose={() => setDlg(null)} />}
      {dlg === 'open' && <Openings list={list} onClose={() => setDlg(null)} />}
      {dlg === 'account' && <NewAccount onClose={() => setDlg(null)} />}
      {dlg === 'tally' && <Tally from={from} to={to} onClose={() => setDlg(null)} />}
    </Page>
  )
}

/** Shows a balance the way people say it: what kind of account it is decides which side is normal. */
const natural = (g: AccGroup, v: number) => (g === 'asset' || g === 'expense' ? v : -v)
function Ledgers({ list, all, at, open, onOpening, onNew }: { list: Account[]; all: Entry[]; at: string; open: (id: string) => void; onOpening: () => void; onNew: () => void }) {
  const [q, setQ] = useState(''), m = balances(all, at), t = q.trim().toLowerCase()
  const debit = r2(sum([...m.values()].filter((v) => v > 0), (v) => v)), credit = r2(-sum([...m.values()].filter((v) => v < 0), (v) => v))
  return <>
    <div className="mb-4 flex flex-wrap items-center gap-3"><Input className="sm:w-64" placeholder="Find an account" aria-label="Find an account" value={q} onChange={(e) => setQ(e.target.value)} /><Button onClick={onOpening}>Opening balances</Button><Button icon={Plus} onClick={onNew}>Add account</Button><span className="ml-auto">{debit === credit ? <Badge tone="ok">{`Books balance at ${inr(debit)}`}</Badge> : <Badge tone="bad">{`Out by ${inr(r2(debit - credit))}`}</Badge>}</span></div>
    <div className="grid items-start gap-5 lg:grid-cols-2">{(Object.keys(GROUPS) as AccGroup[]).map((g) => { const rows = list.filter((a) => a.group === g && (!t || a.name.toLowerCase().includes(t)) && (t || a.own || m.get(a.id) || CASHLIKE.includes(a.id))); return rows.length > 0 && <Card key={g} title={GROUPS[g]} pad={false}><table className="tbl"><tbody>{rows.map((a) => <tr key={a.id}><td><button className="text-left font-medium hover:underline" onClick={() => open(a.id)}>{a.name}</button></td><td className="r">{inr(natural(g, m.get(a.id) ?? 0))}</td></tr>)}</tbody></table></Card> })}</div>
  </>
}
function Statement({ a, all, list, back }: { a: Account; all: Entry[]; list: Account[]; back: () => void }) {
  const s = useStore()
  const [from, setFrom] = useState(addDays(s.businessDate, -29)), [to, setTo] = useState(s.businessDate)
  let run = balances(all, addDays(from, -1)).get(a.id) ?? 0
  const start = run
  const rows = all.filter((e) => e.date >= from && e.date <= to).flatMap((e) => e.lines.filter((l) => l.acc === a.id).map((l) => { run = r2(run + l.dr - l.cr); return { e, l, run, other: [...new Set(e.lines.filter((x) => x.acc !== a.id).map((x) => list.find((y) => y.id === x.acc)?.name ?? ''))].join(', ') } }))
  const n = (v: number) => inr(natural(a.group, v))
  return (
    <Page title={<span className="flex items-center gap-3"><button aria-label="Back to accounts" className="no-print rounded-lg p-1 text-mute hover:bg-sunk" onClick={back}><ArrowLeft size={20} /></button><span translate={a.party ? 'no' : undefined}>{a.name}</span></span>} sub={GROUPS[a.group]} actions={<div className="text-right"><div className="text-[14px] text-mute">Balance now</div><div className="num font-display text-2xl font-semibold">{n(balances(all, s.businessDate).get(a.id) ?? 0)}</div></div>}>
      <div className="no-print mb-4 flex flex-wrap items-end gap-3"><Field label="From"><DateInput max={to} value={from} onChange={(v) => v && setFrom(v)} /></Field><Field label="To"><DateInput min={from} value={to} onChange={(v) => v && setTo(v)} /></Field></div>
      <Card pad={false}><table className="tbl"><thead><tr><th>Date</th><th>Details</th><th>Other account</th><th className="r">Debit</th><th className="r">Credit</th><th className="r">Balance</th></tr></thead><tbody><tr><td>{fmtDate(from)}</td><td className="text-mute">Opening balance</td><td /><td /><td /><td className="r">{n(start)}</td></tr>{rows.slice(0, 500).map((r, i) => <tr key={i}><td>{fmtDate(r.e.date)}</td><td>{r.e.kind}{r.e.no && ` ${r.e.no}`}<div className="text-[14px] text-mute">{r.e.text}</div></td><td>{r.other}</td><td className="r">{r.l.dr > 0 && inr(r.l.dr)}</td><td className="r">{r.l.cr > 0 && inr(r.l.cr)}</td><td className="r">{n(r.run)}</td></tr>)}</tbody></table>{rows.length > 500 && <p className="px-4 py-3 text-mute">Showing the first 500 entries. Pick a shorter time.</p>}</Card>
    </Page>
  )
}
const Rows = ({ l, total, amount, open }: { l: Line[]; total: string; amount: number; open: (id: string) => void }) => <table className="tbl"><tbody>{l.map((x) => <tr key={x.acc.id}><td><button className="text-left hover:underline" onClick={() => open(x.acc.id)}>{x.acc.name}</button></td><td className="r">{inr(x.amount)}</td></tr>)}<tr className="font-semibold"><td>{total}</td><td className="r">{inr(amount)}</td></tr></tbody></table>
function PL({ all, from, to, open }: { all: Entry[]; from: string; to: string; open: (id: string) => void }) {
  const s = useStore(), p = profitLoss(s, all, from, to)
  return <><div className={clsx('mb-5 flex flex-wrap items-baseline justify-between gap-2 rounded-2xl px-5 py-4', p.profit < 0 ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok')}><span className="font-medium">{p.profit < 0 ? 'Loss' : 'Profit'}</span><span className="num font-display text-3xl font-semibold">{inr(Math.abs(p.profit))}</span></div><div className="grid items-start gap-5 lg:grid-cols-2"><Card title="Income" pad={false}><Rows l={p.income} total="Total income" amount={p.totalIncome} open={open} /></Card><Card title="Expenses" pad={false}><Rows l={p.expense} total="Total expenses" amount={p.totalExpense} open={open} /></Card></div><p className="mt-4 text-mute">Income counts when a bill is made. Stock counts as an expense when it is bought.</p></>
}
function Sheet({ all, at, open }: { all: Entry[]; at: string; open: (id: string) => void }) {
  const s = useStore(), x = balanceSheet(s, all, at)
  return <><div className="grid items-start gap-5 lg:grid-cols-2"><Card title={GROUPS.asset} pad={false}><Rows l={x.has} total="Total" amount={x.left} open={open} /></Card><Card title="What the hotel owes, and the owner’s money" pad={false}><Rows l={[...x.owes, ...x.own, { acc: { id: 'profit', name: 'Profit so far', group: 'equity' }, amount: x.profit }]} total="Total" amount={x.right} open={(id) => id !== 'profit' && open(id)} /></Card></div><p className="mt-4 text-mute">{x.left === x.right ? `Both sides match on ${fmtDateY(at)}.` : `The sides differ by ${inr(r2(x.left - x.right))}.`}</p></>
}
function Ages({ title, rows }: { title: string; rows: [string, number[]][] }) {
  const l = rows.map(([n, v]) => ({ n, v, t: r2(sum(v, (x) => x)) })).filter((x) => x.t)
  return <Card title={title} pad={false}>{l.length ? <table className="tbl stack"><thead><tr><th>Name</th>{BUCKETS.map((b) => <th key={b} className="r">{b}</th>)}<th className="r">Total</th></tr></thead><tbody>{l.map((x) => <tr key={x.n}><td className="font-medium" translate="no">{x.n}</td>{x.v.map((v, i) => <td key={i} className={clsx('r', i === 3 && v > 0 && 'font-medium text-bad')} data-label={BUCKETS[i]}>{v ? inr(v) : '—'}</td>)}<td className="r font-semibold" data-label="Total">{inr(x.t)}</td></tr>)}</tbody></table> : <Empty title="Nothing is owed" />}</Card>
}

function VoucherForm({ list, onClose }: { list: Account[]; onClose: () => void }) {
  const s = useStore()
  const [type, setType] = useState<Voucher['type']>('receipt'), [date, setDate] = useState(s.businessDate), [note, setNote] = useState('')
  const [cash, setCash] = useState('bank'), [other, setOther] = useState('ota'), [to, setTo] = useState('cash'), [amount, setAmount] = useState(0), [cut, setCut] = useState(0)
  const [rows, setRows] = useState([{ id: uid(), acc: 'capital', dr: 0, cr: 0 }, { id: uid(), acc: 'bank', dr: 0, cr: 0 }])
  const opt = (f: (a: Account) => boolean) => [...list].filter(f).sort((a, b) => a.name.localeCompare(b.name)).map((a): [string, string] => [a.id, a.name])
  const money = opt((a) => CASHLIKE.includes(a.id)), rest = opt((a) => !CASHLIKE.includes(a.id) && a.id !== 'round')
  const up = (id: string, p: object) => setRows((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const lines: VoucherLine[] = type === 'journal' ? rows : type === 'contra' ? [{ acc: to, dr: amount, cr: 0 }, { acc: cash, dr: 0, cr: amount }] : type === 'receipt' ? [{ acc: cash, dr: amount, cr: 0 }, { acc: 'commission', dr: other === 'ota' ? cut : 0, cr: 0 }, { acc: other, dr: 0, cr: r2(amount + (other === 'ota' ? cut : 0)) }] : [{ acc: other, dr: amount, cr: 0 }, { acc: cash, dr: 0, cr: amount }]
  const dr = r2(sum(rows, (r) => r.dr)), cr = r2(sum(rows, (r) => r.cr))
  return (
    <Modal wide={type === 'journal'} title="New voucher" onClose={onClose} footer={<>{type === 'journal' && <span className="mr-auto self-center text-mute">{dr === cr ? (dr ? 'Both sides match' : '') : `They differ by ${inr(r2(Math.abs(dr - cr)))}`}</span>}<Button kind="primary" onClick={() => { if (attempt(() => { s.saveVoucher({ type, date, note, lines }); return true }, 'Voucher saved')) onClose() }}>Save voucher</Button></>}>
      <div className="space-y-4">
        <Tabs value={type} onChange={(k) => { setType(k); if (k === 'payment') setOther('cgst'); if (k === 'receipt') setOther('ota') }} items={TYPES.map((t): [Voucher['type'], string] => [t[0], t[1]])} />
        <p className="text-mute">{TYPES.find((t) => t[0] === type)![2]}</p>
        {type === 'journal' ? <div>{rows.map((r) => <div key={r.id} className="mb-3 flex flex-wrap items-end gap-2"><Field label="Account" className="min-w-52 flex-1"><Select value={r.acc} onChange={(v) => up(r.id, { acc: v })} options={opt(() => true)} /></Field><Field label="Debit" className="w-28"><Num value={r.dr} onChange={(v) => up(r.id, { dr: v, cr: v ? 0 : r.cr })} /></Field><Field label="Credit" className="w-28"><Num value={r.cr} onChange={(v) => up(r.id, { cr: v, dr: v ? 0 : r.dr })} /></Field>{rows.length > 2 && <Button kind="ghost" icon={Trash2} aria-label="Remove" onClick={() => setRows((l) => l.filter((x) => x.id !== r.id))} />}</div>)}<Button small icon={Plus} onClick={() => setRows((l) => [...l, { id: uid(), acc: 'capital', dr: 0, cr: 0 }])}>Add line</Button></div>
          : <div className="grid grid-cols-2 gap-3">
            {type === 'contra' ? <><Field label="From"><Select value={cash} onChange={(v) => setCash(v)} options={money} /></Field><Field label="To"><Select value={to} onChange={(v) => setTo(v)} options={money} /></Field></> : <><Field label={type === 'receipt' ? 'Received from' : 'Paid for'}><Select value={other} onChange={(v) => setOther(v)} options={rest} /></Field><Field label={type === 'receipt' ? 'Received in' : 'Paid from'}><Select value={cash} onChange={(v) => setCash(v)} options={money} /></Field></>}
            <Field label="Amount"><Num value={amount} onChange={setAmount} /></Field>{type === 'receipt' && other === 'ota' && <Field label="Commission they kept"><Num value={cut} onChange={setCut} /></Field>}</div>}
        <div className="grid grid-cols-2 gap-3"><Field label="Date"><DateInput max={s.businessDate} value={date} onChange={(v) => v && setDate(v)} /></Field><Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
      </div>
    </Modal>
  )
}
function CreditForm({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const [no, setNo] = useState(''), [rate, setRate] = useState<number | null>(null), [amount, setAmount] = useState(0), [mode, setMode] = useState<PayMode>('upi'), [reason, setReason] = useState('')
  const t = no.trim().toLowerCase(), inv = s.invoices.find((i) => i.no.toLowerCase() === t)
  const hits = !inv && t.length > 1 ? [...s.invoices].reverse().filter((i) => `${i.no} ${i.name} ${i.company ?? ''}`.toLowerCase().includes(t)).slice(0, 6) : []
  const grp = inv?.groups.find((g) => g.rate === rate) ?? inv?.groups[0], used = grp ? sum(s.creditNotes.filter((c) => c.invoiceNo === inv!.no && c.rate === grp.rate), (c) => c.taxable) : 0
  const max = grp ? r2(grp.taxable - used) : 0, onCredit = inv?.kind === 'stay' && !!s.stays.find((x) => x.id === inv.refId)?.companyId
  return (
    <Modal title="Credit note" onClose={onClose} footer={<Button kind="primary" disabled={!inv || !(amount > 0)} onClick={() => { if (attempt(() => { s.creditNote({ invoiceNo: inv!.no, rate: grp!.rate, taxable: amount, mode, reason }); return true }, 'Credit note saved')) onClose() }}>{grp ? `Give back ${inr(Math.round(amount * (1 + grp.rate / 100)))}` : 'Save'}</Button>}>
      <div className="space-y-4">
        <Field label="Bill number or guest name"><Input value={no} onChange={(e) => { setNo(e.target.value); setRate(null); setAmount(0) }} /></Field>
        {hits.length > 0 && <ul className="rounded-xl border border-line">{hits.map((i) => <li key={i.no}><button className="flex w-full justify-between gap-3 border-b border-line/70 px-3 py-2 text-left hover:bg-sunk" onClick={() => setNo(i.no)}><span><span className="font-medium">{i.no}</span> <span className="text-mute">{i.company || i.name || 'Walk-in customer'}, {fmtDate(i.date)}</span></span><span className="num">{inr(i.total)}</span></button></li>)}</ul>}
        {inv && grp && <><p className="rounded-xl bg-sunk px-4 py-3">{inv.company || inv.name || 'Walk-in customer'}, {fmtDateY(inv.date)}, {inr(inv.total)}</p>
          {inv.groups.length > 1 && <Field label="For the part taxed at"><Select value={String(grp.rate)} onChange={(v) => setRate(Number(v))} options={inv.groups.map((g): [string, string] => [String(g.rate), `${g.rate}% (${inr(g.taxable)})`])} /></Field>}
          <Field label="Amount before GST" hint={`Up to ${inr(max)}`}><Num max={max} value={amount} onChange={setAmount} /></Field>
          <Field label="Reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <div><div className="mb-1 text-[14px] font-medium text-mute">Given back by</div><ModePick ota={false} company={onCredit} value={mode} onChange={setMode} /></div></>}
      </div>
    </Modal>
  )
}
function Openings({ list, onClose }: { list: Account[]; onClose: () => void }) {
  const s = useStore(), [o, set] = useState<Record<string, number>>(s.openings)
  const rows = list.filter((a) => ['asset', 'liability', 'equity'].includes(a.group) && a.id !== 'capital')
  return <Modal title="Opening balances" onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.setOpenings(o); return true }, 'Opening balances saved')) onClose() }}>Save</Button>}><p className="mb-4 text-mute">What each account held on the day you started using this software. The difference goes to the owner’s capital.</p>{rows.map((a) => <div key={a.id} className="flex items-center justify-between gap-3 border-b border-line/70 py-2"><span><span className="block">{a.name}</span><span className="block text-[13.5px] text-mute">{GROUPS[a.group]}</span></span><Num min={undefined} aria-label={a.name} className="!w-36" value={natural(a.group, o[a.id] ?? 0) || 0} onChange={(v) => set({ ...o, [a.id]: natural(a.group, v) })} /></div>)}</Modal>
}
function NewAccount({ onClose }: { onClose: () => void }) {
  const s = useStore(), [f, set] = useState({ name: '', group: 'expense' as AccGroup })
  return <Modal title="Add account" onClose={onClose} footer={<Button kind="primary" onClick={() => { if (attempt(() => { const n = f.name.trim(); if (!n) throw new Error('Enter a name'); if (accounts(s).some((a) => a.name.toLowerCase() === n.toLowerCase())) throw new Error('That account is already there'); s.saveList('ledgers', { id: uid(), name: n, group: f.group }); return true }, 'Saved')) onClose() }}>Save</Button>}><div className="grid gap-3"><Field label="Name"><Input placeholder="Bank loan" value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field><Field label="Group"><Select value={f.group} onChange={(v) => set({ ...f, group: v as AccGroup })} options={Object.entries(GROUPS)} /></Field></div></Modal>
}
function Tally({ from, to, onClose }: { from: string; to: string; onClose: () => void }) {
  const s = useStore(), [a, setA] = useState(from), [b, setB] = useState(to)
  return <Modal title="Send to Tally" onClose={onClose} footer={<Button kind="primary" icon={Download} onClick={() => { download(`tally-${a}-to-${b}.xml`, tallyXml(s, a, b), 'application/xml'); onClose() }}>Download file</Button>}><p className="mb-4">Saves a file with every account, bill, payment and voucher for these dates. In Tally, open Import and choose this file. Try it on a test company first.</p><div className="grid grid-cols-2 gap-3"><Field label="From"><DateInput max={b} value={a} onChange={(v) => v && setA(v)} /></Field><Field label="To"><DateInput min={a} value={b} onChange={(v) => v && setB(v)} /></Field></div><p className="mt-4"><Link className="text-brand underline" href="/reports?r=daybook" onClick={onClose}>See the same entries as a report</Link></p></Modal>
}
