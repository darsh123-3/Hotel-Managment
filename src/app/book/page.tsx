/** @jsxImportSource react */
import { MapPin } from 'lucide-react'
import type { Metadata } from 'next'
import Book from '@/screens/Book'
import { hotelProfile, siteUrl, type HotelProfile } from '@/server/hotel'
import { Ready } from '@/ui/Ready'

export async function generateMetadata(): Promise<Metadata> {
  const { property: p, roomTypes } = await hotelProfile()
  const title = `Book ${p.name}, ${p.city}`, description = `Book direct with ${p.name} in ${p.city}. ${roomTypes.map((t) => t.name).join(', ')} rooms from ₹${Math.min(...roomTypes.map((t) => t.rate)).toLocaleString('en-IN')} a night. No booking fees, pay at the hotel.`
  return { title: { absolute: title }, description, alternates: { canonical: '/book' }, openGraph: { title, description, url: '/book', type: 'website', siteName: p.name, locale: 'en_IN' }, twitter: { card: 'summary_large_image', title, description } }
}

/** What Google shows for the hotel: address, phone, check-in times and room prices. */
const structured = ({ property: p, roomTypes }: HotelProfile) => ({
  '@context': 'https://schema.org', '@type': 'Hotel', name: p.name, url: `${siteUrl}/book`, telephone: p.phone, email: p.email, checkinTime: p.checkInTime, checkoutTime: p.checkOutTime,
  address: { '@type': 'PostalAddress', streetAddress: p.address, addressLocality: p.city, addressCountry: 'IN' },
  priceRange: `₹${Math.min(...roomTypes.map((t) => t.rate))} to ₹${Math.max(...roomTypes.map((t) => t.rate))}`,
  makesOffer: roomTypes.map((t) => ({ '@type': 'Offer', price: t.rate, priceCurrency: 'INR', itemOffered: { '@type': 'HotelRoom', name: `${t.name} room`, occupancy: { '@type': 'QuantitativeValue', maxValue: t.maxAdults }, amenityFeature: t.amenities.map((name) => ({ '@type': 'LocationFeatureSpecification', name, value: true })) } })),
})

/** The whole page as plain HTML from the server. Dates and live availability replace it once the page is ready. */
function Intro({ hotel: { property: p, booking, roomTypes } }: { hotel: HotelProfile }) {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="bg-linear-to-br from-nav via-nav-2 to-[#0a7180] px-5 pt-6 pb-24 text-white"><div className="mx-auto max-w-4xl"><div className="mb-6 h-10" /><h1 className="text-4xl font-semibold md:text-5xl">{p.name}</h1><p className="mt-2 flex items-center gap-2 text-nav-ink"><MapPin size={16} aria-hidden />{p.address}, {p.city}</p><p className="mt-4 max-w-md text-lg">Book directly with us. No booking fees, and you pay at the hotel.</p>{booking.about && <p className="mt-3 max-w-xl text-nav-ink">{booking.about}</p>}</div></header>
      <main className="mx-auto -mt-14 max-w-4xl space-y-3 px-4 pb-16">
        {roomTypes.map((t) => <article key={t.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-surface p-5"><div className="min-w-52 flex-1"><h2 className="text-xl font-semibold">{t.name} room</h2><p className="text-mute">{t.amenities.join(', ')}. Up to {t.maxAdults} adults.</p></div><div className="sm:text-right"><div className="font-display text-2xl font-semibold">₹{t.rate.toLocaleString('en-IN')}</div><div className="text-[14px] text-mute">a night, before GST</div></div></article>)}
        <p className="pt-2 text-mute">{booking.policy} Call {p.phone} or write to {p.email}.</p>
      </main>
    </div>
  )
}
export default async function Page() {
  const hotel = await hotelProfile()
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured(hotel)).replace(/</g, '\\u003c') }} />
    <Ready fallback={<Intro hotel={hotel} />}><Book /></Ready>
  </>
}
