/** React's own JSX functions, with page text passed through the translator. Set up by `jsxImportSource` in tsconfig.json. */
import type { ElementType, Key } from 'react'
import * as R from 'react/jsx-runtime'
import { t, tChildren, useLang } from './index'

export { Fragment } from 'react/jsx-runtime'
export type { JSX } from 'react/jsx-runtime'

type Props = Record<string, unknown>
const ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'label', 'data-label']
const RAW = new Set(['script', 'style', 'textarea', 'code', 'kbd'])
export function localise(type: unknown, props: Props): Props {
  // Next.js links are library components that draw their own <a>, so their text has to be handled here.
  const drawn = typeof type === 'string' || type === R.Fragment || 'href' in props
  if (useLang.getState().lang === 'en' || !drawn || props.translate === 'no' || RAW.has(type as string)) return props
  let p = props
  const kids = tChildren(props.children)
  if (kids !== props.children) p = { ...p, children: kids }
  for (const a of ATTRS) if (typeof props[a] === 'string') { const v = t(props[a] as string); if (v !== props[a]) p = { ...p, [a]: v } }
  return p
}
export const jsx = (type: ElementType, props: Props, key?: Key) => R.jsx(type, localise(type, props), key)
export const jsxs = (type: ElementType, props: Props, key?: Key) => R.jsxs(type, localise(type, props), key)
