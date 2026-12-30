import { ArrowLeft, ArrowRight, Bluetooth, CalendarPlus, ChevronRight, ClipboardList, LogIn, LogOut, MoonStar, Package, Pencil, Sparkles, Tags, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useGo } from '../hooks/nav'
import { Button, Modal, soft, type Hue } from './kit'

const GUIDES: { title: string; icon: LucideIcon; hue: Hue; to: string; steps: string[] }[] = [
  { title: 'Check in a guest', icon: LogIn, hue: 'teal', to: '/', steps: ['Open Today and find the guest under Arriving.', 'Tap Check in, then enter the ID number.', 'Tap Check in again to finish. The room turns blue.'] },
  { title: 'Take a booking', icon: CalendarPlus, hue: 'violet', to: '/bookings', steps: ['Tap New booking at the top.', 'Enter the phone number, name and dates, then pick a room type.', 'Enter any advance and tap Save booking.'] },
  { title: 'Change a booking', icon: Pencil, hue: 'green', to: '/bookings', steps: ['Open Bookings and tap Edit next to the guest.', 'Change the dates, room, people, meal plan or price. The new total shows at the bottom.', 'Tap Save changes. After check-in, use Change inside the booking instead.'] },
  { title: 'Check out and give the bill', icon: LogOut, hue: 'amber', to: '/rooms', steps: ['Open the guest from Today or Rooms.', 'Tap Check out, confirm the room check and choose how they paid.', 'Print the bill, or send it on WhatsApp.'] },
  { title: 'Take a food order', icon: UtensilsCrossed, hue: 'pink', to: '/pos', steps: ['Open Restaurant and tap a table, Room service or Takeaway.', 'Tap the dishes, then tap Send to kitchen.', 'Tap Served as dishes reach the table. When the table says Take bill, tap Take payment or Add to room.'] },
  { title: 'Ask the store for items', icon: ClipboardList, hue: 'blue', to: '/housekeeping', steps: ['Open Items we need on your screen and tap Ask for items.', 'Pick your items and how many, or type the name of something new.', 'Tap Send request. You are told as soon as the store answers.'] },
  { title: 'Buy stock', icon: Package, hue: 'teal', to: '/stock', steps: ['Open Stock and tap Buy stock.', 'Choose Goods are here now, or Order for later if they still have to come.', 'Enter the supplier, items and cost, then save.'] },
  { title: 'Clean a room', icon: Sparkles, hue: 'green', to: '/housekeeping', steps: ['Open Housekeeping. Rooms with a guest arriving today come first.', 'Tap Start when you begin and Finished when you are done.', 'A supervisor taps Looks good, and the room is ready to give.'] },
  { title: 'Change a room price', icon: Tags, hue: 'blue', to: '/rates', steps: ['Open Rates and channels and tap a day.', 'Enter the new price, or tap the suggested one.', 'Choose how many nights it applies to and save.'] },
  { title: 'Connect a Bluetooth printer', icon: Bluetooth, hue: 'blue', to: '/settings', steps: ['Switch on the printer and keep it close.', 'Open Settings, then Printer, and tap Connect Bluetooth printer.', 'Pick your printer from the list and tap Print a test.'] },
  { title: 'Close the day', icon: MoonStar, hue: 'violet', to: '/night-audit', steps: ['After 8 pm, open Night audit.', 'Settle open food orders and check the guests who have not arrived.', 'Tap Close. Tonight’s rooms are charged and the date moves on.'] },
]

/** Short how-to steps for the jobs this person is allowed to do. */
export function HelpDialog({ allowed, onClose }: { allowed: string[]; onClose: () => void }) {
  const go = useGo()
  const [on, set] = useState<string | null>(null)
  const list = GUIDES.filter((x) => allowed.includes(x.to)), g = list.find((x) => x.title === on)
  return (
    <Modal title={g ? g.title : 'How do I do this?'} onClose={onClose} footer={g && <><Button icon={ArrowLeft} className="mr-auto" onClick={() => set(null)}>All help</Button><Button kind="primary" onClick={() => { onClose(); go(g.to) }}>Take me there<ArrowRight size={18} aria-hidden /></Button></>}>
      {g ? <ol className="space-y-4">{g.steps.map((x, i) => <li key={x} className="flex gap-4"><span className={`num flex size-9 shrink-0 items-center justify-center rounded-full font-display text-lg font-semibold ${soft[g.hue]}`}>{i + 1}</span><p className="pt-1.5 text-[16.5px]">{x}</p></li>)}</ol>
        : <><p className="mb-3 text-mute">Pick a job to see the steps.</p><ul className="space-y-2">{list.map((x) => <li key={x.title}><button onClick={() => set(x.title)} className="flex w-full items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left hover:border-brand/50 hover:bg-sunk/60"><span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${soft[x.hue]}`}><x.icon size={20} aria-hidden /></span><span className="flex-1 font-medium">{x.title}</span><ChevronRight size={18} className="text-mute" aria-hidden /></button></li>)}</ul></>}
    </Modal>
  )
}
