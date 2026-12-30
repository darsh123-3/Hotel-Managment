import { BedDouble, BookOpenText, Contact, KeyRound, type LucideIcon, Package, PartyPopper, Percent, ShieldCheck, UtensilsCrossed, Wallet } from 'lucide-react'
import type { Hue } from '../ui/kit'
import type { Def } from './base'
import { core } from './core'
import { desk, deskMoney, deskRooms, guests } from './front'
import { books, control, events, food, gst, stores } from './trade'

export interface Group { id: string; name: string; hue: Hue; icon: LucideIcon; list: Def[] }
export const REPORTS: Group[] = [
  { id: 'desk', name: 'Front desk', hue: 'teal', icon: KeyRound, list: desk },
  { id: 'rooms', name: 'Rooms', hue: 'blue', icon: BedDouble, list: [...core.rooms, ...deskRooms] },
  { id: 'guests', name: 'Guests', hue: 'pink', icon: Contact, list: [...core.guests, ...guests] },
  { id: 'money', name: 'Money', hue: 'green', icon: Wallet, list: [...core.money, ...deskMoney] },
  { id: 'gst', name: 'GST', hue: 'amber', icon: Percent, list: [...core.gst, ...gst] },
  { id: 'food', name: 'Restaurant', hue: 'pink', icon: UtensilsCrossed, list: [...core.food, ...food] },
  { id: 'events', name: 'Events', hue: 'violet', icon: PartyPopper, list: events },
  { id: 'stores', name: 'Stock', hue: 'blue', icon: Package, list: stores },
  { id: 'books', name: 'Accounts', hue: 'green', icon: BookOpenText, list: books },
  { id: 'control', name: 'Control', hue: 'amber', icon: ShieldCheck, list: [...core.control, ...control] },
]
/** The ones to show first. */
export const POPULAR = ['manager', 'inhouse', 'arrivals', 'tosettle', 'revenue', 'collections', 'gstr1', 'police']
export const allReports = REPORTS.flatMap((x) => x.list.map((r) => ({ r, group: x })))
