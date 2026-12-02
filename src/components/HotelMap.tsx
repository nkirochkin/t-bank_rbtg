import { useRef, useState, type PointerEvent } from 'react';
import { hotels, rub } from '../data/trip';
import { Icon } from './ui';

type Hotel = (typeof hotels)[number];
const initial = { zoom: 1, x: 0, y: 0 };
const clamp = (value: number, max: number) => Math.max(-max, Math.min(max, value));

export function HotelMap({ markers, selected, onSelect }: {
  markers: Hotel[]; selected: string | null; onSelect: (id: string) => void;
}) {
  const [view, setView] = useState(initial);
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; originX: number; originY: number }>(null);

  function bounded(zoom: number, x: number, y: number) {
    const maxX = (surface.current?.clientWidth ?? 0) * (zoom - 1) / 2;
    const maxY = (surface.current?.clientHeight ?? 0) * (zoom - 1) / 2;
    return { zoom, x: clamp(x, maxX), y: clamp(y, maxY) };
  }

  function zoomBy(amount: number) {
    setView((current) => bounded(Math.min(3, Math.max(1, current.zoom + amount)), current.x, current.y));
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (view.zoom === 1 || event.button !== 0 || (event.target as Element).closest('button')) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, originX: view.x, originY: view.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const origin = drag.current;
    if (origin?.id !== event.pointerId) return;
    setView(bounded(view.zoom, origin.originX + event.clientX - origin.x, origin.originY + event.clientY - origin.y));
  }

  return <section className="hotel-map" aria-label="Карта отелей рядом с офисом">
    <div ref={surface} className="map-surface" data-zoomed={view.zoom > 1}
      tabIndex={0} aria-label="Карта. Клавиши плюс и минус меняют масштаб"
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === '+' || event.key === '=') { event.preventDefault(); zoomBy(.5); }
        if (event.key === '-') { event.preventDefault(); zoomBy(-.5); }
        const offset: Record<string, [number, number]> = { ArrowLeft: [28, 0], ArrowRight: [-28, 0], ArrowUp: [0, 28], ArrowDown: [0, -28] };
        if (offset[event.key] && view.zoom > 1) {
          event.preventDefault();
          const [x, y] = offset[event.key];
          setView(bounded(view.zoom, view.x + x, view.y + y));
        }
      }}
      onPointerDown={startDrag} onPointerMove={moveDrag} onLostPointerCapture={() => { drag.current = null; }}>
      <div className="map-layer" style={{ transform: 'translate(' + view.x + 'px, ' + view.y + 'px) scale(' + view.zoom + ')' }}>
        <span className="office-radius" />
        <span className="map-office" title="Офис" aria-label="Офис" role="img"><Icon name="office" /></span>
        {markers.map((hotel) => <button key={hotel.id} type="button" className={'map-pin pin-' + hotel.id}
          aria-pressed={selected === hotel.id} aria-label={hotel.name + ', ' + rub(hotel.price)}
          style={{ transform: 'scale(' + 1 / view.zoom + ')' }} onClick={() => onSelect(hotel.id)}>{rub(hotel.price)}</button>)}
      </div>
    </div>
    <div className="map-controls">
      <button type="button" aria-label="Приблизить карту" disabled={view.zoom === 3} onClick={() => zoomBy(.5)}>+</button>
      <button type="button" aria-label="Отдалить карту" disabled={view.zoom === 1} onClick={() => zoomBy(-.5)}>−</button>
    </div>
    <small>Пунктир: 10 минут пешком от офиса</small>
  </section>;
}
