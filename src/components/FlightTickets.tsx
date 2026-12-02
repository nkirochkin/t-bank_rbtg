import { dateLabel, type DateRange } from '../data/calendar';
import { flights, rub } from '../data/trip';

export function FlightTickets({ range, boarding = false }: { range: DateRange; boarding?: boolean }) {
  return <div className="tickets">
    {flights.map((flight, index) => {
      const day = index === 0 ? range.start : range.end;
      const direction = index === 0 ? 'Туда' : 'Обратно';
      return <article className="ticket" key={direction} aria-label={'Билет ' + direction.toLowerCase()}>
        <div className="ticket-date"><small>{dateLabel(day, { weekday: 'short' })}</small>
          <strong>{dateLabel(day, { day: 'numeric', month: 'short' }).replace(/\.$/, '')}</strong>
        </div>
        <div className="ticket-route"><strong>{flight.time}</strong><small>{flight.route}, 1 ч 35 мин, эконом</small></div>
        <div className="ticket-end">{boarding ? <><small>Место</small><strong>{index === 0 ? '12A' : '9C'}</strong></> : rub(flight.price)}</div>
      </article>;
    })}
  </div>;
}
