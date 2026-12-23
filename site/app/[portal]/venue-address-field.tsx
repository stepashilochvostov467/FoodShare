'use client';

import { useId, useRef, useState } from 'react';
import { MapPin, Search } from 'lucide-react';

type Choice = { id: string; label: string; lat: number; lon: number };
type Venue = { address: string; lat: number | null; lon: number | null };

export default function VenueAddressField({ venue }: { venue?: Venue | null }) {
  const inputId = useId();
  const [value, setValue] = useState(venue?.address ?? '');
  const [selected, setSelected] = useState<Choice | null>(null);
  const [results, setResults] = useState<Choice[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const version = useRef(0);
  const existing = value === venue?.address && venue.lat != null && venue.lon != null ? venue : null;
  const point = selected ?? existing;

  async function search() {
    if (loading || value.trim().length < 4) return;
    const request = ++version.current;
    setLoading(true);
    setResults([]);
    setMessage('');
    try {
      const response = await fetch('/api/cabinet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'venueSearch', query: value }),
      });
      const answer = await response.json();
      if (request !== version.current) return;
      if (!response.ok) throw Error(answer.error ?? 'Не удалось найти адрес');
      setResults(answer);
      if (!answer.length) setMessage('Дом не найден. Проверьте улицу и номер, например «Ленина, 80».');
    } catch (error) {
      if (request === version.current) setMessage(error instanceof Error ? error.message : 'Не удалось найти адрес');
    } finally {
      if (request === version.current) setLoading(false);
    }
  }

  return <div className="venue-address-field">
    <label htmlFor={inputId}>Адрес в Кирове</label>
    <div className="venue-address-search">
      <input id={inputId} name="address" required maxLength={160} value={value}
        placeholder="Например, Ленина, 80" autoComplete="off"
        onChange={event => {
          version.current++;
          setValue(event.target.value);
          setSelected(null);
          setResults([]);
          setMessage('');
          setLoading(false);
        }}
        onKeyDown={event => {
          if (event.key === 'Enter' && !point) {
            event.preventDefault();
            void search();
          }
        }}/>
      <button type="button" className="secondary" disabled={loading || value.trim().length < 4} onClick={search}>
        <Search size={16}/> {loading ? 'Ищем…' : 'Найти адрес'}
      </button>
    </div>
    <input type="hidden" name="addressId" value={selected?.id ?? ''}/>
    {results.length > 0 && <div className="venue-address-results">
      <p>Выберите дом из списка</p>
      {results.map(choice => <button key={choice.id} type="button" className="secondary" onClick={() => {
        setSelected(choice);
        setValue(choice.label);
        setResults([]);
      }}><MapPin size={16}/>{choice.label}</button>)}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">Данные © OpenStreetMap</a>
    </div>}
    {message && <p role="status">{message}</p>}
    {point?.lat != null && point.lon != null && <p className="venue-address-confirmed">
      <a className="catalog-link" href={'https://yandex.ru/maps/?pt=' + point.lon + ',' + point.lat + '&z=17&l=map'}
        target="_blank" rel="noopener noreferrer"><MapPin size={16}/>Проверить точку на Яндекс Картах</a>
    </p>}
  </div>;
}
