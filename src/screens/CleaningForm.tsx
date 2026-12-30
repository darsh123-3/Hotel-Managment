import { useState } from 'react'
import type { Room } from '../types'
import { useStore } from '../store'
import { attempt, Button, Chips, Field, Modal } from '../ui/kit'

/** Says exactly what to clean in a room. Housekeeping sees it as a tick-off list. */
export function CleaningForm({ room, onClose }: { room: Room; onClose: () => void }) {
  const s = useStore(), { cleanFull, cleanDaily } = s.settings.lists
  const staying = s.stays.some((x) => x.roomId === room.id && x.status === 'checkedin')
  const usual = staying ? cleanDaily : cleanFull
  const [picked, setPicked] = useState(room.hkTasks?.length ? room.hkTasks.filter((t) => !t.done || room.hk === 'dirty').map((t) => t.name) : usual)
  const [note, setNote] = useState(room.hkNote ?? '')
  const options = [...new Set([...cleanFull, ...cleanDaily, ...picked])]
  const save = () => { if (attempt(() => { s.setHk(room.id, 'dirty', note.trim(), options.filter((o) => picked.includes(o))); return true }, `Room ${room.number}: sent to housekeeping`)) onClose() }
  return (
    <Modal title={`What to clean in room ${room.number}`} onClose={onClose} footer={<><Button onClick={onClose}>Not now</Button><Button kind="primary" disabled={!picked.length && !note.trim()} onClick={save}>Send to housekeeping</Button></>}>
      <div className="mb-3 flex flex-wrap gap-2"><Button small onClick={() => setPicked(cleanFull)}>Full clean</Button><Button small onClick={() => setPicked(cleanDaily)}>Daily clean</Button><Button small kind="ghost" onClick={() => setPicked([])}>Clear all</Button></div>
      <Chips label="What to clean" options={options} value={picked} onChange={setPicked} />
      <Field label="Instructions" className="mt-5"><textarea className="field" rows={3} placeholder="Such as: tea stain on the carpet near the window" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  )
}
