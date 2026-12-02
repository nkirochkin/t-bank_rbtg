import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Banner, Breadcrumbs, Button, Icon, IconTile, Modal, Progress, Terms } from '../components/ui';
import { booking, dates, flightLimit, flights, flightTotal, goals, hotelNightLimit, hotels, rub, type Trip } from '../data/trip';

type UpdateTrip = (update: Partial<Trip>) => void;

export function Hero({ trip, update, onSubmit }: { trip: Trip; update: UpdateTrip; onSubmit: () => void }) {
  const [dateOpen, setDateOpen] = useState(false);
  const [departing, setDeparting] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (departing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onSubmit();
    } else {
      setDeparting(true);
    }
  }

  return <>
    <main className="hero">
      <div className="hero-sky" aria-hidden="true">
        <div className="hero-clouds" />
        {!departing && <div className="hero-flight"><span className="flight-trail" /><Icon name="plane" /></div>}
        {departing && <div className="hero-flight hero-flight-departing" onAnimationEnd={onSubmit}><span className="flight-trail" /><Icon name="plane" /></div>}
      </div>
      <div className="hero-content">
        <h1>Куда поедем?</h1>
        <p>Город, даты и цель. Билеты и отель сервис подберет сам, в пределах лимитов компании.</p>
        <form className="hero-form" onSubmit={submit}>
          <label className="field field-city"><span>Куда</span><select defaultValue="Казань"><option>Казань</option></select></label>
          <div className="field-row">
            <button type="button" className="field field-date" onClick={() => setDateOpen(true)}>
              <span>Даты</span>{dates}, 3 дня<Icon name="calendar" />
            </button>
            <label className="field"><span>Бюджет</span><select value={trip.budget} onChange={(event) => update({ budget: event.target.value })}>
              <option>Отдел дизайна</option><option>Продуктовая команда</option>
            </select></label>
          </div>
          <fieldset className="goals">
            <legend>Цель поездки</legend>
            <div className="chips">{goals.map((goal) => <button key={goal} type="button" className="chip" aria-pressed={trip.goal === goal} onClick={() => update({ goal })}>{goal}</button>)}</div>
          </fieldset>
          <Button type="submit" disabled={departing} className="block">Собрать поездку</Button>
        </form>
      </div>
    </main>
    {dateOpen && <Modal title="Даты поездки" onClose={() => setDateOpen(false)}>
      <div className="date-range"><span>Туда <strong>2 декабря</strong></span><span>Обратно <strong>4 декабря</strong></span></div>
      <Button className="block" onClick={() => setDateOpen(false)}>Подтвердить даты</Button>
    </Modal>}
  </>;
}

export function ScreenTitle({ title, subtitle, step = 2, label = 'Подборка', children = 'Новая поездка' }: {
  title: string; subtitle: string; step?: 2 | 3; label?: string; children?: ReactNode;
}) {
  return <div className="screen-title">
    <Breadcrumbs>{children}</Breadcrumbs><h1>{title}</h1><p>{subtitle}</p><Progress label={label} step={step} />
  </div>;
}

const loadingSteps = [
  ['Нашли 14 рейсов на 2 и 4 декабря', 'Москва ⇄ Казань, прямые'],
  ['Оставили те, что успевают к встрече', 'Прилёт до 10:00, вылет после 18:00'],
  ['Ищем отели рядом с офисом', 'В радиусе 20 минут пешком'],
  ['Сверяем с лимитами', 'Чтобы потом ничего не пришлось объяснять'],
];

export function Timeline({ steps, active }: { steps: { title: string; description: string }[]; active: number }) {
  return <ol className="timeline">
    {steps.map(({ title, description }, index) => <li key={title} className={index < active ? 'done' : index === active ? 'current' : 'upcoming'}>
      <span className="step-marker" aria-hidden="true">{index < active && <Icon name="check" />}</span>
      <div><strong>{title}</strong><small>{description}</small></div>
    </li>)}
  </ol>;
}

export function Loading({ onDone }: { onDone: () => void }) {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const timers = [450, 1050, 1700].map((delay, index) => window.setTimeout(() => setActive(index + 1), delay));
    const done = window.setTimeout(onDone, 2450);
    return () => { timers.forEach(window.clearTimeout); window.clearTimeout(done); };
  }, [onDone]);
  return <main className="container">
    <ScreenTitle title="Собираем поездку" subtitle="Ищем рейсы и отели, сверяем с лимитами компании." />
    <div className="columns booking-columns">
      <div className="stack">
        <section className="card" aria-live="polite" aria-label="Подбор поездки"><Timeline active={active} steps={loadingSteps.map(([title, description]) => ({ title, description }))} /></section>
        <div className="card skeleton-ticket" aria-hidden="true"><i /><div><i /><i /><i /></div><i /></div>
        <div className="card skeleton-ticket" aria-hidden="true"><i /><div><i /><i /><i /></div><i /></div>
      </div>
      <aside className="stack">
        <Banner image="search" title="Ищем лучшее" caption="Рейсы к встрече и отели рядом с офисом" light />
        <div className="card skeleton-side" aria-hidden="true">{[24, 100, 100, 100, 49, 100].map((width, index) => <i key={index} style={{ width: width + '%' }} />)}</div>
        <small>Обычно это пара секунд</small>
      </aside>
    </div>
  </main>;
}

function Limit({ label, value, max }: { label: string; value: number; max: number }) {
  return <div className={'limit' + (value > max ? ' over' : '')}>
    <div><span>{label}</span><strong>{rub(value).replace(' ₽', '')} из {rub(max)}</strong></div>
    <progress aria-label={label} value={Math.min(value, max)} max={max} />
  </div>;
}

export function Summary({ trip, review = false, onContinue, update }: { trip: Trip; review?: boolean; onContinue: () => void; update: UpdateTrip }) {
  const { hotel, total, lodging, over } = booking(trip);
  const [accepted, setAccepted] = useState(review);
  const [editing, setEditing] = useState(false);
  return <section className="card summary">
    <div className="summary-price"><small>Поездка обойдётся в</small><strong>{rub(total)}</strong></div>
    <Limit label="Билеты" value={flightTotal} max={flightLimit} />
    {hotel ? <Limit label="Отель" value={lodging} max={hotelNightLimit * 2} /> : <div className="summary-line"><span>Отель</span><strong>Не нужен</strong></div>}
    {review && (over > 0 || trip.note) && <div className="review-note"><div><strong>Комментарий для Ирины</strong><Button small tone="ghost" onClick={() => setEditing(!editing)}>Изменить</Button></div>
      {editing ? <textarea aria-label="Комментарий для Ирины" value={trip.note} onChange={(event) => update({ note: event.target.value })} /> : <p>{trip.note || trip.hotelReason}</p>}
    </div>}
    <div className="summary-line"><span>Суточные</span><strong>по норме</strong></div>
    <div className="summary-line summary-manager"><span>Согласует</span><strong>{review ? 'Ирина, владелец бюджета' : 'Ирина Мекрюкова'}</strong></div>
    <label className="terms-check"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />Ознакомлен с условиями командировки</label>
    <Button className="block" disabled={!accepted || (!hotel && !trip.hotelReason)} onClick={onContinue}>Отправить на согласование</Button>
    <small>{review ? 'Пока руководитель не ответил, заявку можно поменять или отозвать' : 'Бронируем только после согласования'}</small>
  </section>;
}

export function TripReady({ trip, update, onReview }: { trip: Trip; update: UpdateTrip; onReview: () => void }) {
  const { hotel, lodging, allowance, over } = booking(trip);
  const [editFlight, setEditFlight] = useState(false);
  const [savedHotelId, setSavedHotelId] = useState(trip.hotelId ?? 'azimut');
  return <main className="container">
    <ScreenTitle title="Поездка в Казань собрана" subtitle={dates + ', ' + trip.goal.toLowerCase()} />
    <div className="columns booking-columns">
      <div className="stack">
        <section className="card">
          <div className="card-heading"><IconTile name="plane" /><h2>Перелёты</h2><strong>{rub(flightTotal)}</strong></div>
          <div className="tickets">{flights.map((flight) => <div className="ticket" key={flight.date}>
            <div><small>{flight.day}</small><strong>{flight.date}</strong></div><div><strong>{flight.time}</strong><small>{flight.route}, 1 ч 35 мин, эконом</small></div><span>{rub(flight.price)}</span>
          </div>)}</div>
          <div className="card-footer"><small>Прилёт до начала рабочего дня, вылет после последней встречи</small><Button small tone="secondary" onClick={() => setEditFlight(true)}>Заменить</Button></div>
        </section>
        <section className="card">
          <div className="card-heading"><IconTile name="hotel" />
            <div><h2>{hotel ? hotel.name + (hotel.stars ? ', ' + hotel.stars + '★' : '') : 'Отель не нужен'}</h2><small>{hotel ? hotel.location : 'Отметьте причину, её увидит руководитель'}</small></div>
            {hotel ? <div className="price-right"><strong>{rub(lodging)}</strong><small>{rub(hotel.price)} за ночь</small></div> : <Button small tone="secondary" onClick={() => update({ hotelId: savedHotelId, hotelReason: '', note: '' })}>Вернуть отель</Button>}
          </div>
          {hotel ? <div className="card-footer"><small>{over ? 'Отель дороже лимита. Ирина увидит причину.' : 'Ближайший к встрече отель с завтраком в рамках лимита'}</small>
            <div className="actions"><Button small tone="secondary" onClick={() => { setSavedHotelId(hotel.id); update({ hotelId: null, hotelReason: '', note: '' }); }}>Отель не нужен</Button><Link className="button secondary small" to="/hotels">Заменить</Link></div>
          </div> : <div className="chips hotel-reasons">{['Живу у знакомых или родных', 'Жильё даёт принимающая сторона', 'Другое'].map((option) => <button type="button" className="chip" key={option} aria-pressed={trip.hotelReason === option} onClick={() => update({ hotelReason: option })}>{option}</button>)}</div>}
        </section>
        <section className="card card-heading"><IconTile name="wallet" /><div><h2>Суточные</h2><small>3 дня по 700 ₽, начислим на карту после согласования</small></div><strong>{rub(allowance)}</strong></section>
        <Terms />
      </div>
      <aside className="stack">
        <Banner image={over ? 'pending' : 'limit'} title={over ? 'Дороже лимита' : 'Всё в лимите'} caption={over ? 'Ирина увидит причину в заявке' : hotel ? 'Причина не нужна, Ирине хватит одной кнопки' : 'Без отеля. Причину Ирина увидит в заявке'} light={over > 0} />
        <Summary trip={trip} update={update} onContinue={onReview} />
      </aside>
    </div>
    {editFlight && <Modal title="Перелёты" onClose={() => setEditFlight(false)}>
      <p>Доступные рейсы на 2–4 декабря уже в подборке.</p><Button className="block" onClick={() => setEditFlight(false)}>Оставить эти рейсы</Button>
    </Modal>}
  </main>;
}

export function Review({ trip, update, onSend }: { trip: Trip; update: UpdateTrip; onSend: () => void }) {
  const { hotel, lodging, allowance } = booking(trip);
  return <main className="container">
    <ScreenTitle title="Проверьте и отправьте" subtitle={'Казань, ' + dates + ', ' + trip.goal.toLowerCase()} step={3} label="Отправка" />
    <div className="columns booking-columns">
      <div className="stack">
        <section className="card review-card">
          <h2>Что в поездке</h2>
          {flights.map((flight) => <div className="detail-row" key={flight.date}><IconTile name="plane" /><div><strong>{flight.title}</strong><small>{flight.caption}</small></div><strong>{rub(flight.price)}</strong></div>)}
          <div className="detail-row"><IconTile name="hotel" /><div><strong>{hotel?.name ?? 'Отель не нужен'}</strong><small>{hotel ? '2 ночи, ' + hotel.location : trip.hotelReason}</small></div><strong>{rub(lodging)}</strong></div>
          <div className="detail-row"><IconTile name="wallet" /><div><strong>Суточные</strong><small>3 дня по 700 ₽, начислим на карту после согласования</small></div><strong>{rub(allowance)}</strong></div>
        </section>
        <section className="card review-card"><h2>Что будет дальше</h2><Timeline active={0} steps={[
          { title: 'Ирина согласует заявку', description: 'Сообщим, как только будет решение' },
          { title: 'Забронируем билеты и отель', description: 'Обычно занимает около 15 минут' },
          { title: 'Пришлём документы', description: 'На почту и в «Мои поездки»' },
        ]} /></section>
        <Terms />
      </div>
      <aside><Summary trip={trip} update={update} onContinue={onSend} review /></aside>
    </div>
  </main>;
}
