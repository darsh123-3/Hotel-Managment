import clsx from 'clsx'
import { HUES, soft } from './kit'

/** Initials on a colour that always stays with the same person. */
export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const n = [...name].reduce((t, c) => t + c.charCodeAt(0), 0)
  return <span aria-hidden translate="no" style={{ width: size, height: size, fontSize: size * 0.38 }} className={clsx('flex shrink-0 items-center justify-center rounded-full font-semibold', soft[HUES[n % HUES.length]], className)}>{name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')}</span>
}
