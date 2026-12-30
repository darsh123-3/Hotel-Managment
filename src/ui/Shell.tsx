'use client'
import clsx from 'clsx'
import { BedDouble, BellRing, BookOpenText, CalendarRange, ChartNoAxesColumn, ChefHat, CircleQuestionMark, ClipboardList, Contact, Gauge, KeyRound, LogOut, Menu, MoonStar, Package, PartyPopper, Plus, Search, Settings, Sparkles, Tags, UtensilsCrossed, Wallet, type LucideIcon } from 'lucide-react'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Redirect, useGo } from '../hooks/nav'
import { useNow } from '../hooks/time'
import { create } from 'zustand'
import type { Role, Settings as S } from '../types'
import { t as tr, useLang } from '../i18n'
import { fmtDate, fmtDay, fmtLong, fmtTime, today } from '../lib/util'
import { NoticeBell } from './Notices'
import { useSession, useStore } from '../store'
import { BookingDialog, type BookingDraft } from '../screens/BookingDialog'
import { HelpDialog } from './Help'
import { Button, Modal, SearchInput } from './kit'
import { Avatar } from './Avatar'
import { useApplyTheme } from './theme'

const all: Role[] = ['owner', 'manager', 'frontdesk', 'housekeeping', 'restaurant', 'kitchen', 'accounts']
const desk: Role[] = ['owner', 'manager', 'frontdesk']
export const NAV: { to: string; hue: string; label: string; icon: LucideIcon; group: string; roles: Role[] }[] = [
  { to: '/', hue: 'text-teal', label: 'Today', icon: Gauge, group: 'Front desk', roles: [...desk, 'accounts'] },
  { to: '/rooms', hue: 'text-blue', label: 'Rooms', icon: KeyRound, group: 'Front desk', roles: desk },
  { to: '/calendar', hue: 'text-violet', label: 'Calendar', icon: CalendarRange, group: 'Front desk', roles: desk },
  { to: '/bookings', hue: 'text-green', label: 'Bookings', icon: ClipboardList, group: 'Front desk', roles: [...desk, 'accounts'] },
  { to: '/guests', hue: 'text-pink', label: 'Guests', icon: Contact, group: 'Front desk', roles: [...desk, 'accounts'] },
  { to: '/housekeeping', hue: 'text-amber', label: 'Housekeeping', icon: Sparkles, group: 'Operations', roles: [...desk, 'housekeeping'] },
  { to: '/pos', hue: 'text-pink', label: 'Restaurant', icon: UtensilsCrossed, group: 'Operations', roles: [...desk, 'restaurant'] },
  { to: '/kitchen', hue: 'text-amber', label: 'Kitchen screen', icon: ChefHat, group: 'Operations', roles: ['owner', 'manager', 'restaurant', 'kitchen'] },
  { to: '/events', hue: 'text-violet', label: 'Events', icon: PartyPopper, group: 'Operations', roles: desk },
  { to: '/stock', hue: 'text-blue', label: 'Stock', icon: Package, group: 'Operations', roles: ['owner', 'manager', 'restaurant', 'kitchen', 'accounts'] },
  { to: '/rates', hue: 'text-green', label: 'Rates and channels', icon: Tags, group: 'Business', roles: ['owner', 'manager'] },
  { to: '/enquiries', hue: 'text-teal', label: 'Enquiries', icon: BellRing, group: 'Business', roles: desk },
  { to: '/accounts', hue: 'text-green', label: 'Cash and accounts', icon: Wallet, group: 'Business', roles: [...desk, 'accounts'] },
  { to: '/books', hue: 'text-amber', label: 'Account books', icon: BookOpenText, group: 'Business', roles: ['owner', 'manager', 'accounts'] },
  { to: '/night-audit', hue: 'text-violet', label: 'Night audit', icon: MoonStar, group: 'Business', roles: ['owner', 'manager', 'frontdesk', 'accounts'] },
  { to: '/reports', hue: 'text-blue', label: 'Reports', icon: ChartNoAxesColumn, group: 'Business', roles: ['owner', 'manager', 'accounts'] },
  { to: '/settings', hue: 'text-teal', label: 'Settings', icon: Settings, group: 'Business', roles: all },
]
/** Screens a job may open: the usual ones, unless Settings lists others. Everyone has Settings, for their own language and theme. */
export const screensFor = (r: Role, access: S['access']) => NAV.filter((n) => r === 'owner' || n.to === '/settings' || (access[r] ? access[r].includes(n.to) : n.roles.includes(r)))
/** Who may change the hotel's own setup, not just their preferences. */
export const canSetUp = (r: Role, access: S['access']) => r === 'owner' || (access[r] ? access[r].includes('/settings') : r === 'manager')
export const homeFor = (r: Role) => (r === 'housekeeping' ? '/housekeeping' : r === 'restaurant' ? '/pos' : r === 'kitchen' ? '/kitchen' : '/')
export const roleName: Record<Role, string> = { owner: 'Owner', manager: 'Manager', frontdesk: 'Front desk', housekeeping: 'Housekeeping', restaurant: 'Restaurant', kitchen: 'Kitchen', accounts: 'Accounts' }

/** The screens each job uses most, in order. The first four a person may open go in the phone's bottom bar. */
const QUICK = ['/', '/rooms', '/calendar', '/pos', '/housekeeping', '/kitchen', '/stock', '/accounts', '/bookings']

export const useUi = create<{ booking: BookingDraft | null; search: boolean; help: boolean; newBooking: (d?: BookingDraft) => void }>((set) => ({ booking: null, search: false, help: false, newBooking: (d = {}) => set({ booking: d }) }))

export function Shell({ children }: { children: ReactNode }) {
  const userId = useSession((s) => s.userId)
  const user = useStore((s) => s.staff.find((x) => x.id === userId && x.active))
  const hotel = useStore((s) => s.settings.property.name)
  const bd = useStore((s) => s.businessDate)
  const access = useStore((s) => s.settings.access)
  const path = usePathname()
  const [open, setOpen] = useState(false)
  useApplyTheme()
  useLang()
  const ui = useUi()
  const setSearch = (search: boolean) => useUi.setState({ search })
  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); useUi.setState({ search: true }) } }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [])
  if (!user) return <Redirect to="/login" />
  const items = screensFor(user.role, access)
  const base = '/' + (path.split('/')[1] ?? '')
  const entry = NAV.find((n) => n.to === (base === '/stay-desk' ? '/bookings' : base))
  if (entry && !items.includes(entry)) return <Redirect to={items.find((n) => n.to === homeFor(user.role))?.to ?? items[0].to} />
  const canBook = desk.includes(user.role)
  const late = bd < today()

  const isOn = (to: string) => to === (base === '/stay-desk' ? '/bookings' : base)
  const quick = QUICK.map((q) => items.find((i) => i.to === q)).filter((i) => !!i).slice(0, 4)

  const side = (
    <>
      <div className="flex h-16 shrink-0 items-center gap-3 px-5"><Image src="/icon.svg" alt="" width={36} height={36} className="rounded-xl" /><div className="truncate font-display text-[17px] font-semibold">{hotel}</div></div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-4">
        {['Front desk', 'Operations', 'Business'].map((g) => { const list = items.filter((i) => i.group === g); return list.length > 0 && (
          <div key={g} className="mt-3"><div className="px-3 pb-1 text-[13.5px] text-mute">{g}</div>
            {list.map((i) => <Link key={i.to} href={i.to} aria-current={isOn(i.to) ? 'page' : undefined} className={clsx('flex h-10 items-center gap-3 rounded-xl px-3 font-medium transition-colors', isOn(i.to) ? 'bg-brand text-on-brand' : 'hover:bg-sunk')}><i.icon size={19} aria-hidden className={clsx('shrink-0', !isOn(i.to) && i.hue)} /><span className="truncate">{i.label}</span></Link>)}
          </div>) })}
      </nav>
      <div className="flex shrink-0 items-center gap-1 border-t border-line p-3">
        <Link href="/settings?tab=me" title="My language and theme" className="-my-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-1 hover:bg-sunk"><Avatar name={user.name} size={36} /><span className="min-w-0"><span className="block truncate font-medium">{user.name}</span><span className="block text-[13.5px] leading-tight text-mute">{roleName[user.role]}</span></span></Link>
        
        <Button kind="ghost" onClick={() => useSession.setState({ userId: null })} icon={LogOut} aria-label="Sign out" title="Sign out" />
      </div>
    </>
  )
  return (
    <div className="flex h-dvh print:h-auto print:block">
      <aside className="no-print hidden w-62 shrink-0 flex-col border-r border-line bg-surface lg:flex">{side}</aside>
      {open && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setOpen(false)}><aside className="flex h-full w-72 flex-col bg-surface" onClick={(e) => e.stopPropagation()}>{side}</aside></div>}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-16 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 md:px-6">
          <DateTime bd={bd} />
          {late && <Link href="/night-audit" className="truncate rounded-lg bg-warn-soft px-2.5 py-1 text-[13.5px] font-medium text-warn">Night audit pending</Link>}
          <div className="flex-1" />
          <button onClick={() => setSearch(true)} className="flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-mute hover:bg-sunk xl:w-64" aria-label="Search"><Search size={18} /><span className="hidden min-w-0 flex-1 truncate text-left xl:block">Find guest, room, bill</span><kbd className="hidden text-xs xl:block">Ctrl K</kbd></button>
          <NoticeBell user={user} screens={items.map((i) => i.to)} />
          <Button icon={CircleQuestionMark} aria-label="Help" title="Help" className="max-md:hidden" onClick={() => useUi.setState({ help: true })} />
          {canBook && <Button kind="primary" icon={Plus} aria-label="New booking" onClick={() => ui.newBooking()}><span className="hidden sm:inline">New booking</span></Button>}
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto print:overflow-visible">{children}</main>
        <nav aria-label="Quick menu" className="no-print flex shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
          {quick.map((i) => <Link key={i.to} href={i.to} aria-current={isOn(i.to) ? 'page' : undefined} className={clsx('flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[13px] font-medium', isOn(i.to) ? 'text-brand' : 'text-mute')}><span className={clsx('flex h-7 w-14 items-center justify-center rounded-full', isOn(i.to) && 'bg-brand-soft')}><i.icon size={20} aria-hidden /></span><span className="max-w-full truncate px-1">{i.label}</span></Link>)}
          <button onClick={() => setOpen(true)} aria-expanded={open} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[13px] font-medium text-mute"><span className="flex h-7 items-center"><Menu size={20} aria-hidden /></span>More</button>
        </nav>
      </div>
      {ui.help && <HelpDialog allowed={items.map((i) => i.to)} onClose={() => useUi.setState({ help: false })} />}
      {ui.search && <SearchBox close={() => setSearch(false)} role={user.role} />}
      {ui.booking && <BookingDialog draft={ui.booking} onClose={() => useUi.setState({ booking: null })} />}
    </div>
  )
}

/** The hotel's working date and the real time. They differ only while the night audit is pending. */
function DateTime({ bd }: { bd: string }) {
  const now = useNow()
  return <div className="flex min-w-0 items-baseline gap-2 truncate"><span className="font-medium max-md:hidden">{fmtLong(bd)}</span><span className="font-medium md:hidden">{`${fmtDay(bd)}, ${fmtDate(bd)}`}</span><time dateTime={new Date(now).toISOString()} className="num rounded-lg bg-sunk px-2 py-0.5 font-medium whitespace-nowrap text-ink">{fmtTime(now)}</time></div>
}

function SearchBox({ close, role }: { close: () => void; role: Role }) {
  const s = useStore()
  const go = useGo()
  const [q, set] = useState('')
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase()
    const pages = screensFor(role, s.settings.access).filter((n) => `${n.label} ${tr(n.label)}`.toLowerCase().includes(t)).map((n) => ({ k: n.to, icon: n.icon, a: n.label, b: 'Open page', to: n.to }))
    if (t.length < 2) return pages.slice(0, 8)
    const seesStays = screensFor(role, s.settings.access).some((n) => n.to === '/bookings')
    const digits = t.replace(/\D/g, '')
    const stays = !seesStays ? [] : [...s.stays].sort((a, b) => Number(b.status === 'checkedin') - Number(a.status === 'checkedin') || b.checkIn.localeCompare(a.checkIn)).filter((x) => {
      const g = s.guests.find((y) => y.id === x.guestId), r = s.rooms.find((y) => y.id === x.roomId)
      return g?.name.toLowerCase().includes(t) || (digits.length > 4 && g?.phone.replace(/\D/g, '').includes(digits)) || x.no.toLowerCase().includes(t) || (r?.number === t && x.status === 'checkedin') || x.invoiceNo?.toLowerCase().includes(t)
    }).slice(0, 8).map((x) => ({ k: x.id, icon: BedDouble, a: s.guests.find((g) => g.id === x.guestId)?.name ?? '', b: `${x.no}, ${x.status === 'checkedin' ? `staying in ${s.rooms.find((r) => r.id === x.roomId)?.number}` : `${fmtDate(x.checkIn)} to ${fmtDate(x.checkOut)}`}`, to: `/stay-desk/${x.id}` }))
    return [...stays, ...pages].slice(0, 12)
  }, [q, s, role])
  const open = (to: string) => { close(); go(to) }
  return (
    <Modal title="Find" onClose={close}>
      <form onSubmit={(e) => { e.preventDefault(); if (hits[0]) open(hits[0].to) }}><SearchInput autoFocus label="Guest name, phone, room number, booking or bill number" value={q} onChange={set} /></form>
      <ul className="mt-3">{hits.map((h) => <li key={h.k}><button onClick={() => open(h.to)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-sunk"><h.icon size={17} className="text-mute" /><span className="font-medium">{h.a}</span><span className="ml-auto truncate text-mute">{h.b}</span></button></li>)}</ul>
      {!hits.length && <p className="py-6 text-center text-mute">Nothing matches “{q}”.</p>}
    </Modal>
  )
}
