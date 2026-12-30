/**
 * English, Hindi and Marathi.
 *
 * Screens are written in plain English. Text is translated at the moment it reaches the page
 * (see jsx-runtime.ts), so saved data, CSV files, PDFs, WhatsApp messages and printed receipts
 * keep their original wording. To add or correct a phrase, edit public/i18n/dict.txt.
 */
import { create } from 'zustand'

export type Lang = 'en' | 'hi' | 'mr'
export const LANGS: [Lang, string, string][] = [['en', 'English', 'EN'], ['hi', 'हिन्दी', 'हिं'], ['mr', 'मराठी', 'मरा']]
export const useLang = create<{ lang: Lang }>(() => ({ lang: 'en' }))

type Pattern = { re: RegExp; out: string; names: string[]; weight: number }
let exact = new Map<string, string>(), patterns: Pattern[] = []
/** The server always writes English. The browser switches language once it knows the person's choice. */
const cache = new Map<string, string | undefined>()
let current: Lang = 'en'
/** Phrases shown in English while another language is on. Read by the language check. */
export const missing = new Set<string>()

// {n} {m} {k} stand for numbers, {x} {y} for dates, {a} to {e} for anything.
const TOKEN: Record<string, string> = { n: '[₹−-]*\\d[\\d.,]*[%kL]?', x: '\\d{1,2} [A-Z][a-z]{2}(?: \\d{4})?|\\d{4}-\\d\\d-\\d\\d' }
TOKEN.m = TOKEN.k = TOKEN.n; TOKEN.y = TOKEN.x
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function build(text: string, lang: Exclude<Lang, 'en'>) {
  exact = new Map(); patterns = []; cache.clear(); missing.clear()
  const col = lang === 'hi' ? 1 : 2
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue
    const row = line.split('|'), en = row[0], out = row[col] ?? ''
    if (!out) continue
    if (!/\{[a-z]\}/.test(en)) { exact.set(en, out); if (!exact.has(en.toLowerCase())) exact.set(en.toLowerCase(), out); continue }
    const names: string[] = []
    const re = en.split(/(\{[a-z]\})/).map((p) => { const t = /^\{([a-z])\}$/.exec(p)?.[1]; if (!t) return esc(p); names.push(t); return `(${TOKEN[t] ?? '.+?'})` }).join('')
    patterns.push({ re: new RegExp(`^${re}$`, 's'), out, names, weight: en.replace(/\{[a-z]\}/g, '').length })
  }
  patterns.sort((a, b) => b.weight - a.weight) // most specific wording first
  current = lang
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LOCAL = {
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
  mr: ['जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून', 'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'],
}
const DATE = /\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?\b/g
const dates = (s: string) => s.replace(DATE, (_, d: string, m: string) => `${d} ${LOCAL[current as 'hi' | 'mr'][MONTHS.indexOf(m)]}`)

function find(s: string, depth = 0): string | undefined {
  const hit = exact.get(s) ?? exact.get(s.toLowerCase())
  if (hit !== undefined || depth > 3) return hit
  const edge = /^([\s,.:;·(“]*)(.*?)([\s,:;…)”]*)$/s.exec(s)!
  if ((edge[1] || edge[3]) && edge[2]) { const core = exact.get(edge[2]); if (core !== undefined) return edge[1] + core + edge[3] }
  for (const p of patterns) {
    const m = p.re.exec(s)
    // "at {a}" must not swallow the rest of a list, as in "at 19:00, Agoda".
    if (m && p.weight < 9 && m.some((v, i) => i > 0 && v.includes(', '))) continue
    if (m) return p.out.replace(/\{([a-z])\}/g, (_, k: string) => { const v = m[p.names.indexOf(k) + 1]; return find(v, depth + 1) ?? v })
  }
  if (edge[1] && edge[2]) { const core = find(edge[2], depth + 1); if (core !== undefined) return edge[1] + core + edge[3] }
  for (const sep of [', ', ' · ', ': ']) {
    if (!s.includes(sep)) continue
    let any = false
    const parts = s.split(sep).map((x) => { const y = find(x, depth + 1); if (y !== undefined) any = true; return y ?? x })
    if (any) return parts.join(sep)
  }
  const d = dates(s)
  return d === s ? undefined : d
}

const lookup = (s: string) => {
  if (cache.has(s)) return cache.get(s)
  const lead = /^\s*/.exec(s)![0], tail = /\s*$/.exec(s)![0], core = s.trim()
  const r = find(core), out = r === undefined ? undefined : lead + r + tail
  if (cache.size > 6000) cache.clear()
  cache.set(s, out)
  if (r === undefined) missing.add(core)
  return out
}
const LATIN = /[A-Za-z]{2}/

/** One phrase, in the language now in use. */
export const t = (s: string) => (current === 'en' || !LATIN.test(s) ? s : lookup(s) ?? s)

/** The children of one page element. Neighbouring text is read as one sentence so word order can change. */
export function tChildren(kids: unknown): unknown {
  if (typeof kids === 'string') return t(kids)
  if (!Array.isArray(kids)) return kids
  let out = kids as unknown[]
  const put = (i: number, v: unknown) => { if (out[i] === v) return; if (out === kids) out = [...kids]; out[i] = v }
  const isText = (x: unknown) => typeof x === 'string' || typeof x === 'number'
  const blank = (x: unknown) => x === null || x === undefined || typeof x === 'boolean'
  for (let i = 0; i < kids.length; i++) {
    // A component that passes its children on, such as Button, puts them here as a list inside the list.
    if (Array.isArray(kids[i])) { put(i, tChildren(kids[i])); continue }
    if (!isText(kids[i])) continue
    let j = i, text = ''
    while (j < kids.length && (isText(kids[j]) || blank(kids[j]))) { if (isText(kids[j])) text += kids[j]; j++ }
    const whole = LATIN.test(text) ? lookup(text) : undefined
    // The sentence goes in the first slot and the rest are emptied, so sibling positions never shift.
    if (whole !== undefined) for (let k = i; k < j; k++) put(k, k === i ? whole : null)
    else for (let k = i; k < j; k++) if (typeof kids[k] === 'string') put(k, t(kids[k]))
    i = j - 1
  }
  return out
}

let words: string | undefined
/** Fetched the first time Hindi or Marathi is chosen, so English never pays for it. */
async function phrases() {
  if (words) return words
  const r = await fetch('/i18n/dict.txt')
  if (!r.ok) throw new Error('The language could not be loaded. Check the connection and try again.')
  return (words = await r.text())
}
const load = async (lang: Lang) => {
  if (lang === 'en') { current = 'en'; missing.clear() } else build(await phrases(), lang)
  document.documentElement.lang = lang
  useLang.setState({ lang })
}
export async function setLang(lang: Lang) {
  await load(lang)
  localStorage.setItem('hms-lang', lang)
}
/** The saved choice, or the language of the phone or computer the first time. */
export function initLang() {
  const saved = localStorage.getItem('hms-lang') ?? navigator.language.slice(0, 2)
  return load(saved === 'hi' || saved === 'mr' ? saved : 'en').catch(() => undefined)
}
if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') Object.assign(window, { __missing: missing })
