import type { Notice, NoticeKind, Role } from '../types'

export const KINDS: [NoticeKind, string][] = [['booking', 'Bookings'], ['stay', 'Check-in, checkout and bills'], ['rooms', 'Rooms and cleaning'], ['food', 'Restaurant and kitchen'], ['stock', 'Stock'], ['money', 'Money'], ['events', 'Events and enquiries'], ['setup', 'Settings and prices']]

/** Where each logged action shows up. An action that is not listed goes to whoever runs the hotel, so nothing is ever left out. */
const store: Role[] = ['manager', 'accounts']
export const NEWS: Record<string, [NoticeKind, string, Role[]?]> = {
  'Booking created': ['booking', '/bookings'], 'Booking changed': ['booking', '/bookings'], 'Dates changed': ['booking', '/bookings'], 'Rate changed': ['booking', '/bookings'], 'Meal plan changed': ['booking', '/bookings'], 'Booking moved': ['booking', '/calendar'], 'Room changed': ['booking', '/bookings'], 'Booking cancelled': ['booking', '/bookings'], 'Marked no-show': ['booking', '/bookings'],
  'Checked in': ['stay', '/bookings'], 'Checked out': ['stay', '/bookings'], 'Charge added': ['stay', '/bookings'], 'Charge removed': ['stay', '/bookings'], 'Room discount': ['stay', '/bookings'], 'Guest added to room': ['stay', '/bookings'], 'Guest removed from room': ['stay', '/bookings'], 'Guest updated': ['stay', '/guests'], 'Company updated': ['stay', '/guests'],
  'Room kept off sale': ['rooms', '/rooms'], 'Repair reported': ['rooms', '/housekeeping?tab=repairs'], 'Lost and found': ['rooms', '/housekeeping?tab=lost'],
  'Food item cancelled after KOT': ['food', '/pos'], 'Food discount': ['food', '/pos'], 'Food bill settled': ['food', '/pos'], 'Food bill added to room': ['food', '/pos'], 'Free order': ['food', '/pos'], 'Order cancelled': ['food', '/pos'], 'Dish finished for today': ['food', '/pos'], 'Dish back on the menu': ['food', '/pos'], 'Table reserved': ['food', '/pos'], 'Dish added': ['food', '/pos?tab=menu'], 'Dish changed': ['food', '/pos?tab=menu'],
  'Event saved': ['events', '/events'], 'Event invoiced': ['events', '/events'],
  'Stock changed': ['stock', '/stock?tab=moves', store], 'Purchase recorded': ['stock', '/stock?tab=purchases', store], 'Supplier paid': ['stock', '/stock?tab=purchases', store], 'Purchase order made': ['stock', '/stock?tab=orders', store], 'Purchase order closed': ['stock', '/stock?tab=orders', store], 'Item added': ['stock', '/stock', store], 'Stock transferred': ['stock', '/stock?tab=moves', store], 'Stock made': ['stock', '/stock?tab=moves', store], 'Opening stock': ['stock', '/stock?tab=moves', store], 'Goods returned': ['stock', '/stock?tab=purchases', store],
  'Payment received': ['money', '/accounts'], 'Refund given': ['money', '/accounts'], 'Counter sale': ['money', '/accounts'], Expense: ['money', '/accounts?tab=expenses'], 'Shift opened': ['money', '/accounts?tab=shifts'], 'Shift closed': ['money', '/accounts?tab=shifts'], 'Voucher saved': ['money', '/books'], 'Opening balances changed': ['money', '/books'], 'Credit note given': ['money', '/books'], 'Night audit': ['money', '/night-audit'],
}
export const OTHER: [NoticeKind, string, Role[]] = ['setup', '/settings', ['manager']]

/** The owner sees everything. Others see what belongs to a screen they may open, unless it is meant for certain jobs only. */
export const canSee = (n: Notice, role: Role, screens: string[]) => role === 'owner' || (n.jobs ? n.jobs.includes(role) : screens.includes(baseOf(n.to)))
const baseOf = (to: string) => { const b = to.split(/[?#]/)[0]; return b.startsWith('/stay-desk') ? '/bookings' : b }

/** What one person has read, and what they want to hear about. Kept on this computer. */
export interface NoticePrefs { seen: number; read: string[]; off: NoticeKind[]; popup: boolean; sound: boolean; system: boolean }
export const usualPrefs: NoticePrefs = { seen: 0, read: [], off: [], popup: true, sound: false, system: false }
/** Your own work is listed, but never waits to be read. */
export const isUnread = (n: Notice, p: NoticePrefs, userId: string) => n.byId !== userId && n.ts > p.seen && !p.read.includes(n.id)
