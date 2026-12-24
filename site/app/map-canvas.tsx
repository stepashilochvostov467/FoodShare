'use client';

import { useEffect, useRef, useState } from 'react';

export const kirov = [58.6036, 49.668] as const;
export type MapLocation = { id: number; name: string; lat: number; lon: number };
type Coordinates = [number, number];
type Bounds = [Coordinates, Coordinates];
type MapView = { focus: (point: MapLocation) => void; destroy: () => void };
type YandexMap = {
  geoObjects: { add: (marker: unknown) => void };
  setCenter: (center: Coordinates, zoom: number) => void;
  setBounds: (bounds: Bounds, options: { checkZoomRange: boolean; zoomMargin: number }) => void;
  destroy: () => void;
};
type Yandex = {
  ready: (callback: () => void, failure?: () => void) => void;
  Map: new (box: HTMLElement, state: { center: Coordinates; zoom: number; controls: string[] }, options: { suppressMapOpenBlock: boolean }) => YandexMap;
  Placemark: new (coords: Coordinates, props: object, options: object) => { events: { add: (event: string, handler: () => void) => void } };
};

let apiPromise: Promise<Yandex> | undefined;

function getYandexMap(key: string) {
  if (!apiPromise) {
    apiPromise = new Promise<Yandex>((resolve, reject) => {
      const url = new URL('https://api-maps.yandex.ru/2.1/');
      url.search = new URLSearchParams({ apikey: key, lang: 'ru_RU' }).toString();
      const script = document.createElement('script');
      script.src = url.toString();
      script.async = true;
      const timeout = window.setTimeout(fail, 7000);
      function fail() {
        window.clearTimeout(timeout);
        script.remove();
        reject(new Error('Яндекс Карты недоступны'));
      }
      script.onerror = fail;
      script.onload = () => {
        const api = (window as Window & { ymaps?: Yandex }).ymaps;
        if (!api) return fail();
        api.ready(() => { window.clearTimeout(timeout); resolve(api); }, fail);
      };
      document.head.appendChild(script);
    }).catch(error => {
      apiPromise = undefined;
      throw error;
    });
  }
  return apiPromise;
}

function coordinates(point: MapLocation): Coordinates {
  return [point.lat, point.lon];
}

function locationBounds(points: MapLocation[]): Bounds {
  const latitudes = points.map(point => point.lat);
  const longitudes = points.map(point => point.lon);
  return [
    [Math.min(...latitudes), Math.min(...longitudes)],
    [Math.max(...latitudes), Math.max(...longitudes)],
  ];
}

function yandexUrl(locations: MapLocation[]) {
  const center = locations.length === 1 ? coordinates(locations[0]) : kirov;
  const params = new URLSearchParams({ ll: center[1] + ',' + center[0], z: locations.length === 1 ? '16' : '12' });
  if (locations.length) params.set('pt', locations.map(point => point.lon + ',' + point.lat).join('~'));
  return 'https://yandex.ru/maps/?' + params.toString();
}

export default function MapCanvas({ locations, apiKey, selectedId, onSelect }: {
  locations: MapLocation[];
  apiKey?: string;
  selectedId?: number | null;
  onSelect?: (id: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<MapView | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = box.current;
    if (!container || !apiKey) return;
    const key = apiKey;
    let active = true;
    let current: MapView | undefined;
    const center = locations.length === 1 ? coordinates(locations[0]) : [...kirov] as Coordinates;
    const zoom = locations.length === 1 ? 16 : 13;

    async function start(element: HTMLDivElement) {
      const api = await getYandexMap(key);
      if (!active) return;
      const map = new api.Map(element, { center, zoom, controls: ['zoomControl'] }, { suppressMapOpenBlock: true });
      current = { focus: point => map.setCenter(coordinates(point), 16), destroy: () => map.destroy() };
      for (const point of locations) {
        const marker = new api.Placemark(coordinates(point), {}, { preset: 'islands#darkGreenIcon', openBalloonOnClick: false });
        marker.events.add('click', () => onSelect?.(point.id));
        map.geoObjects.add(marker);
      }
      if (locations.length > 1) map.setBounds(locationBounds(locations), { checkZoomRange: true, zoomMargin: 35 });
      setView(current);
    }

    setFailed(false);
    setView(null);
    void start(container).catch(() => {
      if (!active) return;
      current?.destroy();
      current = undefined;
      setFailed(true);
    });
    return () => { active = false; current?.destroy(); };
  }, [apiKey, locations, onSelect]);

  useEffect(() => {
    const point = locations.find(location => location.id === selectedId);
    if (point) view?.focus(point);
  }, [locations, selectedId, view]);

  return <div className="map-canvas">
    {apiKey && !failed && <div ref={box} className="offer-map" aria-label="Яндекс Карты"/>}
    {apiKey && !view && !failed && <p role="status">Загружаем Яндекс Карты…</p>}
    {(!apiKey || failed) && <a className="secondary" href={yandexUrl(locations)} target="_blank" rel="noopener noreferrer">Открыть в Яндекс Картах</a>}
  </div>;
}
