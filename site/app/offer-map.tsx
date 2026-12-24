'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';
import MapCanvas, { type MapLocation } from './map-canvas';

export type MapVenue = MapLocation & { address: string; description: string };
export type MapOffer = { id: number; venueId: number; title: string; price: number; quantity: number };
const formatPrice = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });

export default function OfferMap({ venues, offers, apiKey, onOpenOffer }: {
  venues: MapVenue[];
  offers: MapOffer[];
  apiKey?: string;
  onOpenOffer: (id: number) => void;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = venues.find(venue => venue.id === selectedId);
  const selectedOffers = offers.filter(offer => offer.venueId === selectedId);

  return <section className="venue-map-panel" aria-label="Карта заведений">
    <h2><MapPin size={20}/> Заведения на карте</h2>
    {!venues.length && <p>Пока нет заведений с адресом на карте.</p>}
    <div className="venue-map-layout">
      <MapCanvas locations={venues} apiKey={apiKey} selectedId={selectedId} onSelect={setSelectedId}/>
      {venues.length > 0 && <div className="venue-map-sidebar">
        <div className="map-selection" aria-live="polite">
          {selected ? <>
            <h3>{selected.name}</h3>
            <p>{selected.address}</p>
            {selected.description && <p>{selected.description}</p>}
            {!selectedOffers.length && <p>По текущим фильтрам доступных боксов здесь нет.</p>}
            {selectedOffers.map(offer => <div key={offer.id} className="map-box">
              <div><strong>{offer.title}</strong><p>{formatPrice.format(offer.price / 100)} · Осталось: {offer.quantity}</p></div>
              <button type="button" className="secondary" onClick={() => onOpenOffer(offer.id)}>Подробнее</button>
            </div>)}
          </> : <p>Выберите заведение, чтобы увидеть его адрес и боксы.</p>}
        </div>
        <ul className="venue-map-list" aria-label="Заведения">
          {venues.map(venue => <li key={venue.id}>
            <button type="button" className="map-stop-choice" aria-pressed={selectedId === venue.id} onClick={() => setSelectedId(venue.id)}>
              <MapPin size={16}/> <span><strong>{venue.name}</strong><small>{venue.address}</small></span>
            </button>
          </li>)}
        </ul>
      </div>}
    </div>
  </section>;
}
