'use client'
import clsx from 'clsx'
import { ChefHat } from 'lucide-react'
import { useState } from 'react'
import { useQuery } from '../hooks/nav'
import { useNow } from '../hooks/time'
import { useLang } from '../i18n'
import type { OrderItem } from '../types'
import { whereOf } from '../lib/receipts'
import { useStore } from '../store'
import { attempt, Badge, Button, Empty, Page, SearchInput, Tabs } from '../ui/kit'
import { sectionsOf } from '../lib/stock'
import { MyRequests, waitingFor } from './AskItems'
import { Diet } from './Pos'

const next = { new: 'cooking', cooking: 'ready', ready: 'served' } as const
export default function Kitchen() {
  useLang()
  const s = useStore()
  const now = useNow(), [station, setStation] = useState('All'), [qs, setQs] = useQuery(), tab = (qs.get('tab') ?? 'orders') as 'orders' | 'dishes' | 'items'
  const team = sectionsOf(s, 'kitchen'), asked = waitingFor(s, team)
  const cards = s.orders.filter((o) => o.status === 'open' || (o.status !== 'cancelled' && o.date === s.businessDate)).flatMap((o) => {
    const by = new Map<number, OrderItem[]>()
    for (const i of o.items) if (i.kot !== null && ['new', 'cooking', 'ready'].includes(i.status) && (station === 'All' || i.station === station)) by.set(i.kot, [...(by.get(i.kot) ?? []), i])
    return [...by].map(([kot, items]) => ({ o, kot, items, at: items[0].at }))
  }).sort((a, b) => a.at - b.at)
  return (
    <Page title="Kitchen screen" sub={tab === 'orders' ? `${cards.length} tickets waiting. Oldest first.` : undefined}>
      <div className="mb-5 flex flex-wrap justify-between gap-3"><Tabs value={tab} onChange={(t) => setQs({ tab: t })} items={[['orders', `Orders ${cards.length}`], ['dishes', 'Dishes'], ['items', asked ? `Items we need ${asked}` : 'Items we need']]} />{tab !== 'items' && <Tabs value={station} onChange={setStation} items={[['All', 'All'], ['Kitchen', 'Kitchen'], ['Bar', 'Bar']]} />}</div>
      {tab === 'items' && <MyRequests sections={team} />}
      {tab === 'dishes' && <Dishes station={station} />}
      {tab === 'orders' && <>{!cards.length && <Empty icon={ChefHat} title="No orders waiting">New orders show up here as soon as they are sent.</Empty>}
      <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{cards.map((c) => {
        const min = Math.max(0, Math.floor((now - c.at) / 6e4))
        const stage = c.items.some((i) => i.status === 'new') ? 'new' : c.items.some((i) => i.status === 'cooking') ? 'cooking' : 'ready'
        return (
          <article key={c.o.id + c.kot} className="overflow-hidden rounded-xl border border-line bg-surface">
            <header className={clsx('flex items-center justify-between px-4 py-2.5', min >= 25 && stage !== 'ready' ? 'bg-bad-soft text-bad' : min >= 15 && stage !== 'ready' ? 'bg-warn-soft text-warn' : { new: 'bg-violet-soft text-violet', cooking: 'bg-blue-soft text-blue', ready: 'bg-green-soft text-green' }[stage])}><span className="font-display text-xl font-semibold">{whereOf(s, c.o)}</span><span className="num font-semibold">{min} min</span></header>
            <ul className="px-4 py-2">{c.items.map((i) => <li key={i.id}><button className="flex w-full items-start gap-3 border-b border-line/60 py-2.5 text-left text-[17px]" onClick={() => s.itemStatus(c.o.id, [i.id], next[i.status as 'new'])}><span className="num font-semibold">{i.qty}×</span><span className="flex-1"><span className="font-medium">{i.name}</span>{i.note && <span className="block font-medium text-bad">{i.note}</span>}</span><Badge tone={i.status === 'ready' ? 'ok' : i.status === 'cooking' ? 'info' : 'mute'}>{i.status === 'new' ? 'New' : i.status === 'cooking' ? 'Cooking' : 'Ready'}</Badge></button></li>)}</ul>
            <div className="flex items-center gap-3 px-4 pb-4"><span className="text-mute">KOT {c.kot}</span><Button kind="primary" className="ml-auto h-12 px-5" onClick={() => s.itemStatus(c.o.id, c.items.filter((i) => i.status === stage).map((i) => i.id), next[stage])}>{stage === 'new' ? 'Start cooking' : stage === 'cooking' ? 'Food ready' : 'Served'}</Button></div>
          </article>)
      })}</div></>}
    </Page>
  )
}

/** Lets the kitchen stop orders for a dish that ran out, before a waiter promises it. */
function Dishes({ station }: { station: string }) {
  const s = useStore(), [q, setQ] = useState(''), t = q.trim().toLowerCase()
  const list = s.menu.filter((m) => m.active && (station === 'All' || m.station === station) && (!t || m.name.toLowerCase().includes(t))).sort((a, b) => Number(!!b.soldOut) - Number(!!a.soldOut))
  return <>
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2"><SearchInput className="w-full sm:w-72" label="Find a dish" value={q} onChange={setQ} /><p className="text-mute">Mark a dish finished and nobody can order it today. It comes back after night audit.</p></div>
    {[...new Set(list.map((m) => m.cat))].map((c) => <section key={c} className="mb-6"><h2 className="mb-2 text-[16px] font-semibold text-mute">{c}</h2><ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">{list.filter((m) => m.cat === c).map((m) => <li key={m.id} className={clsx('flex items-center gap-2.5 rounded-2xl border border-line px-3.5 py-2.5', m.soldOut ? 'bg-sunk' : 'bg-surface')}><Diet veg={m.veg} /><span className={clsx('min-w-0 flex-1 truncate font-medium', m.soldOut && 'text-mute line-through')}>{m.name}</span><Button small kind={m.soldOut ? 'primary' : 'plain'} onClick={() => attempt(() => s.setSoldOut(m.id, !m.soldOut), m.soldOut ? `${m.name} is back on the menu` : `${m.name} is finished for today`)}>{m.soldOut ? 'Available again' : 'Mark finished'}</Button></li>)}</ul></section>)}
  </>
}
