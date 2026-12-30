/** @jsxImportSource react */
import { ImageResponse } from 'next/og'
import { hotelProfile } from '@/server/hotel'

export const alt = 'Book your stay', size = { width: 1200, height: 630 }, contentType = 'image/png'
/** The picture shown when the booking link is shared on WhatsApp or social media. */
export default async function Image() {
  const { property: p, roomTypes } = await hotelProfile()
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 80, background: '#d8eff3', color: '#0b2b43' }}>
      <div style={{ display: 'flex', fontSize: 34, color: '#0a6b80' }}>Book direct, pay at the hotel</div>
      <div style={{ display: 'flex', flexDirection: 'column' }}><div style={{ display: 'flex', fontSize: 104, fontWeight: 700 }}>{p.name}</div><div style={{ display: 'flex', fontSize: 40, marginTop: 12 }}>{`${p.address}, ${p.city}`}</div></div>
      <div style={{ display: 'flex', fontSize: 34 }}>{`Rooms from Rs ${Math.min(...roomTypes.map((t) => t.rate)).toLocaleString('en-IN')} a night`}</div>
    </div>, size)
}
