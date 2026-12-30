export type Role = 'owner' | 'manager' | 'frontdesk' | 'housekeeping' | 'restaurant' | 'kitchen' | 'accounts'
export type Id = string
export type ISODate = string // yyyy-MM-dd

export interface Staff { id: Id; name: string; role: Role; pin: string; active: boolean }

export interface TaxSlab { upto: number | null; rate: number }
export interface Settings {
  property: {
    name: string; address: string; city: string; phone: string; email: string; gstin: string
    upiId: string; checkInTime: string; checkOutTime: string; wifi: string; footer: string
  }
  tax: { roomSlabs: TaxSlab[]; food: number; hall: number; other: number }
  printer: { width: 58 | 80; autoKot: boolean; autoBill: boolean }
  invoicePrefix: string
  creditLimit: number
  discountAlertPct: number
  blockDirtyCheckIn: boolean
  /** Bill number prefixes. An empty one uses `invoicePrefix`, so all bills share one series. */
  series: { stay: string; order: string; event: string; sale: string }
  /** Screens each job may open. A job that is not listed keeps the usual screens. */
  access: Partial<Record<Role, string[]>>
  payOff: PayMode[]
  currencies: { code: string; rate: number }[]
  lists: { sources: string[]; segments: string[]; freeReasons: string[]; eventTypes: string[]; repairTypes: string[]; stewards: string[]; cleanFull: string[]; cleanDaily: string[]; units: string[]
    /** Teams that use stock, such as Kitchen, Bar and Housekeeping. Items belong to one or more of them. */
    itemCats: string[] }
  feedback: { questions: string[]; googleUrl: string; tripUrl: string; alertBelow: number }
  booking: { open: boolean; about: string; policy: string; advancePct: number }
  tableLimit: number
  /** How long one table booking holds the table, in minutes. */
  tableMinutes: number
  claimInputGst: boolean
}

export interface RoomType { id: Id; name: string; rate: number; maxAdults: number; extraBed: number; amenities: string[] }
export type HkStatus = 'clean' | 'dirty' | 'cleaning' | 'inspect' | 'blocked'
/** One thing to do while cleaning a room. */
export interface CleanTask { name: string; done: boolean }
export interface Room { id: Id; number: string; floor: number; typeId: Id; hk: HkStatus; hkBy?: Id; hkNote?: string; hkTasks?: CleanTask[]; hkSince: number }

/** A room kept off sale from one night up to, not including, another. */
export interface RoomBlock { id: Id; roomId: Id; from: ISODate; to: ISODate; reason: string; by: string }
export interface RoomShift { id: Id; ts: number; date: ISODate; stayId: Id; from: string; to: string; by: string }
export interface ChargeItem { id: Id; name: string; kind: ChargeKind; rate: number; taxRate: number; sac: string }

export interface Guest {
  id: Id; name: string; phone: string; email: string; city: string; nationality: string; dob?: string
  idType?: string; idNumber?: string; vip: boolean; blocked: boolean; preferences: string; notes: string
  gender?: string; address?: string
}
export interface Company { id: Id; name: string; kind: 'corporate' | 'agent'; gstin: string; contact: string; phone: string; creditLimit: number; discountPct: number }

export type StayStatus = 'reserved' | 'checkedin' | 'checkedout' | 'cancelled' | 'noshow'
export type ChargeKind = 'room' | 'food' | 'laundry' | 'transport' | 'minibar' | 'damage' | 'other'
export interface Charge {
  id: Id; date: ISODate; ts: number; kind: ChargeKind; desc: string; qty: number; rate: number; discount: number
  taxRate: number; sac: string; by: string; voided?: string; refId?: Id
  /** Set on meal plan lines: the plan they belong to. */
  planId?: Id
}
export type Meal = 'Breakfast' | 'Lunch' | 'Dinner'
/** Prices are per person per night, before GST. */
export interface MealPlan { id: Id; name: string; meals: Meal[]; adult: number; child: number; off?: boolean }
/** The plan as it was agreed at booking, so later price changes in Settings never touch it. */
export type MealDeal = Pick<MealPlan, 'name' | 'meals' | 'adult' | 'child'>
export interface Stay {
  id: Id; no: string; groupId?: Id; guestId: Id; companyId?: Id; roomTypeId: Id; roomId?: Id
  checkIn: ISODate; checkOut: ISODate; adults: number; children: number; rate: number
  /** `meal` is missing on bookings made before meal plans had prices: their rate already includes the meals. */
  plan: Id; meal?: MealDeal
  source: string; status: StayStatus; notes: string; eta: string; createdAt: number
  charges: Charge[]; arrivedAt?: number; leftAt?: number; invoiceNo?: string
  cancelReason?: string; preCheckin?: boolean; feedback?: { stars: number; text: string; ts: number; answers?: { q: string; stars: number }[] }
  mates?: Id[]; segment?: string; ref?: string; holdUntil?: ISODate
}

export type PayMode = 'cash' | 'upi' | 'card' | 'bank' | 'ota' | 'company'
export interface Payment {
  id: Id; ts: number; date: ISODate; refType: 'stay' | 'order' | 'event' | 'company' | 'sale' | 'credit'; refId: Id
  mode: PayMode; amount: number; ref: string; by: string; note: string
}

export interface MenuItem { id: Id; name: string; cat: string; price: number; veg: boolean; station: 'Kitchen' | 'Bar'; active: boolean; recipe?: { stockId: Id; qty: number }[]; prices?: Record<Id, number>
  /** Finished for today. Comes back after night audit. */
  soldOut?: boolean }
export interface Outlet { id: Id; name: string }
export interface Table { id: Id; name: string; seats: number; area: string; outletId?: Id }
export interface OrderItem {
  id: Id; menuId: Id; name: string; price: number; qty: number; note: string; kot: number | null
  station: string; status: 'new' | 'cooking' | 'ready' | 'served' | 'void'; at: number; voidReason?: string
}
export interface Order {
  id: Id; no: string; type: 'table' | 'room' | 'takeaway'; tableId?: Id; stayId?: Id; customer: string
  items: OrderItem[]; discountPct: number; status: 'open' | 'settled' | 'posted' | 'cancelled' | 'nc'
  openedAt: number; date: ISODate; by: string; invoiceNo?: string; fromGuest?: boolean; ncReason?: string; outletId?: Id; steward?: string; pax?: number
}
export interface TableBooking { id: Id; name: string; phone: string; date: ISODate; time: string; pax: number; tableId?: Id; status: 'booked' | 'seated' | 'cancelled' }

export interface InvLine { desc: string; sac: string; qty: number; rate: number; amount: number; taxRate: number }
export interface TaxGroup { rate: number; taxable: number; cgst: number; sgst: number }
export interface Bill { lines: InvLine[]; groups: TaxGroup[]; taxable: number; cgst: number; sgst: number; roundOff: number; total: number }
export interface Invoice extends Bill {
  no: string; date: ISODate; ts: number; kind: 'stay' | 'order' | 'event' | 'sale'; refId: Id
  name: string; phone: string; company?: string; gstin?: string; meta: [string, string][]; paid: number; provisional?: boolean
}

export interface Hall { id: Id; name: string; capacity: number; rate: number }
export interface SetMenu { id: Id; name: string; rate: number; items: string }
export type EventStatus = 'enquiry' | 'quoted' | 'confirmed' | 'completed' | 'lost'
export interface EventFn { id: Id; name: string; hallId: Id; date: ISODate; slot: 'Morning' | 'Evening' | 'Full day'; pax: number; plateRate: number; hallRate: number; menu: string }
export interface HotelEvent {
  id: Id; no: string; title: string; type: string; contact: string; phone: string; status: EventStatus
  functions: EventFn[]; extras: { id: Id; desc: string; amount: number }[]; discount: number; notes: string; createdAt: number; invoiceNo?: string
}

export interface StockItem { id: Id; name: string; unit: string; qty: number; min: number; cost: number; sections: string[]; code?: string; hsn?: string; taxRate?: number; held?: Record<Id, number>; batches?: { expiry: ISODate; qty: number }[] }
/** Stock not held by another store room is in the main one. Dishes use the store room of the place they are prepared at. */
export interface StoreRoom { id: Id; name: string; station?: 'Kitchen' | 'Bar'; section?: string }
export interface StockMove { id: Id; ts: number; date: ISODate; itemId: Id; qty: number; cost: number; reason: 'purchase' | 'sale' | 'issue' | 'wastage' | 'count' | 'opening' | 'made' | 'used' | 'return'; note: string; by: string; storeId?: Id }
export interface Supplier { id: Id; name: string; phone: string; gstin: string }
export interface BuyLine { itemId: Id; qty: number; cost: number; taxRate?: number; expiry?: ISODate }
/** `total` includes GST (`tax`). `returned` is the value of goods sent back. */
export interface Purchase { id: Id; no: string; date: ISODate; supplierId: Id; items: BuyLine[]; total: number; paid: number; billNo: string; tax?: number; returned?: number; orderId?: Id }
export interface PurchaseOrder { id: Id; no: string; date: ISODate; due: ISODate; supplierId: Id; items: (BuyLine & { got: number })[]; status: 'open' | 'received' | 'cancelled'; note: string; by: string }
/** `itemId` is empty while the item is new: `name` and `unit` say what it is until someone adds it to the item list. */
export interface AskLine { itemId: Id; qty: number; given: number; name?: string; unit?: string }
export interface Requisition { id: Id; no: string; date: ISODate; section: string; storeId: Id; items: AskLine[]; status: 'open' | 'issued' | 'refused' | 'cancelled'; note: string; by: string; byId?: Id; reply?: string }
export interface Transfer { id: Id; no: string; ts: number; date: ISODate; from: Id; to: Id; items: { itemId: Id; qty: number }[]; note: string; by: string }
export interface GoodsReturn { id: Id; no: string; date: ISODate; supplierId: Id; purchaseId: Id; items: BuyLine[]; tax: number; total: number; reason: string; by: string }

export type AccGroup = 'asset' | 'liability' | 'income' | 'expense' | 'equity'
export interface Ledger { id: Id; name: string; group: AccGroup }
export interface VoucherLine { acc: string; dr: number; cr: number }
export interface Voucher { id: Id; no: string; ts: number; date: ISODate; type: 'receipt' | 'payment' | 'contra' | 'journal'; lines: VoucherLine[]; note: string; by: string }
/** Reduces a bill that was already issued. The bill itself never changes. */
export interface CreditNote { id: Id; no: string; ts: number; date: ISODate; invoiceNo: string; name: string; gstin?: string; rate: number; taxable: number; cgst: number; sgst: number; total: number; mode: PayMode; reason: string; by: string }

export interface Ticket { id: Id; roomId?: Id; title: string; priority: 'low' | 'normal' | 'urgent'; status: 'open' | 'doing' | 'done'; createdAt: number; by: string; doneAt?: number; cost: number; cat?: string; to?: Id; due?: ISODate; work?: string }
export interface LostItem { id: Id; item: string; where: string; foundBy: string; date: ISODate; status: 'held' | 'returned'; note: string; givenTo?: string; givenPhone?: string; givenOn?: ISODate }
export interface GuestRequest { id: Id; stayId: Id; text: string; ts: number; status: 'new' | 'done'; doneAt?: number }

export interface Expense { id: Id; date: ISODate; ts: number; cat: string; amount: number; mode: PayMode; note: string; by: string; supplierId?: Id; tds?: number; section?: string }
export interface Shift { id: Id; by: string; openedAt: number; opening: number; closedAt?: number; counted?: number; expected?: number; note?: string }
export interface AuditReport { date: ISODate; ts: number; by: string; occupied: number; rooms: number; roomRevenue: number; otherRevenue: number; collections: number; posted: number; noShows: number; warnings: string[] }
export interface Enquiry { id: Id; name: string; phone: string; need: string; value: number; stage: 'new' | 'quoted' | 'won' | 'lost'; followUp: ISODate; owner: string; notes: string; createdAt: number }
export interface Channel { id: Id; name: string; commission: number; markup: number; active: boolean }
export interface RateOverride { rate?: number; closed?: boolean }
export interface LogEntry { id: Id; ts: number; by: string; action: string; detail: string; risk?: boolean }

export type NoticeKind = 'booking' | 'stay' | 'rooms' | 'food' | 'stock' | 'money' | 'events' | 'setup'
/** Something that just happened. Shown to everyone who may open `to`, or only to the jobs in `jobs`. */
export interface Notice { id: Id; ts: number; by: string; byId?: Id; kind: NoticeKind; title: string; text: string; to: string; jobs?: Role[] }

export interface Data {
  version: number
  businessDate: ISODate
  counters: { stay: number; invoice: number; order: number; kot: number; event: number; purchase: number }
  settings: Settings
  staff: Staff[]
  roomTypes: RoomType[]; rooms: Room[]; guests: Guest[]; companies: Company[]; stays: Stay[]
  payments: Payment[]; invoices: Invoice[]
  menu: MenuItem[]; tables: Table[]; orders: Order[]; tableBookings: TableBooking[]
  halls: Hall[]; events: HotelEvent[]
  stock: StockItem[]; moves: StockMove[]; suppliers: Supplier[]; purchases: Purchase[]
  tickets: Ticket[]; lost: LostItem[]; requests: GuestRequest[]
  expenses: Expense[]; shifts: Shift[]; audits: AuditReport[]
  enquiries: Enquiry[]; channels: Channel[]; rates: Record<string, RateOverride>
  log: LogEntry[]
  blocks: RoomBlock[]; shifted: RoomShift[]; chargeItems: ChargeItem[]
  outlets: Outlet[]; setMenus: SetMenu[]; mealPlans: MealPlan[]; notices: Notice[]
  stores: StoreRoom[]; purchaseOrders: PurchaseOrder[]; requisitions: Requisition[]; transfers: Transfer[]; goodsReturns: GoodsReturn[]
  ledgers: Ledger[]; openings: Record<string, number>; vouchers: Voucher[]; creditNotes: CreditNote[]
}
