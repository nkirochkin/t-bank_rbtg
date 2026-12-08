import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { setWorkerUrl } from 'maplibre-gl';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import '@maplibre/maplibre-gl-leaflet';
import 'leaflet/dist/leaflet.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import { hotelNightLimit, hotels, rub } from '../data/trip';
import { office, tenMinuteZone } from '../data/kazan-walk';
import { kazanMapStyle } from '../data/kazan-style';

type Hotel = (typeof hotels)[number];
setWorkerUrl(mapWorkerUrl);

const minZoom = 12;
const maxZoom = 19;

// The GL layer throttles its redraws; after the map is removed a late call would read a null map.
let glGuarded = false;
function guardGlLayer() {
  if (glGuarded) return;
  glGuarded = true;
  const proto = (L as unknown as { MaplibreGL?: { prototype: Record<string, unknown> } }).MaplibreGL?.prototype;
  if (!proto) return;
  for (const name of ['_update', '_transformGL', '_pinchZoom', '_animateZoom', '_zoomStart', '_zoomEnd', '_transitionEnd', '_resize']) {
    const original = proto[name];
    if (typeof original === 'function') proto[name] = function (this: { _map?: unknown }, ...args: unknown[]) { if (this._map) return original.apply(this, args); };
  }
  // _transitionEnd defers its work to the next frame, so guard that frame too.
  const transitionEnd = proto._transitionEnd;
  if (typeof transitionEnd === 'function') proto._transitionEnd = function (this: { _map?: unknown }, ...args: unknown[]) {
    const util = L.Util as unknown as { requestAnimFrame: (fn: (...a: unknown[]) => void, ctx?: unknown, immediate?: boolean) => number };
    const raf = util.requestAnimFrame;
    util.requestAnimFrame = (fn, ctx, immediate) => raf((...a: unknown[]) => { if (this._map) fn.apply(ctx, a); }, undefined, immediate);
    try { return transitionEnd.apply(this, args); } finally { util.requestAnimFrame = raf; }
  };
}

export function HotelMap({ markers, selected, onSelect, inDialog = false }: {
  markers: Hotel[]; selected: string | null; onSelect: (id: string) => void; inDialog?: boolean;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map>(null);
  const frame = useRef<() => void>(null);
  const route = useRef<L.GeoJSON>(null);
  const hotelMarkers = useRef(new Map<string, { marker: L.Marker; button: HTMLButtonElement }>());
  const select = useRef(onSelect);
  const [zoom, setZoom] = useState(15);
  const [tileError, setTileError] = useState(false);
  const dialogHotel = inDialog ? hotels.find(({ id }) => id === selected) : undefined;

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

    const attribution = '<a href="https://openfreemap.org">OpenFreeMap</a> · '
      + '&copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> · '
      + '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
    map.attributionControl.addAttribution(attribution);

    const walkZone = L.geoJSON(tenMinuteZone, {
      interactive: false,
      style: { className: 'walking-zone', color: '#198864', weight: 2, dashArray: '5 5', fillOpacity: .15 },
    });
    if (!inDialog) walkZone.addTo(map);
    map.createPane('walking-route').style.zIndex = '410';
    route.current = L.geoJSON(undefined, {
      interactive: false, pane: 'walking-route',
      style: { className: 'walking-route', color: '#2769df', weight: 4, opacity: .9, dashArray: inDialog ? '6 6' : undefined },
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

    frame.current = () => {
      if (dialogHotel) {
        const bounds = L.geoJSON(dialogHotel.walk.line).getBounds()
          .extend(office.position).extend(dialogHotel.walk.position);
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 17, animate: false });
        return;
      }
      const bounds = walkZone.getBounds();
      for (const hotel of hotels) bounds.extend(hotel.walk.position);
      map.fitBounds(bounds, { paddingTopLeft: [40, 35], paddingBottomRight: [40, 53], maxZoom: 16, animate: false });
    };
    map.on('zoomend', () => { try { setZoom(map.getZoom()); } catch { /* map already removed */ } });
    frame.current();
    setZoom(map.getZoom());

    if (document.createElement('canvas').getContext('webgl2')) {
      guardGlLayer();
      const base = L.maplibreGL({ style: kazanMapStyle, attributionControl: false });
      base.addTo(map);
      base.getMaplibreMap().on('error', () => setTileError(true));
      base.getMaplibreMap().on('idle', () => setTileError(false));
    } else {
      setTileError(true);
    }

    const resize = new ResizeObserver(() => {
      map.invalidateSize({ pan: false, debounceMoveend: true });
      if (dialogHotel) frame.current?.();
    });
    resize.observe(element);
    return () => {
      resize.disconnect();
      map.off();
      map.remove();
      pins.clear();
      mapRef.current = null;
      frame.current = null;
      route.current = null;
    };
  }, [inDialog, dialogHotel]);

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
  }, [markers, selected, dialogHotel, inDialog]);

  return <section className="hotel-map" aria-label="Карта отелей рядом с офисом">
    <div ref={surface} className="map-surface" aria-label="Карта Казани. Стрелки перемещают карту, плюс и минус меняют масштаб" />
    <div className="map-controls">
      <button type="button" aria-label="Приблизить карту" disabled={zoom >= maxZoom} onClick={() => mapRef.current?.zoomIn()}>+</button>
      <button type="button" aria-label="Отдалить карту" disabled={zoom <= minZoom} onClick={() => mapRef.current?.zoomOut()}>−</button>
      <button type="button" aria-label="Вернуться к отелям" title="Вернуться к отелям" onClick={() => frame.current?.()}>
        <img src="/icons/pin.svg" alt="" />
      </button>
    </div>
    {tileError && <p className="map-status" role="status">Подложка карты временно недоступна</p>}
    {!inDialog && <small className="map-legend">Пунктир: 10 мин от офиса</small>}
  </section>;
}
