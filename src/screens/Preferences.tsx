import clsx from 'clsx'
import { Check, Moon, Sun } from 'lucide-react'
import { LANGS, setLang, useLang } from '../i18n'
import { attemptAsync, Card } from '../ui/kit'
import { useTheme, type Theme } from '../ui/theme'
import { NoticeOptions } from '../ui/Notices'
import { me } from '../store'

const HELLO = { en: 'Welcome', hi: 'नमस्ते', mr: 'नमस्कार' }
const pick = (on: boolean) => clsx('flex items-center gap-3 rounded-2xl border p-4 text-left transition-colors', on ? 'border-brand bg-brand-soft/60 ring-1 ring-brand' : 'border-line hover:bg-sunk/70')
/** Language and light or dark, for the person on this computer. */
export function Preferences() {
  const { lang } = useLang(), theme = useTheme((s) => s.theme), set = useTheme((s) => s.set)
  const id = me()?.id
  return (
    <div className="grid max-w-3xl gap-5">
      <Card title="Language"><p className="-mt-1 mb-4 text-mute">Changes every screen on this computer. Bills and messages to guests stay in English.</p>
        <div role="radiogroup" aria-label="Language" className="grid gap-3 sm:grid-cols-3">{LANGS.map(([k, name]) => <button key={k} type="button" role="radio" aria-checked={lang === k} translate="no" lang={k} onClick={() => void attemptAsync(() => setLang(k))} className={pick(lang === k)}><span className="flex-1"><span className="block text-lg font-semibold">{name}</span><span className="block text-mute">{HELLO[k]}</span></span>{lang === k && <Check size={19} className="text-brand" aria-hidden />}</button>)}</div></Card>
      <Card title="Colours"><div role="radiogroup" aria-label="Colours" className="grid gap-3 sm:grid-cols-2">{([['light', 'Light', Sun], ['dark', 'Dark', Moon]] as [Theme, string, typeof Sun][]).map(([k, l, I]) => <button key={k} type="button" role="radio" aria-checked={theme === k} onClick={() => set(k)} className={pick(theme === k)}><I size={20} className="text-mute" aria-hidden /><span className="flex-1 font-medium">{l}</span>{theme === k && <Check size={19} className="text-brand" aria-hidden />}</button>)}</div></Card>
      {id && <Card title="Notifications"><NoticeOptions userId={id} /></Card>}
    </div>
  )
}
