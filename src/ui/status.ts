import { Ban, BedDouble, Brush, CircleCheck, ClipboardCheck, DoorOpen, Hourglass, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { Data, HkStatus, Room, Stay } from '../types'
import { offSale } from '../lib/insights'
import { fmtDate } from '../lib/util'
import type { Tone } from './kit'

/**
 * One meaning per colour, on every screen:
 * green = ready, blue = a guest is in, violet = moving in or out today, teal = being cleaned, grey = off sale.
 * Red text is kept for problems.
 */
export const HK: Record<HkStatus, { label: string; tone: Tone; icon: LucideIcon; tint: string }> = {
  clean: { label: 'Ready', tone: 'ok', icon: CircleCheck, tint: 'bg-green-soft text-green' },
  dirty: { label: 'Needs cleaning', tone: 'brand', icon: Brush, tint: 'bg-teal-soft text-teal' },
  cleaning: { label: 'Being cleaned', tone: 'brand', icon: Hourglass, tint: 'bg-teal-soft text-teal' },
  inspect: { label: 'Check needed', tone: 'brand', icon: ClipboardCheck, tint: 'bg-teal-soft text-teal' },
  blocked: { label: 'Off sale', tone: 'mute', icon: Ban, tint: 'bg-sunk text-mute' },
}
export interface RoomLook { state: 'ready' | 'staying' | 'leaving' | 'overdue' | 'cleaning' | 'off'; label: string; icon: LucideIcon; card: string; ink: string }
/** How a room looks right now, worked out from the guest, the cleaning status and any dates it is off sale. */
export function roomLook(d: Data, r: Room, now?: Stay): RoomLook {
  if (now) {
    if (now.checkOut < d.businessDate) return { state: 'overdue', label: 'Overstayed', icon: TriangleAlert, card: 'bg-violet-soft/70 border-violet/30', ink: 'text-bad' }
    if (now.checkOut === d.businessDate) return { state: 'leaving', label: 'Leaves today', icon: DoorOpen, card: 'bg-violet-soft/70 border-violet/30', ink: 'text-violet' }
    return { state: 'staying', label: `Until ${fmtDate(now.checkOut)}`, icon: BedDouble, card: 'bg-blue-soft/70 border-blue/25', ink: 'text-blue' }
  }
  const off = offSale(d, r)
  if (off) return { state: 'off', label: off.until ? `Off sale until ${fmtDate(off.until)}` : 'Off sale', icon: Ban, card: 'bg-sunk border-line', ink: 'text-mute' }
  const h = HK[r.hk]
  return r.hk === 'clean' ? { state: 'ready', label: h.label, icon: h.icon, card: 'bg-green-soft/70 border-green/25', ink: 'text-green' } : { state: 'cleaning', label: h.label, icon: h.icon, card: 'bg-teal-soft/70 border-teal/25', ink: 'text-teal' }
}
