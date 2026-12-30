import { Bluetooth, Download, FileText, Mail, MessageCircle, Printer, Share2, Usb } from 'lucide-react'
import Image from 'next/image'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import type { Invoice, PayMode, StayStatus } from '../types'
import { layout, type Block } from '../lib/escpos'
import { invoicePdf } from '../lib/pdf'
import { canBle, canSerial, connectBle, connectSerial, disconnect, printThermal, usePrinter } from '../lib/printer'
import { invoiceReceipt, invoiceText, invoiceTitle, printSystem, waLink } from '../lib/receipts'
import { download } from '../lib/util'
import { useStore } from '../store'
import { attemptAsync, Badge, Button, Modal, toast, type Tone } from './kit'

export const PAY: [PayMode, string][] = [['upi', 'UPI'], ['cash', 'Cash'], ['card', 'Card'], ['bank', 'Bank transfer'], ['ota', 'Paid to OTA'], ['company', 'Bill to company']]
export const payName = (m: string) => PAY.find((p) => p[0] === m)?.[1] ?? m
export const ID_TYPES = ['Aadhaar', 'Driving licence', 'Voter ID', 'Passport', 'PAN card']
const st: Record<StayStatus, [Tone, string]> = { reserved: ['info', 'Booked'], checkedin: ['ok', 'Staying'], checkedout: ['mute', 'Checked out'], cancelled: ['bad', 'Cancelled'], noshow: ['bad', 'No-show'] }
export const StayBadge = ({ s }: { s: StayStatus }) => <Badge tone={st[s][0]}>{st[s][1]}</Badge>

export function Qr({ value, size = 150 }: { value: string; size?: number }) {
  const [src, set] = useState('')
  useEffect(() => { let on = true; QRCode.toDataURL(value, { width: size * 2, margin: 1 }).then((u) => on && set(u)); return () => { on = false } }, [value, size])
  return src ? <Image unoptimized src={src} width={size} height={size} alt="QR code" className="rounded bg-white" /> : <div style={{ width: size, height: size }} />
}

export function ReceiptView({ doc, mm }: { doc: Block[]; mm: 58 | 80 }) {
  return (
    <div lang="en" className="mx-auto w-fit rounded-sm bg-white px-4 py-5 font-mono text-[12px] leading-[1.45] text-neutral-900 shadow-md">
      {layout(doc, mm).map((l, i) => l.qr ? <div key={i} className="flex justify-center py-1"><Qr value={l.qr} size={110} /></div>
        : <div key={i} translate="no" className="whitespace-pre" style={{ fontWeight: l.bold ? 700 : 400, fontSize: l.big ? '2em' : undefined, lineHeight: l.big ? 1.15 : undefined }}>{l.text || ' '}</div>)}
    </div>
  )
}

export function PrinterButtons({ small }: { small?: boolean }) {
  const p = usePrinter()
  if (p.status === 'ready' || p.status === 'printing') return <div className="flex items-center gap-2"><Badge tone="ok"><Bluetooth size={13} />{p.name}</Badge><Button small kind="ghost" onClick={() => void disconnect()}>Disconnect</Button></div>
  return (
    <div className="flex flex-wrap gap-2">
      <Button small={small} icon={Bluetooth} disabled={!canBle() || p.status === 'connecting'} onClick={() => void attemptAsync(connectBle)}>{p.status === 'connecting' ? 'Connecting…' : 'Connect Bluetooth printer'}</Button>
      <Button small={small} icon={Usb} disabled={!canSerial()} onClick={() => void attemptAsync(connectSerial)}>USB or paired printer</Button>
    </div>
  )
}

/** Prints on the connected thermal printer, or falls back to the normal print window. */
export async function printDoc(doc: Block[]) {
  const mm = useStore.getState().settings.printer.width
  const s = usePrinter.getState().status
  if (s === 'ready' || s === 'printing') { if (await attemptAsync(() => printThermal(doc, mm), 'Sent to printer')) return; toast('Printer did not answer. Opening normal print instead.', true) }
  await printSystem(doc, mm)
}

export function BillDialog({ inv, onClose }: { inv: Invoice; onClose: () => void }) {
  const s = useStore((x) => x.settings)
  const printer = usePrinter()
  const doc = invoiceReceipt(inv, s)
  const file = async () => new File([await invoicePdf(inv, s)], `${inv.no.replace(/\W+/g, '-')}.pdf`, { type: 'application/pdf' })
  const ready = printer.status === 'ready' || printer.status === 'printing'
  return (
    <Modal wide title={`${invoiceTitle(inv, s)} ${inv.no}`} onClose={onClose}>
      <div className="grid gap-6 md:grid-cols-[auto_1fr]">
        <div className="overflow-x-auto rounded-xl bg-sunk p-4"><ReceiptView doc={doc} mm={s.printer.width} /></div>
        <div className="min-w-0 space-y-6">
          <div>
            <h3 className="mb-2 font-semibold">Print</h3>
            <div className="flex flex-wrap gap-2">
              <Button kind="primary" icon={Printer} disabled={printer.status === 'printing'} onClick={() => void printDoc(doc)}>{ready ? 'Print on receipt printer' : `Print ${s.printer.width} mm receipt`}</Button>
              <Button icon={FileText} onClick={() => void attemptAsync(async () => { const w = open('', '_blank'); const u = URL.createObjectURL(await file()); if (w) w.location.href = u; else throw new Error('Allow pop-ups to open the A4 bill, or download the PDF') })}>Open A4 bill</Button>
            </div>
            {!ready && <div className="mt-3"><p className="mb-2 text-mute">{printer.lost ? 'The printer went out of reach. Connect it again to print without the print window.' : 'Connect a receipt printer to print in one tap.'}</p><PrinterButtons small /></div>}
          </div>
          <div>
            <h3 className="mb-2 font-semibold">Send a digital bill</h3>
            <div className="flex flex-wrap gap-2">
              <Button icon={MessageCircle} disabled={!inv.phone} onClick={() => open(waLink(inv.phone, invoiceText(inv, s)), '_blank', 'noopener')}>WhatsApp</Button>
              <Button icon={Share2} onClick={() => void attemptAsync(async () => { const f = await file(); if (!navigator.canShare?.({ files: [f] })) throw new Error('Sharing files is not supported here. Download the PDF instead.'); await navigator.share({ files: [f], title: inv.no }) })}>Share PDF</Button>
              <Button icon={Download} onClick={() => void attemptAsync(async () => download(`${inv.no.replace(/\W+/g, '-')}.pdf`, await file(), 'application/pdf'), 'PDF saved')}>Download PDF</Button>
              <Button icon={Mail} onClick={() => { location.href = `mailto:?subject=${encodeURIComponent(`${s.property.name}: ${inv.no}`)}&body=${encodeURIComponent(invoiceText(inv, s))}` }}>Email</Button>
            </div>
            {!inv.phone && <p className="mt-2 text-mute">No phone number on this bill, so WhatsApp is off.</p>}
          </div>
          {!s.property.upiId && inv.total > inv.paid && <p className="rounded-lg bg-warn-soft px-3 py-2 text-warn">Add your UPI ID in Settings to print a scan-to-pay code on bills with a balance.</p>}
        </div>
      </div>
    </Modal>
  )
}
