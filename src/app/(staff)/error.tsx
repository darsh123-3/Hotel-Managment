'use client'
import { useEffect } from 'react'
import { Button } from '@/ui/kit'

/** One broken screen must not take down the desk: the menu stays and the rest keeps working. */
export default function ScreenError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error(error), [error])
  return <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"><h1 className="text-xl font-semibold">This screen could not be shown</h1><p className="max-w-sm text-mute">Your saved data is safe. Try again, or open another screen from the menu.</p><Button kind="primary" onClick={reset}>Try again</Button></div>
}
