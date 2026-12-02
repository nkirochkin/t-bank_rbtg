import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Breadcrumbs, Button, ButtonLink, Icon, Modal } from '../components/ui';
import { booking, changedDates, dates, hotelNightLimit, hotels, rub, type Trip } from '../data/trip';
import { ScreenTitle } from './booking';

type Hotel = (typeof hotels)[number];
const filters = ['Ближе к встрече', 'Дешевле', 'С завтраком', 'Только в лимите'] as const;

export function HotelPicker({ trip, onChoose }: { trip: Trip; onChoose: (id: string, reason: string) => void }) {
  const [sort, setSort] = useState<(typeof filters)[number]>('Ближе к встрече');
  const [confirmation, setConfirmation] = useState<Hotel>();
  const [reason, setReason] = useState('');
  const current = booking(trip);
  const expensive = hotels.find((hotel) => hotel.price > hotelNightLimit);
  const options = hotels.filter((hotel) => hotel.price <= hotelNightLimit && (sort !== 'С завтраком' || hotel.tags.includes('Завтрак')));
  if (sort === 'Дешевле') options.sort((a, b) => a.price - b.price);

  function choose(hotel: Hotel) {
    if (hotel.price > hotelNightLimit) {
      setReason(hotel.id === trip.hotelId ? trip.hotelReason : '');
      setConfirmation(hotel);
    } else {
      onChoose(hotel.id, '');
    }
  }

  function hotelCard(hotel: Hotel) {
    const selected = trip.hotelId === hotel.id;
    return <article className={'hotel-card card' + (selected ? ' hotel-selected' : '')} key={hotel.id}>
      <img className="hotel-photo" src={'/art/' + hotel.id + '.jpg'} alt="" />
      <div className="hotel-copy">
        <h2>{hotel.name} {hotel.stars && <span className="stars">{'★'.repeat(hotel.stars)}</span>}</h2>
        <span className="rating">★ {hotel.rating}</span>
        <div className="hotel-meta"><div className="chips">{hotel.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div><small><Icon name="pin" />{hotel.location}</small></div>
      </div>
      <div className="hotel-price"><strong>{rub(hotel.price)}</strong><small>{rub(hotel.price * 2)} за 2 ночи</small><Button small tone="secondary" onClick={() => choose(hotel)}>{selected ? 'Выбрано' : 'Выбрать'}</Button></div>
    </article>;
  }

  const next = confirmation ? booking({ ...trip, hotelId: confirmation.id }) : undefined;
  return <main className="container">
    <ScreenTitle title="Выберите отель" subtitle="Казань, 2 ночи с 2 по 4 декабря. Сначала ближайшие к месту встречи">
      <Link to="/trip">Новая поездка</Link><Icon name="separator" />Выбор отеля
    </ScreenTitle>
    <div className="columns booking-columns">
      <div className="stack">
        <div className="chips">{filters.map((filter) => <button type="button" className="chip" key={filter} aria-pressed={sort === filter} onClick={() => setSort(filter)}>{filter}</button>)}</div>
        {options.map(hotelCard)}
        {expensive && sort !== 'Только в лимите' && <details className="hotel-extra">
          <summary className="card"><span><strong>Ещё 1 отель ближе к встрече, но дороже лимита</strong><small>Взять его можно, понадобится причина для руководителя</small></span><Icon name="chevron" /></summary>
          {hotelCard(expensive)}
        </details>}
      </div>
      <aside className="stack">
        <div className="hotel-map" aria-label="Отели рядом с офисом">
          <span className="office-radius" />
          <span className="map-office">Офис</span>
          {hotels.map((hotel) => <button type="button" key={hotel.id} className={'map-pin pin-' + hotel.id} aria-pressed={trip.hotelId === hotel.id} aria-label={hotel.name + ', ' + rub(hotel.price)} onClick={() => choose(hotel)}>{rub(hotel.price)}</button>)}
          <small>Пунктир: 10 минут пешком от офиса</small>
        </div>
        <section className="card summary"><div className="summary-line"><span>Поездка сейчас</span><strong>{rub(current.total)}</strong></div><div className="limit"><div><span>Отель</span><strong>{rub(current.lodging).replace(' ₽', '')} из 10 000 ₽</strong></div><progress value={Math.min(current.lodging, 10000)} max={10000} aria-label="Лимит на отель" /></div></section>
      </aside>
    </div>
    {confirmation && next && <Modal title={'Дороже лимита на ' + rub(confirmation.price - hotelNightLimit) + ' за ночь'} onClose={() => setConfirmation(undefined)}>
      <p>Выбрать его можно. Руководитель увидит превышение и вашу причину, поэтому согласование может занять чуть больше времени.</p>
      <div className="date-range price-comparison"><span>Было<strong>{rub(current.total)}</strong></span><span>Разница<strong>+{rub(next.total - current.total)}</strong></span><span>Станет<strong>{rub(next.total)}</strong></span></div>
      <label className="modal-label">Комментарий для руководителя<textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Встречи каждое утро, такси не нужно" /></label>
      <Button className="block" disabled={!reason.trim()} onClick={() => onChoose(confirmation.id, reason.trim())}>Оставить с причиной</Button>
    </Modal>}
  </main>;
}

export function Trips({ trip }: { trip: Trip }) {
  const { total } = booking(trip);
  const label = { draft: 'Черновик', sent: 'На согласовании', approved: 'Согласована', returned: 'Нужны правки', 'change-pending': 'Перенос на согласовании', changed: 'Даты перенесли' }[trip.status];
  return <main className="container extras-page">
    <Breadcrumbs>Мои поездки</Breadcrumbs>
    <div className="extras-heading"><div><h1>Мои поездки</h1><p>Текущие заявки, черновики и отчёты</p></div><ButtonLink to="/" tone="primary">Новая поездка</ButtonLink></div>
    <section className="card review-card">
      <div className="card-heading"><div><h2>Казань</h2><small>{trip.status === 'changed' ? changedDates : dates}, {trip.goal.toLowerCase()}</small></div><strong>{rub(total)}</strong></div>
      <div className="card-footer"><span className="tag">{label}</span><ButtonLink to={trip.status === 'draft' ? '/' : '/status'}>{trip.status === 'draft' ? 'Продолжить' : 'Открыть'}</ButtonLink></div>
    </section>
  </main>;
}

const rules = [
  { title: 'Отель за ночь', copy: 'Ищем ближе к месту встречи, с завтраком, если он укладывается в лимит', rows: [['Москва и Петербург', '7 000 ₽'], ['Казань и миллионники', '5 000 ₽'], ['Остальные города', '4 000 ₽']] },
  { title: 'Перелёты', copy: 'Эконом. Вылет не раньше чем через 2 часа после окончания встречи', rows: [['До 2 часов: Петербург, Казань, Нижний Новгород', '9 000 ₽'], ['2–4 часа: Екатеринбург, Сочи, Омск', '14 000 ₽'], ['Больше 4 часов: Новосибирск, Иркутск, Владивосток', '20 000 ₽']] },
  { title: 'Если дороже лимита', copy: 'Процент считается от того лимита, который превышен: на билеты или на отель', rows: [['В лимите', 'Причина не нужна'], ['До +10%', 'Допуск на колебания цен'], ['От 10 до 30%', 'Нужна причина'], ['Больше 30%', 'Заявку подхватывает тревел-менеджер']] },
  { title: 'Суточные', copy: '700 ₽ в день по России. Начислим на карту сразу после согласования', rows: [] },
  { title: 'Отчёт', copy: 'Соберём из броней сами. Останется подтвердить в течение 3 дней после поездки', rows: [] },
];

export function Rules() {
  return <main className="container extras-page">
    <Breadcrumbs>Правила</Breadcrumbs>
    <div className="extras-heading"><div><h1>Правила поездок</h1><p>Коротко, что учитывает сервис. Всё это уже встроено в подбор, считать ничего не нужно</p></div></div>
    <div className="columns">
      <div className="stack">{rules.map((section) => <section className="card review-card" key={section.title}><h2>{section.title}</h2><p>{section.copy}</p>
        {section.rows.map(([label, amount]) => <div className="rules-row" key={label}><span>{label}</span><strong>{amount}</strong></div>)}
      </section>)}</div>
      <aside className="stack"><section className="card compact"><h2>Ваш уровень</h2><p>Специалист</p></section><section className="card compact"><h2>Кто согласует</h2><p>Ирина Мекрюкова</p><small>Владелец бюджета, отдел дизайна</small></section></aside>
    </div>
  </main>;
}
