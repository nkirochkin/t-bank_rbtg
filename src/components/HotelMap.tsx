import { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { hotelNightLimit, hotels, rub } from '../data/trip';
import { office, walkTimes, walkingZones, type WalkTime } from '../data/kazan-walk';

type Hotel = (typeof hotels)[number];
const minZoom = 12;
const maxZoom = 19;
const defaultMinutes: WalkTime = 10;
const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export function HotelMap({ markers, selected, onSelect }: {
  markers: Hotel[]; selected: string | null; onSelect: (id: string) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map>(null);
  const frame = useRef<(time: WalkTime) => void>(null);
  const zone = useRef<L.GeoJSON>(null);
  const route = useRef<L.GeoJSON>(null);
  const hotelMarkers = useRef(new Map<string, { marker: L.Marker; button: HTMLButtonElement }>());
  const select = useRef(onSelect);
  const [minutes, setMinutes] = useState<WalkTime>(defaultMinutes);
  const [zoom, setZoom] = useState(15);
  const [tileError, setTileError] = useState(false);

  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const map = L.map(element, {
      minZoom, maxZoom, zoomSnap: .5, zoomControl: false, scrollWheelZoom: false,
      zoomAnimation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    mapRef.current = map;
    map.attributionControl.setPrefix(false);

    let loadedTiles = false;
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution, maxNativeZoom: maxZoom, referrerPolicy: 'strict-origin-when-cross-origin',
    }).on('loading', () => {
      loadedTiles = false;
    }).on('tileload', () => {
      loadedTiles = true;
      setTileError(false);
    }).on('load', () => {
      setTileError(!loadedTiles);
    }).addTo(map);

    zone.current = L.geoJSON(walkingZones[defaultMinutes], {
      interactive: false,
      style: { className: 'walking-zone', color: '#198864', weight: 2, dashArray: '5 5', fillOpacity: .15 },
    }).addTo(map);
    map.createPane('walking-route').style.zIndex = '410';
    route.current = L.geoJSON(undefined, {
      interactive: false, pane: 'walking-route',
      style: { className: 'walking-route', color: '#2769df', weight: 4, opacity: .9 },
    }).addTo(map);

    const image = document.createElement('img');
    image.src = '/icons/office.svg';
    image.alt = '';
    const officeBadge = document.createElement('span');
    officeBadge.className = 'map-office';
    officeBadge.setAttribute('role', 'img');
    officeBadge.setAttribute('aria-label', office.label);
    officeBadge.append(image, 'Офис');
    L.marker(office.position, {
      icon: L.divIcon({ className: 'map-marker', html: officeBadge, iconSize: [68, 32], iconAnchor: [34, 41] }),
      title: office.label, keyboard: false, interactive: false, zIndexOffset: 300,
    }).addTo(map);

    const pins = hotelMarkers.current;
    for (const hotel of hotels) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'map-pin' + (hotel.price > hotelNightLimit ? ' map-pin-over' : '');
      button.textContent = rub(hotel.price);
      button.setAttribute('aria-label', hotel.name + ', ' + rub(hotel.price));
      button.title = hotel.name;
      L.DomEvent.disableClickPropagation(button);
      button.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
      button.addEventListener('click', () => select.current(hotel.id));
      const marker = L.marker(hotel.walk.position, {
        icon: L.divIcon({ className: 'map-marker', html: button, iconSize: [76, 32] }),
        keyboard: false,
      });
      pins.set(hotel.id, { marker, button });
    }

    frame.current = (time) => {
      const bounds = L.geoJSON(walkingZones[time]).getBounds();
      for (const hotel of hotels) bounds.extend(hotel.walk.position);
      map.fitBounds(bounds, { paddingTopLeft: [40, 35], paddingBottomRight: [40, 53], maxZoom: 16, animate: false });
    };
    map.on('zoomend', () => setZoom(map.getZoom()));
    frame.current(defaultMinutes);
    setZoom(map.getZoom());

    const resize = new ResizeObserver(() => map.invalidateSize({ pan: false, debounceMoveend: true }));
    resize.observe(element);
    return () => {
      resize.disconnect();
      tiles.off();
      map.remove();
      pins.clear();
      mapRef.current = null;
      frame.current = null;
      zone.current = null;
      route.current = null;
    };
  }, []);

  useEffect(() => {
    zone.current?.clearLayers().addData(walkingZones[minutes]);
  }, [minutes]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const visibleIds = new Set(markers.map((hotel) => hotel.id));
    for (const [id, { marker, button }] of hotelMarkers.current) {
      const active = selected === id;
      button.setAttribute('aria-pressed', String(active));
      marker.setZIndexOffset(active ? 500 : 0);
      if (visibleIds.has(id)) marker.addTo(map);
      else marker.remove();
    }
    const active = markers.find((hotel) => hotel.id === selected);
    route.current?.clearLayers();
    if (active) route.current?.addData(active.walk.line);
  }, [markers, selected]);

  return <section className="hotel-map" aria-label="Карта отелей рядом с офисом">
    <div ref={surface} className="map-surface" aria-label="Карта Казани. Стрелки перемещают карту, плюс и минус меняют масштаб" />
    <div className="map-controls">
      <button type="button" aria-label="Приблизить карту" disabled={zoom >= maxZoom} onClick={() => mapRef.current?.zoomIn()}>+</button>
      <button type="button" aria-label="Отдалить карту" disabled={zoom <= minZoom} onClick={() => mapRef.current?.zoomOut()}>−</button>
      <button type="button" aria-label="Вернуться к отелям" title="Вернуться к отелям" onClick={() => frame.current?.(minutes)}>
        <img src="/icons/pin.svg" alt="" />
      </button>
    </div>
    {tileError && <p className="map-status" role="status">Подложка карты временно недоступна</p>}
    <label className="map-legend">
      <span className="map-legend-sample" aria-hidden="true" />
      <select aria-label="Время пешком от офиса" value={minutes} onChange={(event) => {
        const time = Number(event.target.value) as WalkTime;
        setMinutes(time);
        frame.current?.(time);
      }}>
        {walkTimes.map((time) => <option value={time} key={time}>{time} минут</option>)}
      </select>
      <span>пешком от офиса</span>
    </label>
  </section>;
}
