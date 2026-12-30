import { create } from 'zustand'
import { encode, type Block } from './escpos'

// Services used by common 58/80 mm Bluetooth LE receipt printers.
const SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb', '0000fee7-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455',
]

interface PrinterState { status: 'off' | 'connecting' | 'ready' | 'printing'; name: string; kind: 'ble' | 'serial' | null; lost: boolean }
export const usePrinter = create<PrinterState>(() => ({ status: 'off', name: '', kind: null, lost: false }))

export const canBle = () => 'bluetooth' in navigator
export const canSerial = () => 'serial' in navigator

let device: BluetoothDevice | null = null
let channel: BluetoothRemoteGATTCharacteristic | null = null
let port: any = null
let queue: Promise<unknown> = Promise.resolve()

const off = (lost = false) => usePrinter.setState({ status: 'off', lost })

async function openBle(d: BluetoothDevice) {
  const server = await d.gatt!.connect()
  for (const svc of await server.getPrimaryServices()) {
    for (const ch of await svc.getCharacteristics()) {
      if (ch.properties.writeWithoutResponse || ch.properties.write) { channel = ch; return }
    }
  }
  d.gatt!.disconnect()
  throw new Error('This device connected but does not accept print data. Pick your printer, or use "USB or paired printer".')
}

export async function connectBle() {
  if (!canBle()) throw new Error('This browser has no Bluetooth support. Use Chrome or Edge.')
  const d = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES })
  usePrinter.setState({ status: 'connecting' })
  try { await openBle(d) } catch (e) { off(); throw e }
  device = d
  port = null
  d.ongattserverdisconnected = () => { channel = null; if (device === d) off(true) }
  usePrinter.setState({ status: 'ready', name: d.name || 'Bluetooth printer', kind: 'ble', lost: false })
}

/** USB printers, and older Bluetooth printers already paired in Windows (they show up as a COM port). */
export async function connectSerial() {
  if (!canSerial()) throw new Error('This browser cannot open COM ports. Use Chrome or Edge on a computer.')
  const p = await (navigator as any).serial.requestPort()
  usePrinter.setState({ status: 'connecting' })
  try { await p.open({ baudRate: 9600 }) } catch (e) { off(); throw e }
  port = p
  device = null
  usePrinter.setState({ status: 'ready', name: 'USB / paired printer', kind: 'serial', lost: false })
}

export async function disconnect() {
  const d = device, p = port
  device = null; channel = null; port = null
  d?.gatt?.disconnect()
  await p?.close?.().catch(() => {})
  off()
}

async function send(bytes: Uint8Array) {
  if (port) {
    const w = port.writable.getWriter()
    try { await w.write(bytes) } finally { w.releaseLock() }
    return
  }
  if (!device) throw new Error('No printer connected')
  if (!device.gatt?.connected || !channel) await openBle(device) // came back in range
  for (let i = 0; i < bytes.length; i += 100) {
    const part = bytes.slice(i, i + 100)
    if (channel!.properties.write) await channel!.writeValueWithResponse(part)
    else { await channel!.writeValueWithoutResponse(part); await new Promise((r) => setTimeout(r, 20)) }
  }
}

/** Jobs run one after another so a KOT and a bill never interleave. */
export function printThermal(doc: Block[], mm: 58 | 80) {
  const job = queue.then(async () => {
    usePrinter.setState({ status: 'printing' })
    try { await send(encode(doc, mm)); usePrinter.setState({ status: 'ready', lost: false }) } catch (e) { off(true); throw e }
  })
  queue = job.catch(() => {})
  return job
}
export const printerReady = () => ['ready', 'printing'].includes(usePrinter.getState().status)
