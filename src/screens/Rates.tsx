'use client'
import clsx from 'clsx'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ExternalLink, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { useLang } from '../i18n'
import { rateFor, sellable, suggestRate } from '../lib/insights'
import { addDays, dateRange, fmtDate, fmtDay, inr, r2, sum, weekday } from '../lib/util'
import { chargeNet } from '../lib/billing'
import { useStore } from '../store'
import { attempt, Badge, Button, Card, Check, Field, Modal, Num, Page, Tabs, useNarrow } from '../ui/kit'

export default function Rates() {
  useLang()
  const s = useStore()
  const [tab, setTab] = useState<'grid' | 'channels'>('grid')
  const [from, setFrom] = useState(s.businessDate)
  const [cell, setCell] = useState<{ t: string; d: string } | null>(null)
  // One week fits without sideways scrolling. Phones get three days.
  const span = useNarrow() ? 3 : 7
  const days = dateRange(from, span)
  const weekend = (d: string) => [0, 6].includes(weekday(d))
  const free = (t: string, d: string) => sellable(s, t, d, addDays(d, 1))
  const hasTip = (t: string, d: string) => !s.rates[`${t}|${d}`] && free(t, d) > 0 && suggestRate(s, t, d).pct !== 0
  const tips = s.roomTypes.flatMap((t) => days.filter((d) => hasTip(t.id, d)).map((d) => [t.id, d] as const))
  // Prices are worked out before any is saved, so one change cannot move the next.
  const applyAll = () => { for (const [t, d, rate] of tips.map(([t, d]) => [t, d, suggestRate(s, t, d).rate] as const)) s.setRate(t, d, { rate }); return tips.length }
  const direct = s.stays.filter((x) => x.status === 'checkedout')
  const ota = s.channels.map((c) => { const list = direct.filter((x) => x.source === c.name); const v = sum(list, (x) => sum(x.charges.filter((q) => q.kind === 'room' && !q.voided), chargeNet)); return { c, n: list.length, v, fee: r2((v * c.commission) / 100) } })
  const site = direct.filter((x) => x.source === 'Website')
  return (
    <Page title="Rates and channels" actions={<><Tabs value={tab} onChange={setTab} items={[['grid', 'Daily rates'], ['channels', 'Booking channels']]} /><Button icon={ExternalLink} onClick={() => open('/book', '_blank')}>See your booking page</Button></>}>
      {tab === 'grid' ? <>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button icon={ChevronLeft} aria-label="Earlier" title="Earlier" disabled={from <= s.businessDate} onClick={() => setFrom(addDays(from, -span) < s.businessDate ? s.businessDate : addDays(from, -span))} />
          <Button icon={ChevronRight} aria-label="Later" title="Later" onClick={() => setFrom(addDays(from, span))} />
          <h2 className="ml-2 text-[17px] font-semibold">{`${fmtDate(days[0])} to ${fmtDate(days[span - 1])}`}</h2>
          {tips.length > 0 && <Button className="ml-auto" icon={TrendingUp} onClick={() => attempt(applyAll, 'Suggested prices applied to days you had not set')}>{`Use all ${tips.length} suggestions`}</Button>}
        </div>
        <Card pad={false}><table className="w-full table-fixed text-center">
          <thead><tr><th className="w-26 border-b border-line px-4 text-left text-[13px] font-medium text-mute md:w-40 md:px-5">Room type</th>{days.map((d) => <th key={d} className={clsx('border-b border-line py-3 font-semibold', weekend(d) && 'bg-sunk/50')}><div className="text-[13px] font-normal text-mute">{fmtDay(d)}</div>{fmtDate(d)}</th>)}</tr></thead>
          <tbody>{s.roomTypes.map((t) => <tr key={t.id} className="border-b border-line/70 last:border-b-0">
            <td className="px-4 py-5 text-left align-top md:px-5"><div className="font-semibold">{t.name}</div><div className="text-[13px] text-mute">usual {inr(t.rate)}</div></td>
            {days.map((d) => { const o = s.rates[`${t.id}|${d}`], h = suggestRate(s, t.id, d), n = free(t.id, d); return (
              <td key={d} className={clsx('p-1.5 align-top', weekend(d) && 'bg-sunk/50')}><button onClick={() => setCell({ t: t.id, d })} className={clsx('num flex min-h-22 w-full flex-col items-center gap-0.5 rounded-xl px-1 pt-3.5 pb-2 transition-shadow ring-inset hover:ring-1 hover:ring-brand/50', o?.closed ? 'bg-bad-soft text-bad' : o?.rate && 'bg-brand-soft')}>
                <span className={clsx('text-[16px] font-semibold', !n && !o && 'font-normal text-mute')}>{o?.closed ? 'Closed' : inr(rateFor(s, t.id, d))}</span>
                <span className="text-[13px] text-mute">{n ? `${n} left` : 'Full'}</span>
                {hasTip(t.id, d) && <span title={`Suggested ${inr(h.rate)}: ${h.why}.`} className={clsx('mt-1 inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap', h.pct > 0 ? 'text-ok' : 'text-warn')}>{h.pct > 0 ? <ArrowUp size={13} aria-hidden /> : <ArrowDown size={13} aria-hidden />}{inr(h.rate)}</span>}
              </button></td>) })}</tr>)}</tbody></table></Card>
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-mute">
          <li>Tap a day to change its price or stop sales.</li>
          <li className="inline-flex items-center gap-1.5"><ArrowUp size={14} className="text-ok" aria-hidden />Suggested price</li>
          <li className="inline-flex items-center gap-2"><span className="size-3.5 rounded bg-brand-soft ring-1 ring-brand/30" aria-hidden />Price you set</li>
        </ul>
        <p className="mt-2 max-w-3xl text-mute">Suggestions use how full each room type is, weekends and how close the date is. New bookings and your booking page use the price shown here.</p>
      </> : <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <Card title="Online travel agents" pad={false}><table className="tbl"><thead><tr><th>Channel</th><th className="r">Past stays</th><th className="r">Room revenue</th><th className="r">Commission</th><th className="r">Price added</th><th>Active</th></tr></thead><tbody>{ota.map(({ c, n, v, fee }) => <tr key={c.id}><td className="font-medium">{c.name}</td><td className="r">{n}</td><td className="r">{inr(Math.round(v))}</td><td className="r"><Num aria-label={`${c.name} commission`} className="!inline-block !h-8 !w-18 text-right" value={c.commission} onChange={(commission) => s.saveList('channels', { ...c, commission })} /> %<div className="text-bad">{fee > 0 && inr(Math.round(fee))}</div></td><td className="r"><Num aria-label={`${c.name} markup`} className="!inline-block !h-8 !w-18 text-right" value={c.markup} onChange={(markup) => s.saveList('channels', { ...c, markup })} /> %</td><td><Check label="" checked={c.active} onChange={(active) => s.saveList('channels', { ...c, active })} /></td></tr>)}</tbody></table></Card>
        <Card title="What OTAs cost you"><p className="num font-display text-3xl font-semibold">{inr(Math.round(sum(ota, (x) => x.fee)))}</p><p className="text-mute">commission on finished stays</p><div className="mt-4 border-t border-line pt-4"><p><b className="num">{site.length}</b> stays came from your own booking page, with no commission.</p><p className="mt-2">Share the page on Google Maps, WhatsApp and Instagram to move guests to direct booking.</p></div></Card>
      </div>}
      {cell && <Cell {...cell} onClose={() => setCell(null)} />}
    </Page>
  )
}
function Cell({ t, d, onClose }: { t: string; d: string; onClose: () => void }) {
  const s = useStore()
  const cur = s.rates[`${t}|${d}`], h = suggestRate(s, t, d)
  const [rate, setRate] = useState(rateFor(s, t, d)), [closed, setClosed] = useState(!!cur?.closed), [n, setN] = useState(1)
  const save = (reset = false) => { for (const x of dateRange(d, Math.max(1, Math.floor(n)))) s.setRate(t, x, reset ? null : { rate, closed }); onClose() }
  return <Modal calm title={`${s.roomTypes.find((x) => x.id === t)?.name}, ${fmtDay(d)} ${fmtDate(d)}`} onClose={onClose} footer={<>{cur && <Button onClick={() => save(true)}>Back to usual rate</Button>}<Button kind="primary" onClick={() => save()}>Save</Button></>}><div className="space-y-4"><Field label="Price per night, before GST"><Num keepText value={rate} onChange={setRate} /></Field><div className="flex items-center justify-between rounded-lg bg-brand-soft px-3 py-2"><span>Suggested {inr(h.rate)} <Badge>{h.why}</Badge></span><Button small onClick={() => setRate(h.rate)}>Use</Button></div><Field label="Apply to how many nights"><Num min={1} max={90} value={n} onChange={setN} /></Field><Check label="Stop selling this room type" checked={closed} onChange={setClosed} /></div></Modal>
}
