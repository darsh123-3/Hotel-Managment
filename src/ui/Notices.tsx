import clsx from 'clsx'
import { Bell, BellOff, CalendarDays, CheckCheck, ClipboardList, IndianRupee, Package, PartyPopper, Settings2, SlidersHorizontal, Sparkles, UtensilsCrossed, X, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useGo } from '../hooks/nav'
import { useNow } from '../hooks/time'
import { t as tr } from '../i18n'
import { canSee, isUnread, KINDS, usualPrefs, type NoticePrefs } from '../lib/notices'
import { since } from '../lib/util'
import { useStore } from '../store'
import type { Notice, NoticeKind, Staff } from '../types'
import { Button, Check, Chips, Empty, Select, soft, Tabs, toast, type Hue } from './kit'
import { Popover } from './popover'

const LOOK: Record<NoticeKind, [LucideIcon, Hue]> = { booking: [CalendarDays, 'violet'], stay: [ClipboardList, 'blue'], rooms: [Sparkles, 'teal'], food: [UtensilsCrossed, 'pink'], stock: [Package, 'amber'], money: [IndianRupee, 'green'], events: [PartyPopper, 'violet'], setup: [Settings2, 'blue'] }

/** Kept for each person on this computer, so staff who share it do not clear each other's. */
const usePrefs = create<{ by: Record<string, NoticePrefs>; set: (id: string, p: Partial<NoticePrefs>) => void }>()(persist((set) => ({ by: {}, set: (id, p) => set((s) => ({ by: { ...s.by, [id]: { ...usualPrefs, ...s.by[id], ...p } } })) }), { name: 'hms-notices' }))
export function useNoticePrefs(id: string) {
  const mine = usePrefs((s) => s.by[id]), set = usePrefs((s) => s.set)
  return [useMemo(() => ({ ...usualPrefs, ...mine }), [mine]), (p: Partial<NoticePrefs>) => set(id, p)] as const
}

let audio: AudioContext | undefined
/** Two short soft notes. Browsers stay silent until someone has tapped the page once. */
function chime() {
  try {
    audio ??= new AudioContext(); const at = audio.currentTime
    for (const [f, t] of [[660, 0], [880, 0.14]]) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, at + t); g.gain.exponentialRampToValueAtTime(0.12, at + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + t + 0.22); o.connect(g).connect(audio.destination); o.start(at + t); o.stop(at + t + 0.25) }
  } catch { /* no sound on this device */ }
}
/** Shows a message outside the browser when this page is hidden. Phones only allow it through the service worker. */
async function outside(n: Notice) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return
  const body = { body: tr(n.text), icon: '/icon.svg', tag: n.id }
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await r.showNotification(tr(n.title), body); else new Notification(tr(n.title), body) } catch { /* blocked by the device */ }
}

export function NoticeBell({ user, screens }: { user: Staff; screens: string[] }) {
  const all = useStore((s) => s.notices), go = useGo(), [prefs, setPrefs] = useNoticePrefs(user.id)
  const [open, setOpen] = useState(false), at = useRef<HTMLSpanElement>(null), key = screens.join()
  const mine = useMemo(() => all.filter((n) => canSee(n, user.role, key.split(',')) && !prefs.off.includes(n.kind)), [all, user.role, key, prefs.off])
  const unread = mine.filter((n) => isUnread(n, prefs, user.id)), count = unread.length
  // Tells about what others did since this page was opened. What was already waiting only shows in the count.
  const known = useRef<{ user: string; ids: Set<string> } | null>(null)
  useEffect(() => {
    const was = known.current; known.current = { user: user.id, ids: new Set(all.map((n) => n.id)) }
    if (!was || was.user !== user.id) return
    const fresh = mine.filter((n) => !was.ids.has(n.id) && n.byId !== user.id && Date.now() - n.ts < 12e4)
    if (!fresh.length) return
    if (prefs.popup) { if (fresh.length > 2) toast(`${fresh.length} new notifications`); else for (const n of fresh) toast(n.title) }
    if (prefs.sound) chime()
    if (prefs.system) void outside(fresh[0])
  }, [all]) // eslint-disable-line react-hooks/exhaustive-deps
  const label = count ? `Notifications, ${count} unread` : 'Notifications'
  return <>
    <span ref={at} className="relative inline-flex"><Button icon={Bell} aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} />{count > 0 && <span aria-hidden className="num pointer-events-none absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-bad px-1 text-[12px] font-semibold text-white">{count > 99 ? '99+' : count}</span>}</span>
    {open && <Popover anchor={at} label="Notifications" width={384} className="flex max-h-[80dvh] flex-col p-0" onClose={() => setOpen(false)}><Panel list={mine} user={user} onOpen={(n) => { setPrefs({ read: [n.id, ...prefs.read].slice(0, 500) }); setOpen(false); go(n.to) }} onClose={() => setOpen(false)} /></Popover>}
  </>
}

function Panel({ list, user, onOpen, onClose }: { list: Notice[]; user: Staff; onOpen: (n: Notice) => void; onClose: () => void }) {
  const [prefs, setPrefs] = useNoticePrefs(user.id), [view, setView] = useState<'new' | 'all' | 'set'>('new'), [kind, setKind] = useState('all')
  useNow()
  const news = list.filter((n) => isUnread(n, prefs, user.id)), kinds = KINDS.filter(([k]) => list.some((n) => n.kind === k))
  const show = (view === 'new' ? news : list).filter((n) => kind === 'all' || n.kind === kind).slice(0, 200)
  return <>
    <header className="flex items-center gap-1 border-b border-line py-2.5 pr-2.5 pl-4"><h2 className="flex-1 text-[17px] font-semibold">Notifications</h2>
      <Button small kind="ghost" icon={CheckCheck} disabled={!news.length} aria-label="Mark all as read" title="Mark all as read" onClick={() => setPrefs({ seen: Date.now(), read: [] })} />
      <Button small kind={view === 'set' ? 'primary' : 'ghost'} icon={SlidersHorizontal} aria-label="Notification settings" title="Notification settings" onClick={() => setView(view === 'set' ? 'new' : 'set')} />
      <Button small kind="ghost" icon={X} aria-label="Close" onClick={onClose} /></header>
    {view === 'set' ? <div className="overflow-y-auto p-4"><NoticeOptions userId={user.id} /></div> : <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"><Tabs value={view} onChange={setView} items={[['new', news.length ? `Unread ${news.length}` : 'Unread'], ['all', 'All']]} />{kinds.length > 1 && <Select aria-label="Show" className="!h-9 !w-40" value={kind} onChange={setKind} options={[['all', 'Everything'], ...kinds]} />}</div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {show.length ? <ul>{show.map((n) => { const [I, hue] = LOOK[n.kind], dot = isUnread(n, prefs, user.id); return <li key={n.id}><button onClick={() => onOpen(n)} className={clsx('flex w-full items-start gap-3 border-t border-line/70 px-4 py-3 text-left hover:bg-sunk/70', dot && 'bg-brand-soft/40')}>
          <span className={clsx('flex size-9 shrink-0 items-center justify-center rounded-lg', soft[hue])}><I size={18} aria-hidden /></span>
          <span className="min-w-0 flex-1"><span className={clsx('block leading-snug', dot ? 'font-semibold' : 'font-medium')}>{n.title}</span>{n.text && <span className="block text-[14.5px] break-words text-mute">{n.text}</span>}<span className="mt-0.5 block text-[13.5px] text-mute">{n.by}, <span>{since(n.ts)}</span></span></span>
          {dot && <span role="img" aria-label="Unread" className="mt-1.5 size-2.5 shrink-0 rounded-full bg-brand" />}</button></li> })}</ul>
          : <Empty icon={view === 'new' ? BellOff : Bell} title={view === 'new' ? 'You have read everything' : 'No notifications yet'}>{view === 'new' ? 'New activity by others shows up here.' : 'Bookings, orders, cleaning, stock and payments show up here as they happen.'}</Empty>}</div></>}
  </>
}

/** What to hear about and how. Also shown in Settings, under Language and display. */
export function NoticeOptions({ userId }: { userId: string }) {
  const [p, set] = useNoticePrefs(userId), on = KINDS.filter(([k]) => !p.off.includes(k)).map((k) => k[1])
  const system = async (want: boolean) => {
    if (!want) return set({ system: false })
    if (!('Notification' in window)) return toast('This browser cannot show messages outside the page', true)
    if ((await Notification.requestPermission()) === 'granted') set({ system: true }); else toast('Your browser is blocking messages from this page. Allow them in the browser settings first.', true)
  }
  return <div className="space-y-4">
    <div><div className="mb-2 font-medium">Tell me about</div><Chips label="Tell me about" options={KINDS.map((k) => k[1])} value={on} onChange={(v) => set({ off: KINDS.filter((k) => !v.includes(k[1])).map((k) => k[0]) })} /></div>
    <div><Check label="Show a message when something new happens" checked={p.popup} onChange={(popup) => set({ popup })} /><Check label="Play a sound" checked={p.sound} onChange={(sound) => { set({ sound }); if (sound) chime() }} /><Check label="Also show it when this page is in the background" checked={p.system} onChange={(v) => void system(v)} /></div>
    <p className="text-[14px] text-mute">You only get what belongs to the screens you can open. What you do yourself is listed but never counted as unread.</p>
  </div>
}
