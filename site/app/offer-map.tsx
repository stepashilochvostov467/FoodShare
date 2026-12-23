'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, MapPin } from 'lucide-react';

export const kirov = [58.6036, 49.668] as const;
type Point = { id: number; title: string; venue: string; price: number; quantity: number; lat: number; lon: number };
type Stop = { lat: number; lon: number; venue: string; offers: Point[] };
type Coordinates = [number, number];
type YandexMap = {
  geoObjects: { add: (marker: unknown) => void; removeAll: () => void };
  setCenter: (center: Coordinates, zoom: number) => void;
  setBounds: (bounds: [Coordinates, Coordinates], options: { checkZoomRange: boolean; zoomMargin: number }) => void;
  destroy: () => void;
};
type YandexMarker = { events: { add: (event: 'click', handler: () => void) => void } };
type Yandex = {
  ready: (callback: () => void, failure?: () => void) => void;
  Map: new (box: HTMLElement, state: { center: Coordinates; zoom: number; controls: string[] }) => YandexMap;
  Placemark: new (coords: Coordinates, props: { iconContent: string; hintContent: string }, options: { preset: string; openBalloonOnClick: boolean }) => YandexMarker;
};

const formatPrice = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 2 });
let apiPromise: Promise<Yandex> | undefined;

function getYandexMap(key: string) {
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const url = new URL('https://api-maps.yandex.ru/2.1/');
      url.search = new URLSearchParams({ apikey: key, lang: 'ru_RU' }).toString();
      const script = document.createElement('script');
      script.src = url.toString();
      script.async = true;
      const timeout = window.setTimeout(reject, 12000);
      script.onerror = () => { window.clearTimeout(timeout); reject(); };
      script.onload = () => {
        const api = (window as Window & { ymaps?: Yandex }).ymaps;
        if (!api) { window.clearTimeout(timeout); reject(); return; }
        api.ready(() => { window.clearTimeout(timeout); resolve(api); }, () => {
          window.clearTimeout(timeout); reject();
        });
      };
      document.head.appendChild(script);
    });
  }
  return apiPromise;
}

function yandexLink(stops: Stop[]) {
  const url = new URL('https://yandex.ru/maps/');
  const [lat, lon] = stops.length === 1 ? [stops[0].lat, stops[0].lon] : kirov;
  url.searchParams.set('ll', lon + ',' + lat);
  if (stops.length) url.searchParams.set('pt', stops.map(stop => stop.lon + ',' + stop.lat).join('~'));
  url.searchParams.set('z', stops.length === 1 ? '16' : '12');
  url.searchParams.set('l', 'map');
  return url.toString();
}

export default function OfferMap({ points, apiKey, onOpenOffer }: { points: Point[]; apiKey?: string; onOpenOffer: (id: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const selectedPanel = useRef<HTMLDivElement>(null);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  const instance = useRef<YandexMap | null>(null);
  const [api, setApi] = useState<Yandex | null>(null);
  const [failed, setFailed] = useState(false);
  const stops = useMemo(() => {
    const grouped = new Map<string, Stop>();
    for (const point of points) {
      const location = point.lat + ',' + point.lon;
      const existing = grouped.get(location);
      if (existing) existing.offers.push(point);
      else grouped.set(location, { lat: point.lat, lon: point.lon, venue: point.venue, offers: [point] });
    }
    return [...grouped.values()];
  }, [points]);

  useEffect(() => {
    if (!apiKey) return;
    let cancelled = false;
    void getYandexMap(apiKey).then(ymaps => {
      if (!cancelled && box.current) {
        instance.current = new ymaps.Map(box.current, { center: [...kirov], zoom: 13, controls: ['zoomControl'] });
        setApi(ymaps);
      }
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; instance.current?.destroy(); instance.current = null; };
  }, [apiKey]);

  useEffect(() => {
    const map = instance.current;
    if (!api || !map) return;
    map.geoObjects.removeAll();
    for (const stop of stops) {
      const iconContent = stop.offers.length === 1 ? formatPrice.format(stop.offers[0].price / 100) : String(stop.offers.length) + ' бокса';
      const marker = new api.Placemark([stop.lat, stop.lon],
        { iconContent, hintContent: 'Показать предложения' },
        { preset: 'islands#darkGreenStretchyIcon', openBalloonOnClick: false },
      );
      marker.events.add('click', () => selectStop(stop));
      map.geoObjects.add(marker);
    }
    if (stops.length < 2) {
      map.setCenter(stops.length ? [stops[0].lat, stops[0].lon] : [...kirov], stops.length ? 15 : 13);
    } else {
      map.setBounds([
        [Math.min(...stops.map(stop => stop.lat)), Math.min(...stops.map(stop => stop.lon))],
        [Math.max(...stops.map(stop => stop.lat)), Math.max(...stops.map(stop => stop.lon))],
      ], { checkZoomRange: true, zoomMargin: 30 });
    }
  }, [api, stops]);

  function location(stop: Stop) {
    return stop.lat + ',' + stop.lon;
  }

  function selectStop(stop: Stop) {
    setSelectedLocation(location(stop));
    window.requestAnimationFrame(() => selectedPanel.current?.scrollIntoView({ block: 'nearest' }));
  }

  const selected = stops.find(stop => location(stop) === selectedLocation);

  return <section className="yandex-panel" aria-label="Яндекс Карты">
    <div className="yandex-panel-heading"><h2><MapPin size={20}/> Точки самовывоза</h2>
      <a className="secondary" href={yandexLink(stops)} target="_blank" rel="noopener noreferrer">Открыть в Яндекс Картах <ArrowUpRight size={16}/></a>
    </div>
    {apiKey && !failed && <div ref={box} className="offer-map" aria-label="Интерактивная карта самовывоза"/>}
    {failed && <p>Карта не загрузилась. Предложения доступны в списке ниже.</p>}
    {!stops.length && <p>У подходящих предложений пока нет координат.</p>}
    {selected && <div className="map-selection" ref={selectedPanel} aria-live="polite">
      <h3>{selected.venue}</h3>
      {selected.offers.map(offer => <div key={offer.id} className="map-box">
        <div><strong>{offer.title}</strong><p>{formatPrice.format(offer.price / 100)} · Осталось: {offer.quantity}</p></div>
        <button className="secondary" onClick={() => onOpenOffer(offer.id)}>Подробнее</button>
      </div>)}
    </div>}
    {stops.map(stop => <div className="map-stop" key={location(stop)}>
      <button className="map-stop-choice" aria-pressed={selectedLocation === location(stop)} onClick={() => selectStop(stop)}>
        <MapPin size={16}/><strong>{stop.venue}</strong>
      </button>
    </div>)}
  </section>;
}
