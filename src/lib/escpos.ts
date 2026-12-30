/** One receipt layout, used for the on-screen preview, the thermal printer and system printing, so all three match. */
export type Block =
  | { t: 'text'; v: string; align?: 'l' | 'c' | 'r'; bold?: boolean; big?: boolean }
  | { t: 'row'; l: string; r: string; bold?: boolean }
  | { t: 'rule' }
  | { t: 'qr'; v: string }
  | { t: 'gap' }

export const colsFor = (mm: 58 | 80) => (mm === 58 ? 32 : 48)

// Thermal printers use old code pages: swap symbols they cannot print.
export const ascii = (s: string) => s.replace(/₹/g, 'Rs').replace(/[–—−]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/·/g, '-')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '?')

export function wrap(s: string, w: number): string[] {
  const out: string[] = []
  let line = ''
  for (let word of s.split(/\s+/).filter(Boolean)) {
    while (word.length > w) { if (line) { out.push(line); line = '' } out.push(word.slice(0, w)); word = word.slice(w) }
    if (!word) continue
    if (!line) line = word
    else if (line.length + 1 + word.length <= w) line += ' ' + word
    else { out.push(line); line = word }
  }
  if (line || !out.length) out.push(line)
  return out
}

export function rowLines(l: string, r: string, w: number): string[] {
  r = r.slice(0, w)
  const room = w - r.length - 1
  if (room < 6) return [...wrap(l, w), r.padStart(w)]
  const ls = wrap(l, room)
  return ls.map((x, i) => (i === ls.length - 1 ? x.padEnd(w - r.length) + r : x))
}

const align = (s: string, w: number, a?: string) => (a === 'c' ? ' '.repeat(Math.max(0, Math.floor((w - s.length) / 2))) + s : a === 'r' ? s.padStart(w) : s)

export interface PreviewLine { text: string; bold?: boolean; big?: boolean; qr?: string }
export function layout(doc: Block[], mm: 58 | 80): PreviewLine[] {
  const w = colsFor(mm)
  return doc.flatMap((b): PreviewLine[] => {
    if (b.t === 'rule') return [{ text: '-'.repeat(w) }]
    if (b.t === 'gap') return [{ text: '' }]
    if (b.t === 'qr') return [{ text: '', qr: b.v }]
    if (b.t === 'row') return rowLines(ascii(b.l), ascii(b.r), w).map((text) => ({ text, bold: b.bold }))
    const width = b.big ? Math.floor(w / 2) : w
    return wrap(ascii(b.v), width).map((x) => ({ text: align(x, width, b.align).trimEnd(), bold: b.bold, big: b.big }))
  })
}

export function encode(doc: Block[], mm: 58 | 80): Uint8Array {
  const out: number[] = [0x1b, 0x40] // reset
  const str = (s: string) => { for (const c of s) out.push(c.charCodeAt(0)) }
  for (const l of layout(doc, mm)) {
    if (l.qr) {
      const data = [...new TextEncoder().encode(l.qr)]
      const n = data.length + 3
      out.push(0x1b, 0x61, 1)
      out.push(0x1d, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0)       // model 2
      out.push(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x43, mm === 58 ? 5 : 6) // module size
      out.push(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31)          // error correction M
      out.push(0x1d, 0x28, 0x6b, n & 255, n >> 8, 0x31, 0x50, 0x30, ...data)
      out.push(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30, 0x0a)    // print
      out.push(0x1b, 0x61, 0)
      continue
    }
    if (l.bold) out.push(0x1b, 0x45, 1)
    if (l.big) out.push(0x1d, 0x21, 0x11)
    str(l.text)
    out.push(0x0a)
    if (l.big) out.push(0x1d, 0x21, 0)
    if (l.bold) out.push(0x1b, 0x45, 0)
  }
  out.push(0x1b, 0x64, 4, 0x1d, 0x56, 66, 0) // feed 4 lines, partial cut
  return new Uint8Array(out)
}
