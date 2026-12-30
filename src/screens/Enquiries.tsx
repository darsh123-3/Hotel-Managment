'use client'
import { MessageCircle, Plus } from 'lucide-react'
import { useState } from 'react'
import { useLang } from '../i18n'
import type { Enquiry } from '../types'
import { waLink } from '../lib/receipts'
import { fmtDate, inr, sum, uid } from '../lib/util'
import { me, useStore } from '../store'
import { attempt, Badge, Button, Field, Input, Modal, Num, Page, Select } from '../ui/kit'
import { DateInput } from '../ui/picker'

const COL: [Enquiry['stage'], string][] = [['new', 'New'], ['quoted', 'Price sent'], ['won', 'Won'], ['lost', 'Lost']]
const TINT = { new: 'bg-violet-soft text-violet', quoted: 'bg-amber-soft text-amber', won: 'bg-green-soft text-green', lost: 'bg-sunk text-mute' }
export default function Enquiries() {
  useLang()
  const s = useStore()
  const [e, setE] = useState<Enquiry | null>(null)
  const bd = s.businessDate
  const late = s.enquiries.filter((x) => ['new', 'quoted'].includes(x.stage) && x.followUp <= bd).length
  return (
    <Page title="Enquiries" sub={late ? `${late} to call back today` : 'No calls pending today'} actions={<Button kind="primary" icon={Plus} onClick={() => setE({ id: uid(), name: '', phone: '', need: '', value: 0, stage: 'new', followUp: bd, owner: me()?.name ?? '', notes: '', createdAt: Date.now() })}>Add enquiry</Button>}>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{COL.map(([k, l]) => { const list = s.enquiries.filter((x) => x.stage === k).sort((a, b) => a.followUp.localeCompare(b.followUp)); return (
        <section key={k} className="rounded-xl bg-sunk/60 p-3"><h2 className={`mb-3 flex justify-between rounded-lg px-3 py-2 font-semibold ${TINT[k]}`}>{l}<span className="num font-sans font-medium">{inr(sum(list, (x) => x.value))}</span></h2>
          <ul className="space-y-2.5">{list.map((x) => <li key={x.id} className="rounded-xl border border-line bg-surface p-3"><button className="block w-full text-left" onClick={() => setE(x)}><span className="font-medium">{x.name}</span><span className="block text-mute">{x.need}</span></button><div className="mt-2.5 flex items-center gap-2"><div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5"><span className="num font-semibold">{inr(x.value)}</span>{(k === 'new' || k === 'quoted') && <Badge tone={x.followUp < bd ? 'bad' : x.followUp === bd ? 'warn' : 'mute'}>Call {x.followUp === bd ? 'today' : fmtDate(x.followUp)}</Badge>}</div><Button small kind="ghost" icon={MessageCircle} aria-label={`WhatsApp ${x.name}`} disabled={!x.phone} onClick={() => open(waLink(x.phone, `Hello ${x.name}, thank you for contacting ${s.settings.property.name}. About your enquiry: ${x.need}. `), '_blank', 'noopener')} /></div></li>)}</ul>{!list.length && <p className="py-6 text-center text-mute">None</p>}</section>) })}</div>
      {e && <Modal title={e.name || 'New enquiry'} onClose={() => setE(null)} footer={<Button kind="primary" onClick={() => { if (attempt(() => { s.saveEnquiry(e); return true }, 'Enquiry saved')) setE(null) }}>Save enquiry</Button>}><div className="grid grid-cols-2 gap-3"><Field label="Name"><Input value={e.name} onChange={(v) => setE({ ...e, name: v.target.value })} /></Field><Field label="Phone"><Input value={e.phone} onChange={(v) => setE({ ...e, phone: v.target.value })} /></Field><Field label="What they need" className="col-span-2"><Input value={e.need} onChange={(v) => setE({ ...e, need: v.target.value })} /></Field><Field label="Expected value"><Num value={e.value} onChange={(value) => setE({ ...e, value })} /></Field><Field label="Call back on"><DateInput value={e.followUp} onChange={(v) => v && setE({ ...e, followUp: v })} /></Field><Field label="Stage"><Select value={e.stage} onChange={(v) => setE({ ...e, stage: v as Enquiry['stage'] })} options={COL} /></Field><Field label="Handled by"><Select value={e.owner} onChange={(v) => setE({ ...e, owner: v })} options={s.staff.filter((x) => x.active).map((x) => x.name)} /></Field><Field label="Notes" className="col-span-2"><textarea className="field" rows={3} value={e.notes} onChange={(v) => setE({ ...e, notes: v.target.value })} /></Field></div></Modal>}
    </Page>
  )
}
