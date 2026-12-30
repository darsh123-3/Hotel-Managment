import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { MenuItem } from '../types'
import { t as tr } from '../i18n'
import { uid } from '../lib/util'
import { useStore } from '../store'
import { attempt, Button, Check, Field, Input, Modal, Num, Select, Suggest } from '../ui/kit'

export const newDish = (cat = 'Main course', name = ''): MenuItem => ({ id: uid(), name, cat, price: 0, veg: true, station: 'Kitchen', active: true })
/** Adds or changes one dish. The same form opens from the Restaurant and from Settings. */
export function DishForm({ dish, onClose, onSaved }: { dish: MenuItem; onClose: () => void; onSaved?: (id: string) => void }) {
  const s = useStore(), [v, set] = useState(dish), up = (p: Partial<MenuItem>) => set((x) => ({ ...x, ...p }))
  const old = s.menu.some((x) => x.id === dish.id), recipe = v.recipe ?? []
  const line = (i: number, p: object) => up({ recipe: recipe.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  return (
    <Modal title={old ? 'Edit menu item' : 'Add menu item'} onClose={onClose} footer={<>{old && <Button kind="danger" icon={Trash2} className="mr-auto" onClick={() => { if (attempt(() => { s.removeFrom('menu', v.id); return true }, 'Deleted')) onClose() }}>Delete</Button>}<Button kind="primary" onClick={() => { if (attempt(() => { s.saveDish(v); return true }, 'Menu item saved')) { onSaved?.(v.id); onClose() } }}>Save</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Dish" className="col-span-2"><Input value={v.name} onChange={(e) => up({ name: e.target.value })} /></Field>
        <Field label="Section"><Suggest value={v.cat} onChange={(cat) => up({ cat })} options={[...new Set(s.menu.map((m) => m.cat))]} /></Field>
        <Field label="Price before GST"><Num value={v.price} onChange={(price) => up({ price })} /></Field>
        {s.outlets.length > 1 && s.outlets.map((o) => <Field key={o.id} label={`Price at ${o.name}`} hint="0 uses the usual price"><Num value={v.prices?.[o.id] ?? 0} onChange={(n) => up({ prices: { ...v.prices, [o.id]: n } })} /></Field>)}
        <Field label="Prepared at"><Select value={v.station} onChange={(e) => up({ station: e as MenuItem['station'] })} options={['Kitchen', 'Bar']} /></Field>
        <div className="self-end"><Check label="Vegetarian" checked={v.veg} onChange={(veg) => up({ veg })} /><Check label="On the menu" checked={v.active} onChange={(active) => up({ active })} /></div>
        <div className="col-span-2"><div className="mb-1 text-[14px] font-medium text-mute">Stock used per plate</div>
          {recipe.map((r, i) => <div key={i} className="mb-2 flex gap-2"><Select aria-label="Stock item" value={r.stockId} onChange={(stockId) => line(i, { stockId })} options={s.stock.map((x): [string, string] => [x.id, `${tr(x.name)} (${tr(x.unit)})`])} /><Num aria-label="Quantity" className="!w-24" value={r.qty} onChange={(qty) => line(i, { qty })} /><Button kind="ghost" icon={Trash2} aria-label="Remove" onClick={() => up({ recipe: recipe.filter((_, j) => j !== i) })} /></div>)}
          <Button small icon={Plus} disabled={!s.stock.length} onClick={() => up({ recipe: [...recipe, { stockId: s.stock.find((x) => x.sections.includes(v.station))?.id ?? s.stock[0].id, qty: 0.1 }] })}>Add ingredient</Button></div>
      </div>
    </Modal>
  )
}
