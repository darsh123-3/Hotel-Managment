import type { ElementType, Key } from 'react'
import { jsxDEV as dev } from 'react/jsx-dev-runtime'
import { localise } from './jsx-runtime'

export { Fragment } from 'react/jsx-runtime'
export type { JSX } from 'react/jsx-runtime'
export const jsxDEV = (type: ElementType, props: Record<string, unknown>, key: Key | undefined, many: boolean, source?: Parameters<typeof dev>[4], self?: unknown) => dev(type, localise(type, props), key, many, source, self)
