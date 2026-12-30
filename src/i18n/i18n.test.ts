import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { build, t, tChildren } from './index'

const dict = readFileSync(new URL('../../public/i18n/dict.txt', import.meta.url), 'utf8')
const rows = dict.split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.split('|'))
const slots = (s: string) => (s.match(/\{[a-z]\}/g) ?? []).sort().join()

describe('dictionary', () => {
  it('has English, Hindi and Marathi on every line', () => { for (const r of rows) { expect(r, r[0]).toHaveLength(3); expect(r.every(Boolean), r[0]).toBe(true) } })
  it('has no phrase twice', () => { const en = rows.map((r) => r[0]); expect(en.filter((x, i) => en.indexOf(x) !== i)).toEqual([]) })
  it('keeps every number, date and name in each translation', () => { for (const [en, hi, mr] of rows) { expect(slots(hi), en).toBe(slots(en)); expect(slots(mr), en).toBe(slots(en)) } })
})
describe('Marathi', () => {
  beforeEach(() => build(dict, 'mr'))
  it('translates phrases, dates and numbers in the right order', () => {
    expect(t('Rooms')).toBe('खोल्या')
    expect(t('16 of 23 rooms')).toBe('23 पैकी 16 खोल्या')
    expect(t('26 Dec to 28 Dec')).toBe('26 डिसेंबर ते 28 डिसेंबर')
    expect(t('Saturday, 26 December')).toBe('शनिवार, 26 डिसेंबर')
  })
  it('translates each part of a list on its own', () => expect(t('at 19:00, Booking.com, room not clean')).toBe('19:00 वाजता, Booking.com, खोली साफ नाही'))
  it('leaves names alone', () => expect(t('Kavya Nair')).toBe('Kavya Nair'))
  it('joins split text into one sentence without moving its neighbours', () => {
    const el = { type: 'b' }
    expect(tChildren(['Floor ', 2, el])).toEqual(['मजला 2', null, el])
    expect(tChildren([null, ['Take me there', el]])).toEqual([null, ['तिथे घेऊन चला', el]])
  })
})
