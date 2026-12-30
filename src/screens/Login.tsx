'use client'
import clsx from 'clsx'
import { Check, Delete, LogIn } from 'lucide-react'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { useGo } from '../hooks/nav'
import { useNow } from '../hooks/time'
import { useLang } from '../i18n'
import { fmtLong, fmtTime, today } from '../lib/util'
import { useSession, useStore } from '../store'
import { Avatar } from '../ui/Avatar'
import { HotelScene } from '../ui/HotelScene'
import { Button, useNarrow } from '../ui/kit'
import { LangSwitch } from '../ui/Lang'
import { homeFor, roleName } from '../ui/Shell'
import { useApplyTheme } from '../ui/theme'

const TRIES = 5, WAIT = 30
export default function Login() {
  useLang()
  const staff = useStore((s) => s.staff), hotel = useStore((s) => s.settings.property.name)
  const go = useGo(), now = useNow(), dark = useApplyTheme() === 'dark'
  const narrow = useNarrow(), active = staff.filter((s) => s.active)
  const [id, setId] = useState(active[0]?.id), [pin, setPin] = useState(''), [err, setErr] = useState('')
  const wrong = useRef(0), [wait, setWait] = useState(0), box = useRef<HTMLInputElement>(null)
  const user = active.find((s) => s.id === id), hour = new Date(now).getHours()
  useEffect(() => { if (!wait) return; const t = setTimeout(() => { setWait(wait - 1); if (wait === 1) { setErr(''); box.current?.focus() } }, 1000); return () => clearTimeout(t) }, [wait])
  const type = (v: string) => { setPin(v.replace(/\D/g, '').slice(0, 6)); setErr('') }
  const enter = () => {
    if (wait || pin.length < 4) return
    if (user && user.pin === pin) { useSession.setState({ userId: user.id }); return go(homeFor(user.role)) }
    setPin('')
    if (++wrong.current >= TRIES) { wrong.current = 0; setWait(WAIT) } else setErr('That PIN is not right. Try again.')
    box.current?.focus()
  }
  const night = dark || hour >= 18 || hour < 6
  return (
    <div className="grid min-h-dvh bg-surface lg:grid-cols-[1.05fr_1fr]">
      <div className="relative overflow-hidden max-lg:h-44 lg:order-2 lg:m-4 lg:ml-0 lg:rounded-[28px]">
        <HotelScene night={night} className="absolute inset-0 size-full" />
        <div className={clsx('relative p-6 max-lg:hidden xl:p-10', night ? 'text-white' : 'text-[#0b2b43]')}>
          <p className="num font-display text-[52px] leading-none font-semibold">{fmtTime(now)}</p>
          <p className="mt-2 text-lg">{fmtLong(today())}</p>
        </div>
      </div>
      <div className="flex flex-col px-5 py-6 sm:px-10 lg:px-14">
        <header className="flex flex-wrap items-center justify-between gap-3"><span className="flex items-center gap-2.5"><Image src="/icon.svg" alt="" width={36} height={36} className="rounded-xl" /><span translate="no" className="font-display text-lg font-semibold">Atithi</span></span><LangSwitch full /></header>
        <form className="m-auto w-full max-w-lg py-8" onSubmit={(e) => { e.preventDefault(); enter() }}>
          <p className="text-mute">{hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}</p>
          <h1 translate="no" className="mb-7 text-[32px] leading-tight font-semibold">{hotel}</h1>
          <h2 id="who" className="mb-2.5 font-sans text-[15px] font-semibold">Who is signing in?</h2>
          <div role="radiogroup" aria-labelledby="who" className="grid grid-cols-2 gap-2">
            {active.map((s) => { const on = s.id === id; return (
              <button type="button" key={s.id} role="radio" aria-checked={on} onClick={() => { setId(s.id); type(''); if (!narrow) box.current?.focus() }} className={clsx('flex items-center gap-2.5 rounded-2xl border p-2 sm:gap-3 sm:p-2.5 text-left transition-colors', on ? 'border-brand bg-brand-soft/60 ring-1 ring-brand' : 'border-line hover:bg-sunk/70')}>
                <Avatar name={s.name} size={narrow ? 34 : 40} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name}</span><span className="block text-[14px] leading-tight text-mute">{roleName[s.role]}</span></span>{on && <Check size={18} className="shrink-0 max-sm:hidden text-brand" aria-hidden />}
              </button>) })}
          </div>
          <label htmlFor="pin" className="mt-7 mb-2.5 block text-[15px] font-semibold">{user ? `PIN for ${user.name.split(' ')[0]}` : 'PIN'}</label>
          <div className="flex gap-3">
            <div className="relative flex-1">
              <input ref={box} id="pin" autoFocus={!narrow} className="field !h-13 text-center font-display text-2xl tracking-[0.45em] placeholder:tracking-[0.3em]" type="password" inputMode="numeric" autoComplete="off" placeholder="••••" maxLength={6} disabled={wait > 0} value={pin} onChange={(e) => type(e.target.value)} aria-describedby="pin-help" aria-invalid={!!err} />
            </div>
            <Button kind="primary" type="submit" icon={LogIn} className="!h-13 !px-6" disabled={pin.length < 4 || wait > 0}>Sign in</Button>
          </div>
          <p id="pin-help" role={err || wait ? 'alert' : undefined} className={clsx('mt-2 min-h-6', err || wait ? 'text-bad' : 'text-mute')}>{wait ? `Too many wrong tries. Wait ${wait} seconds.` : err || (hotel === 'Hotel Marigold' && user ? `Demo hotel: the PIN is ${user.pin}.` : 'New here? Ask the owner or manager to add you under Settings, Staff.')}</p>
          <div className="mt-3 hidden grid-cols-3 gap-2 pointer-coarse:grid" aria-label="Number pad" role="group">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) => k === '' ? <span key={i} /> : k === '⌫' ? <Button key={i} className="!h-13" icon={Delete} aria-label="Delete last digit" onClick={() => type(pin.slice(0, -1))} /> : <button key={i} type="button" disabled={wait > 0} onClick={() => type(pin + k)} className="num h-13 rounded-xl bg-sunk font-display text-xl font-semibold active:bg-brand-soft">{k}</button>)}
          </div>
        </form>
      </div>
    </div>
  )
}
