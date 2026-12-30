/** @jsxImportSource react */
const Bar = ({ className }: { className: string }) => <div className={`animate-pulse rounded-xl bg-sunk ${className}`} />

/** Sent by the server while the browser opens its saved data. Same frame as the real page, so nothing jumps. */
export function ShellSkeleton() {
  return (
    <div className="flex h-dvh" aria-busy="true" aria-label="Loading">
      <aside className="hidden w-62 shrink-0 flex-col gap-3 border-r border-line bg-surface p-4 lg:flex"><Bar className="mb-3 h-9 w-40" />{Array.from({ length: 11 }, (_, i) => <Bar key={i} className="h-8" />)}</aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-line bg-surface px-3 md:px-6"><Bar className="h-6 w-44" /><Bar className="h-10 w-32" /></header>
        <main className="min-h-0 flex-1 space-y-5 p-4 md:p-6"><Bar className="h-8 w-48" /><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Bar key={i} className="h-24" />)}</div><Bar className="h-72" /></main>
      </div>
    </div>
  )
}
export const PageSkeleton = () => <div className="mx-auto max-w-xl space-y-4 p-5" aria-busy="true" aria-label="Loading"><Bar className="h-28" /><Bar className="h-12" /><Bar className="h-64" /></div>
