import clsx from 'clsx'
import { LANGS, setLang, useLang } from '../i18n'
import { attemptAsync } from './kit'

/** English, Hindi and Marathi, each written in its own script so anyone can find theirs. */
export function LangSwitch({ full, onDark }: { full?: boolean; onDark?: boolean }) {
  const { lang } = useLang()
  return (
    <div role="radiogroup" aria-label="Language" className={clsx('no-print inline-flex shrink-0 rounded-xl p-1', onDark ? 'bg-white/12' : 'bg-sunk')}>
      {LANGS.map(([k, name, short]) => <button key={k} type="button" role="radio" aria-checked={lang === k} aria-label={name} translate="no" lang={k} onClick={() => void attemptAsync(() => setLang(k))}
        className={clsx('h-8 min-w-9 rounded-lg px-2 text-[14px] font-semibold transition-colors', full && 'px-3', lang === k ? 'bg-surface text-brand shadow-sm' : onDark ? 'text-white/85 hover:text-white' : 'text-mute hover:text-ink')}>{full ? name : short}</button>)}
    </div>
  )
}
