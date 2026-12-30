'use client'
import clsx from 'clsx'
import { ArrowLeft, ChevronRight, Download, Printer, Search, SearchX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useQuery } from '../hooks/nav'
import { t as tr, useLang } from '../i18n'
import { addDays, download, fmtDateY, rs, toCsv } from '../lib/util'
import { useStore } from '../store'
import { Badge, Button, Card, Empty, Field, Input, Page, Select, soft, Tabs } from '../ui/kit'
import { DateInput } from '../ui/picker'
import { type Cell, totals } from '../reports/base'
import { allReports, POPULAR, REPORTS } from '../reports'

export default function Reports() {
  useLang()
  const [qs, setQs] = useQuery()
  const key = qs.get('r')
  const hit = allReports.find((x) => x.r[0] === key)
  return hit ? <Report key={key} hit={hit} back={() => setQs({})} /> : <Hub open={(k) => setQs({ r: k }, true)} />
}

function Hub({ open }: { open: (k: string) => void }) {
  const [q, setQ] = useState(''), [grp, setGrp] = useState('top')
  const t = q.trim().toLowerCase()
  const list = t ? allReports.filter((x) => `${x.r[1]} ${tr(x.r[1])} ${x.group.name}`.toLowerCase().includes(t)) : grp === 'top' ? POPULAR.map((k) => allReports.find((x) => x.r[0] === k)!) : allReports.filter((x) => x.group.id === grp)
  return (
    <Page title="Reports" sub={`${allReports.length} reports. Every one can be printed or opened in Excel.`} actions={<label className="relative block w-full sm:w-72"><Search size={17} className="absolute top-3 left-3 text-mute" aria-hidden /><Input className="!pl-9" placeholder="Find a report" aria-label="Find a report" value={q} onChange={(e) => setQ(e.target.value)} /></label>}>
      {!t && <div className="mb-5"><Tabs value={grp} onChange={setGrp} items={[['top', 'Most used'], ...REPORTS.map((x): [string, string] => [x.id, x.name])]} /></div>}
      {list.length ? <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map(({ r, group: x }) => <li key={r[0]}><button onClick={() => open(r[0])} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left transition-colors hover:border-brand"><span className={clsx('flex size-10 shrink-0 items-center justify-center rounded-xl', soft[x.hue])}><x.icon size={19} aria-hidden /></span><span className="min-w-0 flex-1 font-medium">{r[1]}</span><ChevronRight size={18} className="shrink-0 text-mute" aria-hidden /></button></li>)}</ul> : <Card><Empty icon={SearchX} title="No report matches">Try another word, such as GST, stock or guest.</Empty></Card>}
    </Page>
  )
}

function Report({ hit, back }: { hit: (typeof allReports)[number]; back: () => void }) {
  const s = useStore()
  const [key, label, make, opt] = hit.r
  const [a, setA] = useState(addDays(s.businessDate, -29)), [b, setB] = useState(s.businessDate)
  const [find, setFind] = useState(''), [only, setOnly] = useState<Record<string, string>>({})
  const rep = useMemo(() => make(s, a, b), [make, s, a, b])
  const t = find.trim().toLowerCase(), picks = (opt?.pick ?? []).map((c) => ({ c, i: rep.cols.indexOf(c), vals: [...new Set(rep.rows.map((r) => String(r[rep.cols.indexOf(c)])))].filter((v) => v && v !== '—').sort() })).filter((x) => x.i >= 0 && x.vals.length > 1)
  const narrowed = !!t || Object.values(only).some(Boolean)
  const rows = narrowed ? rep.rows.filter((r) => (!t || r.some((v) => `${v} ${typeof v === 'string' ? tr(v) : ''}`.toLowerCase().includes(t))) && picks.every((x) => !only[x.c] || String(r[x.i]) === only[x.c])) : rep.rows
  // Totals follow the rows on screen. A column the full report leaves without a total stays that way.
  const total = rep.total && narrowed ? (rows.length ? totals(rows).map((v, i) => (rep.total![i] === '' ? '' : v)) : undefined) : rep.total
  const running = key.endsWith('book') && key !== 'daybook' // a running balance cannot be added up again
  const month = s.businessDate.slice(0, 8) + '01', prevEnd = addDays(month, -1)
  const quick: [string, string, string][] = [['Today', s.businessDate, s.businessDate], ['Last 7 days', addDays(s.businessDate, -6), s.businessDate], ['This month', month, s.businessDate], ['Last month', prevEnd.slice(0, 8) + '01', prevEnd], ['Next 30 days', s.businessDate, addDays(s.businessDate, 30)]]
  const num = rep.cols.map((_, i) => rep.rows.length > 0 && rep.rows.every((r) => typeof r[i] === 'number'))
  const show = (v: Cell) => (typeof v === 'number' ? (v % 1 ? rs(v) : v.toLocaleString('en-IN')) : v)
  const foot = narrowed && running ? undefined : total
  return (
    <Page title={<span className="flex items-center gap-3"><button aria-label="All reports" className="no-print rounded-lg p-1 text-mute hover:bg-sunk" onClick={back}><ArrowLeft size={20} /></button>{label}</span>} sub={rep.note}
      actions={<><Button icon={Printer} onClick={() => print()}>Print</Button><Button icon={Download} disabled={!rows.length} onClick={() => download(`${key}${opt?.now ? `-${s.businessDate}` : `-${a}-to-${b}`}.csv`, toCsv(rep.cols, foot ? [...rows, foot] : rows))}>Download for Excel</Button></>}>
      <p className="mb-3 hidden text-mute print:block">{`${opt?.now ? fmtDateY(s.businessDate) : `${fmtDateY(a)} to ${fmtDateY(b)}`}, ${s.settings.property.name}`}</p>
      <div className="no-print mb-4 space-y-3">
        {!opt?.now && <div className="flex flex-wrap items-end gap-3"><Field label="From"><DateInput max={b} value={a} onChange={(v) => v && setA(v)} /></Field><Field label="To"><DateInput min={a} value={b} onChange={(v) => v && setB(v)} /></Field><div className="flex flex-wrap gap-2">{quick.map(([l, x, y]) => <Button key={l} kind={a === x && b === y ? 'primary' : 'plain'} onClick={() => { setA(x); setB(y) }}>{l}</Button>)}</div></div>}
        {(rep.rows.length > 8 || narrowed || picks.length > 0) && <div className="flex flex-wrap items-end gap-3"><Field label="Find in this report" className="w-full sm:w-64"><Input value={find} onChange={(e) => setFind(e.target.value)} /></Field>{picks.map((x) => <Field key={x.c} label={x.c}><Select className="!w-auto max-w-56" value={only[x.c] ?? ''} onChange={(e) => setOnly({ ...only, [x.c]: e })} options={[['', 'All'], ...x.vals.map((v): [string, string] => [v, v])]} /></Field>)}{narrowed && <Button kind="ghost" onClick={() => { setFind(''); setOnly({}) }}>Show all</Button>}<span className="ml-auto self-center text-mute">{`${rows.length} rows`}</span></div>}
      </div>
      <div className="space-y-4">
        {rep.chart && rep.rows.length > 0 && !narrowed && <Card>{rep.chart}</Card>}
        <Card pad={false}>{rows.length ? <table className="tbl"><thead><tr>{rep.cols.map((c, i) => <th key={c} className={num[i] ? 'r' : ''}>{c}</th>)}</tr></thead><tbody>{rows.slice(0, 1000).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={num[j] ? 'r' : ''}>{v === 'Missing' || v === 'Needed' ? <Badge tone="warn">{v}</Badge> : show(v)}</td>)}</tr>)}{foot && <tr className="font-semibold">{foot.map((v, j) => <td key={j} className={num[j] ? 'r' : ''}>{show(v)}</td>)}</tr>}</tbody></table> : <Empty title={narrowed ? 'Nothing matches' : 'Nothing in this period'}>{narrowed ? 'Clear the search to see everything.' : opt?.now ? undefined : 'Try a longer date range.'}</Empty>}</Card>
        {rows.length > 1000 && <p className="text-mute">{`Showing the first 1,000 rows. Download for Excel to see all ${rows.length}.`}</p>}
      </div>
    </Page>
  )
}
