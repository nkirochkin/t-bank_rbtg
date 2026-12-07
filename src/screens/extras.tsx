import { lazy, Suspense, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Badge, Button, ButtonLink, Chip, Icon, IconTile, Modal } from '../components/ui';
import { countLabel, formatRange, nightsLabel, shiftRange } from '../data/calendar';
import { type SavedTrip } from '../data/ledger';
import { booking, dateChangeFee, hotelNightLimit, hotels, rub, type Trip } from '../data/trip';
import { ScreenTitle } from './booking';

const HotelMap = lazy(() => import('../components/HotelMap').then(({ HotelMap }) => ({ default: HotelMap })));

type Hotel = (typeof hotels)[number];
const filters = ['Ближе к встрече', 'Дешевле', 'С завтраком', 'Только в лимите'] as const;
const exampleReason = 'Встречи каждое утро, такси не нужно';

export function HotelPicker({ trip, onChoose }: { trip: Trip; onChoose: (id: string, reason: string) => void }) {
  const [sort, setSort] = useState<(typeof filters)[number]>('Ближе к встрече');
  const [focusedHotel, setFocusedHotel] = useState(trip.hotelId);
  const [showExpensive, setShowExpensive] = useState(false);
  const cards = useRef<Record<string, HTMLElement | null>>({});
  const reduce = useReducedMotion();
  const [confirmation, setConfirmation] = useState<Hotel>();
  const [reason, setReason] = useState('');
  const current = booking(trip);
  const visibleHotels = hotels.filter((hotel) => (sort !== 'С завтраком' || hotel.tags.includes('Завтрак'))
    && (sort !== 'Только в лимите' || hotel.price <= hotelNightLimit));
  const expensive = visibleHotels.find((hotel) => hotel.price > hotelNightLimit);
  const options = visibleHotels.filter((hotel) => hotel.price <= hotelNightLimit)
    .sort((a, b) => sort === 'Дешевле' ? a.price - b.price : a.walk.seconds - b.walk.seconds);

  function choose(hotel: Hotel) {
    if (hotel.price > hotelNightLimit) {
      setReason(hotel.id === trip.hotelId && trip.hotelReason ? trip.hotelReason : exampleReason);
      setConfirmation(hotel);
    } else {
      onChoose(hotel.id, '');
    }
  }

  function hotelCard(hotel: Hotel) {
    const selected = focusedHotel === hotel.id;
    return <article className={'hotel-card card' + (selected ? ' hotel-selected' : '')} key={hotel.id} ref={(node) => { cards.current[hotel.id] = node; }}>
      <img className="hotel-photo" src={'/art/' + hotel.id + '.jpg'} alt="" />
      <div className="hotel-copy">
        <h2>{hotel.name} {hotel.stars && <span className="stars">{'★'.repeat(hotel.stars)}</span>}</h2>
        <span className="rating">★ {hotel.rating}</span>
        <div className="hotel-meta"><div className="chips">{hotel.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div><small><Icon name="pin" />{hotel.location}</small></div>
      </div>
      <div className="hotel-price"><strong>{rub(hotel.price)}</strong><small>{rub(hotel.price * current.nights)} за {nightsLabel(current.nights)}</small><Button small tone="secondary" onClick={() => choose(hotel)}>{trip.hotelId === hotel.id ? 'Выбрано' : 'Выбрать'}</Button></div>
    </article>;
  }

  return <main className="container">
    <ScreenTitle title="Выберите отель" subtitle={'Казань, ' + nightsLabel(current.nights) + ', ' + formatRange(trip.range) + (sort === 'Ближе к встрече' ? '. Сначала ближайшие к офису' : '')}>
      <Link to="/trip">Новая поездка</Link><Icon name="separator" />Выбор отеля
    </ScreenTitle>
    <div className="columns booking-columns hotel-columns">
      <div className="stack">
        <div className="chips">{filters.map((filter) => <Chip key={filter} selected={sort === filter} onClick={() => setSort(filter)}>{filter}</Chip>)}</div>
        {options.map(hotelCard)}
        {expensive && <details className="hotel-extra" open={showExpensive} onToggle={(event) => setShowExpensive(event.currentTarget.open)}>
          <summary className="card"><span><strong>Ещё 1 отель дороже лимита</strong><small>Взять его можно, понадобится причина для руководителя</small></span><Icon name="chevron" /></summary>
          {hotelCard(expensive)}
        </details>}
      </div>
      <aside className="stack">
        <Suspense fallback={<div className="hotel-map" aria-busy="true" />}><HotelMap selected={focusedHotel} markers={visibleHotels}
          onSelect={(id) => {
            setFocusedHotel(id);
            if (id === expensive?.id) setShowExpensive(true);
            requestAnimationFrame(() => cards.current[id]?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }));
          }} /></Suspense>
        <section className="card summary"><div className="summary-line"><span>Поездка сейчас</span><strong>{rub(current.total)}</strong></div><div className="limit"><div><span>Отель</span><strong>{rub(current.lodging).replace(' ₽', '')} из {rub(hotelNightLimit * current.nights)}</strong></div><progress value={Math.min(current.lodging, hotelNightLimit * current.nights)} max={hotelNightLimit * current.nights} aria-label="Лимит на отель" /></div></section>
      </aside>
    </div>
    {confirmation && <Modal className="hotel-limit-modal"
      title={'Дороже лимита на ' + rub(confirmation.price - hotelNightLimit) + ' за ночь'}
      onClose={() => setConfirmation(undefined)}>
      <p>Выбрать его можно. Руководитель увидит превышение и вашу причину, поэтому согласование может занять чуть больше времени.</p>
      <form className="hotel-limit-form" onSubmit={(event) => {
        event.preventDefault();
        if (reason.trim()) onChoose(confirmation.id, reason.trim());
      }}>
        <label className="field hotel-limit-field">
          <span>Комментарий для руководителя</span>
          <input value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <Button type="submit" className="block" disabled={!reason.trim()}>Оставить с причиной</Button>
      </form>
    </Modal>}
  </main>;
}

type TripGroup = 'Активные' | 'Черновики' | 'Прошедшие';
type Stage = { label: string; tone: keyof typeof badgeTones; step: number; note: string };
type TripCard = Stage & { id: string; group: TripGroup; city: string; details: string; amount?: number; action: string };

const samples: TripCard[] = [
  { id: 'kazan', group: 'Активные', city: 'Казань', details: '2–4 декабря, встреча с командой', amount: 25200, label: 'В поездке', tone: 'green', step: 3, note: 'Билеты и ваучер на почте. После поездки соберём отчёт', action: 'Открыть' },
  { id: 'petersburg', group: 'Активные', city: 'Санкт-Петербург', details: '16–17 декабря, конференция', amount: 18400, label: 'На согласовании', tone: 'yellow', step: 1, note: 'Ирина получила заявку 2 часа назад', action: 'Открыть' },
  { id: 'tobolsk', group: 'Черновики', city: 'Тобольск', details: 'Даты не выбраны, встреча с партнёрами', label: 'Черновик', tone: 'muted', step: 0, note: 'Осталось выбрать даты и отель', action: 'Продолжить' },
  { id: 'minsk', group: 'Прошедшие', city: 'Минск', details: '12–14 ноября, встреча с командой', amount: 21900, label: 'Ждёт отчёта', tone: 'orange', step: 4, note: 'Собрали отчёт из броней, нужно подтвердить', action: 'Подтвердить отчёт' },
  { id: 'novosibirsk', group: 'Прошедшие', city: 'Новосибирск', details: '20–22 октября, конференция', amount: 31200, label: 'Закрыта', tone: 'muted', step: 5, note: 'Отчёт принят 25 октября', action: 'Документы' },
  { id: 'ekaterinburg', group: 'Прошедшие', city: 'Екатеринбург', details: '8–10 сентября, встреча с командой', amount: 21600, label: 'Закрыта', tone: 'muted', step: 5, note: 'Отчёт принят 12 сентября', action: 'Документы' },
  { id: 'sochi', group: 'Прошедшие', city: 'Сочи', details: '3–5 августа, работа в офисе', amount: 24000, label: 'Закрыта', tone: 'muted', step: 5, note: 'Отчёт принят 7 августа', action: 'Документы' },
];

const stages: Record<Trip['status'], Stage> = {
  draft: { label: 'Черновик', tone: 'muted', step: 0, note: 'Осталось отправить заявку' },
  sent: { label: 'На согласовании', tone: 'yellow', step: 1, note: 'Ирина проверяет заявку' },
  approved: { label: 'Согласована', tone: 'green', step: 2, note: 'Бронируем билеты и отель' },
  returned: { label: 'Нужны правки', tone: 'orange', step: 1, note: 'Ирина оставила комментарий' },
  'change-pending': { label: 'Перенос на согласовании', tone: 'yellow', step: 2, note: 'Поездка пока остаётся на прежние даты' },
  changed: { label: 'Даты перенесли', tone: 'green', step: 3, note: 'Билеты и поездка обновлены' },
};
const badgeTones = { muted: 'neutral', yellow: 'warning', orange: 'warning', green: 'success', blue: 'info' } as const;
const groups: TripGroup[] = ['Активные', 'Черновики', 'Прошедшие'];

export function Trips({ saved, onOpen, onNew }: { saved: SavedTrip[]; onOpen: (id: string) => void; onNew: () => void }) {
  const [filter, setFilter] = useState<TripGroup | 'Все'>('Все');
  const [details, setDetails] = useState<TripCard>();
  const [reportConfirmed, setReportConfirmed] = useState(() => { try { return sessionStorage.getItem('t-chemodany-v3-minsk-report') === 'confirmed'; } catch { return false; } });
  const reduce = useReducedMotion();
  const live: TripCard[] = saved.map(({ id, trip, inTrip }) => ({
    ...(inTrip ? { label: 'В поездке', tone: 'green', step: 3, note: 'Билеты и ваучер в карточке поездки' } : stages[trip.status]), id, group: 'Активные', city: 'Казань',
    details: formatRange(trip.status === 'changed' ? shiftRange(trip.range) : trip.range) + ', ' + trip.goal.toLowerCase(),
    amount: booking(trip).total + (trip.status === 'changed' ? dateChangeFee : 0), action: 'Открыть',
  }));
  const items = [...live, ...samples.map((sample): TripCard => sample.id === 'minsk' && reportConfirmed
    ? { ...sample, label: 'Закрыта', tone: 'muted', step: 5, action: 'Документы', note: 'Отчёт подтверждён' } : sample)];
  const count = (group: TripGroup) => items.filter((trip) => trip.group === group).length;
  const total = samples.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const completed = saved.filter(({ trip }) => trip.status === 'approved' || trip.status === 'changed');
  const spent = completed.reduce((sum, { trip }) => sum + booking(trip).total + (trip.status === 'changed' ? dateChangeFee : 0), 0);
  const within = 5 + saved.filter(({ trip }) => booking(trip).over === 0).length;
  const tripCount = 6 + live.length;

  function open(item: TripCard) {
    if (live.some(({ id }) => id === item.id)) onOpen(item.id);
    else setDetails(item);
  }

  return <main className="container extras-page trips-page">
    <div className="extras-heading"><div><h1>Мои поездки</h1><p>Текущие заявки, черновики и отчёты</p></div><Link to="/" className="button primary" onClick={onNew}>Новая поездка</Link></div>
    <div className="chips trips-filters" aria-label="Фильтр поездок">
      <Chip selected={filter === 'Все'} onClick={() => setFilter('Все')}>Все</Chip>
      {groups.map((group) => <Chip key={group} selected={filter === group} onClick={() => setFilter(group)}>{group} <span className="chip-count">{count(group)}</span></Chip>)}
    </div>
    <div className="columns">
      <div className="trip-groups">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={filter} className="trip-groups" initial={{ opacity: reduce ? 1 : 0 }} animate={{ opacity: 1 }} exit={{ opacity: reduce ? 1 : 0 }}>
            {groups.filter((group) => filter === 'Все' || filter === group).map((group) => <section key={group} className="trip-group">
              <h2>{group}</h2>
              {items.filter((trip) => trip.group === group).map((item) => <article className="card trip-card" key={item.id}>
                <div className="trip-card-head">
                  <IconTile name={group === 'Прошедшие' ? 'doc' : group === 'Черновики' ? 'calendar-tile' : 'plane'} />
                  <div><h3>{item.city}<Badge tone={badgeTones[item.tone]}>{item.label}</Badge></h3><small>{item.details}</small></div>
                  <strong className="trip-price">{item.amount === undefined ? '—' : rub(item.amount)}</strong>
                </div>
                <ol className="mini-timeline" aria-label="Статус поездки">
                  {['Заявка', 'Согласование', 'Бронь', 'Поездка', 'Отчёт'].map((step, index) => <li key={step} data-step={index < item.step ? 'done' : index === item.step ? 'current' : 'future'}>
                    <span>{index < item.step && <Icon name="progress-check" />}</span>{step}
                  </li>)}
                </ol>
                <div className="trip-card-foot"><small>{item.note}</small><Button small tone={item.tone === 'orange' && item.step === 4 ? 'primary' : 'secondary'} onClick={() => open(item)}>{item.action}</Button></div>
              </article>)}
            </section>)}
          </motion.div>
        </AnimatePresence>
      </div>
      <aside className="stack">
        <section className="card trip-side">
          <small>В 2026 году</small><h2>{countLabel(tripCount, ['поездка', 'поездки', 'поездок'])}</h2>
          <div className="trip-side-lines">
            <div><span>Потрачено</span><strong>{rub(total + spent)}</strong></div>
            <div><span>В лимите</span><strong>{within} из {tripCount}</strong></div>
            <div><span>Суточные</span><strong>{rub(10500 + completed.reduce((sum, { trip }) => sum + booking(trip).allowance, 0))}</strong></div>
            <div><span>Отчёты</span><strong className={!reportConfirmed ? 'text-warning' : undefined}>{reportConfirmed ? 'Всё подтверждено' : '1 ждёт подтверждения'}</strong></div>
          </div>
        </section>
        <section className="card trip-side">
          <div className="trip-card-head"><IconTile name="wallet" /><div><h3>Ваши лимиты</h3><small>Специалист, согласует Ирина</small></div></div>
          <div className="trip-side-lines limits-list">
            <div><span>Отель</span><strong>до 5 000 ₽ за ночь</strong></div>
            <div><span>Билет до 2 часов</span><strong>до 9 000 ₽</strong></div>
            <div><span>Суточные</span><strong>700 ₽ в день</strong></div>
          </div>
          <ButtonLink to="/rules">Все правила</ButtonLink>
        </section>
      </aside>
    </div>
    {details && <Modal title={details.city} onClose={() => setDetails(undefined)}>
      <p>{details.details}</p><p>{details.note}</p>
      {details.id === 'minsk' && !reportConfirmed && <Button onClick={() => {
        setReportConfirmed(true);
        try { sessionStorage.setItem('t-chemodany-v3-minsk-report', 'confirmed'); } catch { /* The confirmation still works in this session. */ }
        setDetails(undefined);
      }}>Подтвердить отчёт</Button>}
      {details.group === 'Черновики' && <p>В демо для оформления доступна поездка в Казань.</p>}
    </Modal>}
  </main>;
}

const limitTables = [
  { icon: 'hotel', title: 'Отель за ночь', copy: 'Ищем ближе к месту встречи, с завтраком, если он укладывается в лимит', header: ['Город', 'Лимит'], current: 1, rows: [['Москва и Петербург', '7 000 ₽'], ['Казань и миллионники', '5 000 ₽'], ['Остальные города', '4 000 ₽']] },
  { icon: 'plane', title: 'Перелёты', copy: 'Эконом. Вылет не раньше чем через 2 часа после окончания встречи', header: ['Время в полёте', 'Билет в одну сторону'], current: 0, rows: [['До 2 часов: Петербург, Казань, Нижний Новгород', '9 000 ₽'], ['2–4 часа: Екатеринбург, Сочи, Омск', '14 000 ₽'], ['Больше 4 часов: Новосибирск, Иркутск, Владивосток', '20 000 ₽']] },
];
const thresholds = [
  ['green', 'В лимите', 'Причина не нужна, руководитель согласует в один клик'],
  ['yellow', 'До +10%', 'Допуск на колебания цен. Причина не нужна, руководитель видит превышение в карточке'],
  ['orange', 'От 10 до 30%', 'Нужна причина в один клик. Руководитель видит её и согласует за один заход'],
  ['red', 'Больше 30%', 'Сотрудник сам не отправит. Заявку подхватывает тревел-менеджер и ищет вариант дешевле'],
];
const furtherRules = [
  ['wallet', 'Если цена выросла после отправки', 'Цена фиксируется при отправке. Рост до 10% выкупаем сами, если больше, руководителю придёт только разница и одна кнопка'],
  ['wallet', 'Суточные', '700 ₽ в день по России. Начислим на карту сразу после согласования'],
  ['doc', 'Отчёт', 'Соберём из броней сами. Останется подтвердить в течение 3 дней после поездки'],
  ['savings', 'Экономия', 'Если поездка вышла дешевле лимитов, 30% экономии остаётся у вас. Ею можно закрыть небольшое превышение в следующий раз'],
];

export function Rules() {
  const [support, setSupport] = useState(false);
  return <main className="container extras-page rules-page">
    <div className="extras-heading"><div><h1>Правила поездок</h1><p>Коротко, что учитывает сервис. Всё это уже встроено в подбор, считать ничего не нужно</p></div></div>
    <div className="columns">
      <div className="stack">
        {limitTables.map((section) => <section className="card rule-card" key={section.title}>
          <div className="rule-heading"><IconTile name={section.icon} /><div><h2>{section.title}</h2><small>{section.copy}</small></div></div>
          <div className="rules-table"><table><thead><tr>{section.header.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{section.rows.map(([label, amount], index) => <tr key={label}><td>{label}{index === section.current && <Badge tone="info">ваша поездка</Badge>}</td><td>{amount}</td></tr>)}</tbody>
          </table></div>
        </section>)}
        <section className="card rule-card">
          <div className="rule-heading"><IconTile name="info" /><div><h2>Если дороже лимита</h2><small>Процент считается от того лимита, который превышен: на билеты или на отель</small></div></div>
          <ul className="rule-thresholds">{thresholds.map(([color, title, copy]) => <li key={title}><span className={'rule-dot ' + color} /><div><strong>{title}</strong><small>{copy}</small></div></li>)}</ul>
        </section>
        {furtherRules.map(([icon, title, copy]) => <section className="card rule-heading" key={title}><IconTile name={icon} /><div><h2>{title}</h2><small>{copy}</small></div></section>)}
      </div>
      <aside className="stack">
        <section className="card trip-side"><small>Ваш уровень</small><h2>Специалист</h2>
          <div className="trip-side-lines"><div><strong>Специалист</strong><strong>×1</strong></div><div><span>Лид</span><span>×1,15</span></div><div><span>Директор</span><span>×1,3</span></div></div>
        </section>
        <section className="card trip-side"><small>Кто согласует</small><div className="rule-heading"><span className="rule-avatar">И</span><div><h3>Ирина Мекрюкова</h3><small>Владелец бюджета, отдел дизайна</small></div></div><small>Обычно отвечает за 3 часа. Если не ответит, бот напомнит сам.</small></section>
        <section className="card trip-side"><h3>Не нашли ответ?</h3><small>Поддержка и тревел-менеджер отвечают круглосуточно</small><Button small icon="support" tone="secondary" onClick={() => setSupport(true)}>Поддержка</Button></section>
      </aside>
    </div>
    {support && <Modal title="Поддержка" onClose={() => setSupport(false)}><p>Чат поддержки доступен в рабочей версии сервиса.</p></Modal>}
  </main>;
}
