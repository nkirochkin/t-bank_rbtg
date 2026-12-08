import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { Badge, Banner, Breadcrumbs, Button, ButtonLink, Chip, Disclosure, Icon, IconTile, IrinaAvatar, Modal, Notification } from '../components/ui';
import { DatePicker } from '../components/DatePicker';
import { nightsLabel } from '../data/calendar';
import { rub } from '../data/trip';
import { dateChangeFee, displayFlightNumber, pastTrips } from '../domain/demo-data';
import type { Itinerary, Trip, TripState } from '../domain/types';
import { Alternatives, cityOf, TripSummaryTotal, flightReplacementText, localClock, MoneyTotal, perDiemCaption, ReadyHotel, Tickets, tripDates, tripRange, type Dispatch } from './trips-ui';

export const tripLabels: Record<Trip['status'], string> = {
  draft: 'Черновик', pending_approval: 'На согласовании', returned: 'Вернула', approved: 'Согласована',
  purchasing: 'Бронируем', tickets_ready: 'Билеты готовы', in_trip: 'В поездке', closed: 'Закрыта', cancelled: 'Отменена',
  travel_manager: 'У тревел-менеджера',
};

const eventLabels: Record<string, string> = {
  buildTrip: 'Поездка собрана', submit: 'Заявка отправлена', resubmit: 'Заявка отправлена снова',
  approve: 'Ирина согласовала поездку', return: 'Ирина вернула заявку', withdraw: 'Антон отозвал заявку',
  beginPurchase: 'Начали выкуп', completePurchase: 'Проверили цену перед выкупом', approvePriceDiff: 'Ирина согласовала доплату',
  requestChange: 'Антон отправил заявку на изменение', approveChange: 'Ирина согласовала изменение', declineChange: 'Ирина оставила прежнюю поездку',
  addHotelAfterApproval: 'Антон выбрал отель', approveAddHotel: 'Ирина согласовала отель',
  flightCancelled: 'Рейс отменили', pickAlternative: 'Выбран другой вариант', cancel: 'Поездка отменена',
};

function JourneyTimeline({ state }: { state: TripState }) {
  const { trip } = state;
  const approvedAt = state.history.slice().reverse().find(({ type }) => type === 'approve')?.at;
  const active = { draft: 0, pending_approval: 1, returned: 1, approved: 2, purchasing: 2, tickets_ready: 3, in_trip: 4, closed: 6, cancelled: -1, travel_manager: 1 }[trip.status];
  const steps = [
    ['Заявка отправлена', trip.sentAt ? localClock(trip.sentAt) : ''],
    [active > 1 ? 'Согласовано руководителем' : 'Согласование руководителя', active > 1 && approvedAt ? localClock(approvedAt) : trip.zone === 'in' ? 'Всё в лимите, причина не нужна' : 'Ирина проверяет заявку'],
    ['Бронирование', 'Сервис выкупит сам, обычно минут 15 после согласования'],
    ['Документы для отчёта', 'Пришлём на почту и в «Мои поездки»'],
    ['Поездка', tripDates(trip) + ', ' + cityOf(trip).name],
    ['Отчёт', 'Соберём из броней сами, останется подтвердить'],
  ];
  return <section className="card stack"><h2>Где сейчас заявка</h2><ol className="timeline">
    {steps.map(([title, detail], index) => <li key={index} className={index === active ? 'current' : index < active ? 'done' : 'upcoming'}>
      <span className="step-marker journey-step-marker" aria-hidden>{index < active &&
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="white" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 8.5 6.5 11.5 12.5 5" pathLength="1" />
        </svg>}</span>
      <div className="journey-crossfade"><AnimatePresence initial={false}><motion.div key={title + detail}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .24 }}>
        <strong>{title}</strong><small>{detail}</small>
      </motion.div></AnimatePresence></div>
    </li>)}
  </ol></section>;
}

const eventActors = { anton: 'Антон Мекрюгоров', irina: 'Ирина Соколова', bot: 'Т-Чемоданы' };

function History({ state }: { state: TripState }) {
  return <ul className="workflow-history">{state.history.filter((event) => eventLabels[event.type]).map(({ actor, type, at, before, after, note }, index) => {
    const proposed = type === 'requestChange' && after.pending?.kind === 'approve_change' ? { ...after, ...after.pending.change.after } : after;
    const differences = before ? [
      [cityOf(before).name, cityOf(proposed).name],
      [tripDates(before), tripDates(proposed)],
      [before.hotel?.name ?? 'Без отеля', proposed.hotel?.name ?? 'Без отеля'],
      [before.flightOut && localClock(before.flightOut.departAt), proposed.flightOut && localClock(proposed.flightOut.departAt)],
      [rub(before.totals.booking), rub(proposed.totals.booking)],
    ].filter(([old, next]) => old && next && old !== next) : [];
    return <li key={at + '-' + index}>
      <div className="history-actor">{actor === 'irina' ? <IrinaAvatar /> : actor === 'anton' ? <img src="/art/avatar.jpg" alt="" /> : <IconTile name="briefcase" />}
        <div><strong>{eventActors[actor]}</strong><time dateTime={at}>{localClock(at)}</time></div>
      </div>
      <p>{eventLabels[type]}</p>
      {differences.map(([old, next], index) => <p className="history-diff" key={index}><span>{old}</span><span aria-hidden="true">→</span><strong>{next}</strong></p>)}
      {note && <small>{note}</small>}
    </li>;
  })}</ul>;
}

const tripProgress: Record<Trip['status'], number> = {
  draft: 0, pending_approval: 1, returned: 1, approved: 2, purchasing: 2, tickets_ready: 3,
  in_trip: 3, closed: 5, cancelled: -1, travel_manager: 1,
};

function TripStepper({ active }: { active: number }) {
  return <ol className="my-trip-stepper" aria-label="Этапы поездки">
    {['Заявка', 'Согласование', 'Бронь', 'Поездка', 'Отчёт'].map((step, index) =>
      <li key={step} data-step={index < active ? 'done' : index === active ? 'current' : 'upcoming'} aria-current={index === active ? 'step' : undefined}>
        <span aria-hidden="true">{index < active ? '✓' : index === active ? '•' : ''}</span>{step}
      </li>)}
  </ol>;
}

export function Journey({ state, dispatch, openChange, openReview, startTrip, withdraw, editingDates, dateDraft, dateError, requestDates, previewDates }: {
  state: TripState; dispatch: Dispatch; openChange: () => void; openReview: () => void;
  startTrip: () => void; withdraw: () => void; editingDates: boolean;
  dateDraft?: { after: Itinerary; reason?: string }; dateError?: string;
  requestDates: (start: string, end: string, reason: string) => void;
  previewDates: (start: string, end: string) => Pick<Trip, 'limits' | 'totals'> | undefined;
}) {
  const { trip } = state;
  const pending = trip.status === 'pending_approval';
  const approved = ['approved', 'purchasing', 'tickets_ready'].includes(trip.status);
  const travelling = trip.status === 'in_trip';
  const hasDocuments = travelling || trip.status === 'tickets_ready' || trip.status === 'closed';
  const change = trip.pending?.kind === 'approve_change' ? trip.pending.change : undefined;
  const price = trip.pending?.kind === 'approve_price_diff' ? trip.pending : undefined;
  const changed = state.history.slice().reverse().find((event) => event.type === 'approveChange');
  const moved = changed && changed.before && changed.before.form.meetingAt !== changed.after.form.meetingAt;
  const priceChangedAtPurchase = trip.previousBooking !== undefined && trip.totals.booking > trip.previousBooking &&
    state.history.some((event) => event.type === 'completePurchase' && event.before?.totals.booking !== event.after.totals.booking);
  const cancellation = state.history.find((event) => event.type === 'flightCancelled');
  const replacedFlight = cancellation?.before?.flightOut && !trip.alternatives && trip.flightOut &&
    cancellation.before.flightOut.id !== trip.flightOut.id ? cancellation.before.flightOut : undefined;
  const flightTime = (flight: NonNullable<Trip['flightOut']>) =>
    localClock(flight.departAt) + ' → ' + localClock(flight.arriveAt, cityOf(trip).timeZone);
  const flightCancelled = trip.alternatives && state.history.at(-1)?.type === 'flightCancelled';
  const noHotel = trip.hotel === null;
  const title = flightCancelled ? 'Рейс отменили' : travelling && change ? 'Замена отеля на согласовании'
    : travelling ? 'Вы в поездке' : trip.status === 'cancelled' ? 'Поездка отменена'
    : change || pending ? 'На согласовании' : moved ? 'Даты перенесли' : price ? 'Ждём решения Ирины'
      : trip.status === 'purchasing' && !editingDates ? 'Бронируем поездку' : approved && noHotel ? 'Поездка согласована без отеля' : 'Поездка согласована';
  const caption = flightCancelled ? 'Подобрали ближайшие варианты к встрече' : change ? 'Пока Ирина не ответила, поездка остаётся прежней'
    : pending ? 'Обычно отвечают за 3 часа. Напишем, как только будет решение'
    : moved ? 'Новые билеты уже на почте' : price ? 'Цена выросла больше чем на 10%' : travelling
      ? 'Билеты и документы под рукой' : 'Бронируем билеты и отель, обычно минут 15';
  const [dialog, setDialog] = useState<'tickets' | 'receipts' | 'cancel'>();
  const currentDates = tripRange(trip);
  const [dates, setDates] = useState(() => dateDraft ? tripRange(dateDraft.after) : currentDates);
  const [reason, setReason] = useState(dateDraft?.reason ?? '');
  const proposed = editingDates && (dates.start !== currentDates.start || dates.end !== currentDates.end)
    ? previewDates(dates.start, dates.end) : undefined;
  return <main className="container">
    <Breadcrumbs>{cityOf(trip).name}, {tripDates(trip)}</Breadcrumbs>
    <div className="columns status-columns">
      <div className="stack">
        {travelling && <>
          <section className="card stack"><div className="card-heading"><IconTile name="plane" /><h2>Перелёты</h2><strong className="itinerary-row-price">{rub(trip.totals.flights)}</strong></div><Tickets trip={trip} /></section>
          {trip.hotel && <ReadyHotel trip={trip} travelling />}
        </>}
        <JourneyTimeline state={state} />
        {trip.alternatives && !flightCancelled && <Notification tone="warning" title="Отель закончился">Выберите ближайший вариант в лимите</Notification>}
        <Alternatives trip={trip} dispatch={dispatch} />
        {price && <Notification tone="warning" title="Цена изменилась при бронировании">
          Бронь подорожала на {rub(price.diff)}. Ждём решение Ирины.
        </Notification>}
        <Disclosure title="История заявки" description="Кто, когда и что сделал с заявкой. Записи не редактируются">
          <History state={state} />
        </Disclosure>
      </div>
      <aside className={'stack' + (editingDates ? ' journey-date-aside' : '')}>
        {replacedFlight && trip.flightOut ? <>
          <Banner image="flight-replaced" title="Рейс заменили" caption={'Вылет ' + tripDates(trip).split('–')[0] + ' в ' + localClock(trip.flightOut.departAt) + (replacedFlight.price === trip.flightOut.price ? ', цена та же' : '')} light />
          <section className="card stack">
            <h2>Рейс {displayFlightNumber(replacedFlight)} отменили</h2>
            <div className="summary-line"><span>Было</span><strong>{flightTime(replacedFlight)}</strong></div>
            <div className="summary-line"><span>Стало</span><strong>{flightTime(trip.flightOut)}</strong></div>
            <small>{flightReplacementText(trip, replacedFlight, trip.flightOut, true)}</small>
          </section>
        </> : <div className="journey-crossfade"><AnimatePresence initial={false}>
          <motion.div key={title + caption} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .24 }}>
          <Banner image={flightCancelled ? 'flight-replaced' : travelling && !change ? 'travel' : moved ? 'changed' : pending || price || change ? 'pending' : 'limit'} title={title} caption={caption} light={pending || Boolean(flightCancelled || price || change || moved)} /></motion.div></AnimatePresence></div>}
        <section className="card stack workflow-journey-totals">
          <h2>{cityOf(trip).name}, {tripDates(trip)}</h2>
          <div className="detail-row"><IconTile name="plane" /><div><strong>Перелёты</strong><small>2 рейса, эконом</small></div>
            {editingDates ? <span className="close" aria-hidden="true"><Icon name="edit" /></span>
              : approved && !trip.pending && <button className="close" type="button" aria-label="Изменить даты поездки" onClick={openChange}><Icon name="edit" /></button>}</div>
          {editingDates && <form id="change-dates-form" className="workflow-date-edit" onSubmit={(event) => {
            event.preventDefault();
            requestDates(dates.start, dates.end, reason.trim());
          }}>
            <DatePicker value={dates} onChange={setDates} label="Новые даты" />
            <label className="field"><span>Причина для руководителя</span><input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Встречу перенесли на четверг" required /></label>
          </form>}
          <div className="detail-row"><IconTile name="hotel" /><div><strong>Отель</strong><small>{trip.hotel ? trip.hotel.name + ', ' + nightsLabel(trip.limits.nights) : 'Без отеля'}</small></div>
            {approved && !trip.pending && !noHotel && (editingDates
              ? <button className="close" type="button" aria-label="Изменить отель" disabled><Icon name="edit" /></button>
              : <Link className="close" to="/change-hotel" aria-label="Изменить отель"><Icon name="edit" /></Link>)}
          </div>
          {trip.pending?.kind === 'approve_add_hotel' && <Notification tone="info" title="Отель на согласовании">{trip.pending.hotel.name}</Notification>}
          <div className="detail-row"><IconTile name="wallet" /><div><strong>Суточные</strong><small>{perDiemCaption(proposed ?? trip)}</small></div></div>
          <TripSummaryTotal total={(proposed ?? trip).totals.total} />
          {editingDates ? <>
            <small>{proposed && <>Было {rub(trip.totals.total)}, обмен билетов {rub(dateChangeFee)} уже в сумме. </>}
              Пока Ирина не ответила, едете {tripDates(trip)}. Заявка и решение попадут в историю заявки.</small>
            {dateError && <p className="field-error" role="alert">{dateError}</p>}
            <Button type="submit" form="change-dates-form" disabled={!proposed || !reason.trim()}>Отправить заявку</Button>
            <ButtonLink to="/status" tone="ghost">Не менять</ButtonLink>
          </> : <small>{priceChangedAtPurchase ? "Билеты подорожали на " + rub(trip.totals.booking - (trip.previousBooking ?? trip.totals.booking)) + ", в пределах 10%. Доплатили сами." : travelling ? 'Суточные уже на карте. После поездки отчёт соберём из броней сами.' : 'Если цена вырастет до 10%, доплатим сами. Если больше, спросим Ирину.'}</small>}
          {approved && noHotel && !trip.pending && <ButtonLink to="/hotels?add=1">Добавить отель</ButtonLink>}
          {trip.status === 'tickets_ready' && <Button onClick={startTrip}>Перейти к поездке</Button>}
        </section>
        {travelling && <section className="card stack"><h2>Документы для отчёта</h2><small>Приказ, билеты и бронь</small><Button tone="secondary" icon="doc" onClick={() => setDialog('receipts')}>Документы</Button></section>}
        {hasDocuments ? <section className="card stack"><p>Всё уже на почте и в «Мои поездки». Посадочные откроются в Wallet без интернета.</p>
          <div className="actions trip-document-actions"><Button small tone="secondary" icon="trip-plane" onClick={() => setDialog('tickets')}>Билеты</Button>
            <Button small tone="secondary" icon="trip-receipt" onClick={() => setDialog('receipts')}>Квитанции</Button>
            <Link className="button secondary small trip-document-chat" to="/thread?dialog=support" aria-label="Чат поддержки"><Icon name="trip-support" /></Link></div></section>
          : <div className="actions journey-status-actions"><ButtonLink to="/thread?dialog=support" icon="support">Чат поддержки</ButtonLink>
            {(pending || approved) && <Button tone="destructive" icon="withdraw" onClick={() => pending ? withdraw() : setDialog('cancel')}>Отозвать</Button>}</div>}
        {editingDates && <small className="journey-date-note">Пока Ирина не ответила, поездка остаётся прежней.</small>}
        {trip.status === 'returned' && <Button onClick={openReview}>Исправить заявку</Button>}
      </aside>
    </div>
    {dialog && <Modal title={{ tickets: 'Билеты', receipts: 'Квитанции', cancel: 'Отозвать поездку?' }[dialog]} onClose={() => setDialog(undefined)}>
      {dialog === 'tickets' && <Tickets trip={trip} />}
      {dialog === 'receipts' && <MoneyTotal trip={trip} />}
      {dialog === 'cancel' && <><p>После выкупа сумма возврата зависит от тарифа.</p><Button tone="destructive" onClick={() => { dispatch({ type: 'cancel' }); setDialog(undefined); }}>Отозвать поездку</Button></>}
    </Modal>}
  </main>;
}

const tripHints: Partial<Record<Trip['status'], string>> = {
  draft: 'Поездка собрана, осталось отправить Ирине',
  pending_approval: 'Ирина обычно отвечает за 3 часа',
  returned: 'Ирина вернула заявку с комментарием',
  approved: 'Бронируем билеты и отель, обычно минут 15',
  purchasing: 'Бронируем билеты и отель, обычно минут 15',
  tickets_ready: 'Билеты и ваучер на почте. После поездки соберём отчёт',
  in_trip: 'Документы и бронь под рукой',
};

export function MyTrips({ states, onOpen, onNew }: { states: TripState[]; onOpen: (id: string) => void; onNew: () => void }) {
  const [filter, setFilter] = useState('Все');
  const [report, setReport] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [document, setDocument] = useState<(typeof pastTrips)[number]>();
  const groups = ['Активные', 'Черновики', 'Прошедшие'];
  const groupOf = (trip: Trip) => trip.status === 'draft' ? 'Черновики' : ['closed', 'cancelled'].includes(trip.status) ? 'Прошедшие' : 'Активные';
  const displayedGroups = groups.filter((group) => group === 'Прошедшие' || states.some(({ trip }) => groupOf(trip) === group));
  const demoSpent = 123900;
  return <main className="container"><div className="workflow-card-foot"><div className="screen-title"><h1>Мои поездки</h1><p>Текущие заявки, черновики и отчёты</p></div>
    <Button onClick={onNew}>Новая поездка</Button></div>
    <div className="columns status-columns"><div className="stack">
      <div className="chips my-trip-filters">{['Все', ...displayedGroups].map((name) => <Chip key={name} selected={filter === name} onClick={() => setFilter(name)}>{name}{name !== 'Все' && ' ' + (states.filter(({ trip }) => groupOf(trip) === name).length + (name === 'Прошедшие' ? pastTrips.length : 0))}</Chip>)}</div>
      {displayedGroups.filter((name) => filter === 'Все' || !displayedGroups.includes(filter) || name === filter).map((group) => <section key={group} className="stack my-trip-list"><h2>{group}</h2>
        {states.filter(({ trip }) => groupOf(trip) === group).map(({ trip }) => <article className="card stack" key={trip.id}>
          <div className="workflow-card-foot"><div className="card-heading"><IconTile name="plane" /><div><h2 className="my-trip-name">{cityOf(trip).name}<Badge tone="info">{tripLabels[trip.status]}</Badge></h2>
            <small>{tripDates(trip)}, {trip.form.purpose.toLowerCase()}</small></div></div><strong>{rub(trip.totals.total)}</strong></div>
          <TripStepper active={tripProgress[trip.status]} />
          <div className="workflow-card-foot my-trip-foot"><small>{tripHints[trip.status] ?? ''}</small>
            <Button small tone="secondary" onClick={() => onOpen(trip.id)}>{trip.status === 'draft' ? 'Продолжить' : 'Открыть'}</Button></div></article>)}
        {group === 'Прошедшие' && pastTrips.map((item) => <article className="card stack" key={item.id}>
          <div className="workflow-card-foot"><div className="card-heading"><IconTile name="plane" /><div><h2>{item.city}</h2><small>{item.details}</small></div>
            <Badge tone={item.report === 'pending' && !confirmed ? 'warning' : 'neutral'}>{item.report === 'pending' && !confirmed ? 'Ждёт отчёта' : 'Закрыта'}</Badge>
          </div><strong>{rub(item.total)}</strong></div>
          <TripStepper active={item.report === 'pending' && !confirmed ? 4 : 5} />
          <div className="workflow-card-foot"><small>{item.report === 'pending' && !confirmed ? 'Собрали отчёт из броней, нужно подтвердить' : 'Отчёт принят'}</small>
            <Button tone="secondary" small onClick={() => item.report === 'pending' && !confirmed ? setReport(true) : setDocument(item)}>
              {item.report === 'pending' && !confirmed ? 'Подтвердить отчёт' : 'Документы'}</Button></div>
        </article>)}
      </section>)}
    </div><aside className="stack"><section className="card stack"><h2>В 2026 году</h2><div className="summary-line"><span>Потрачено</span><strong>{rub(demoSpent)}</strong></div>
      <div className="summary-line"><span>В лимите</span><strong>5 из 6</strong></div><div className="summary-line"><span>Суточные</span><strong>{rub(10500)}</strong></div>
      <div className="summary-line"><span>Отчёты</span><strong>{confirmed ? 'Подтверждены' : '1 ждёт подтверждения'}</strong></div></section>
      <section className="card stack"><h2>Ваши лимиты</h2><small>Специалист, согласует Ирина</small><div className="summary-line"><span>Отель</span><strong>до 5 000 ₽ за ночь</strong></div>
        <div className="summary-line"><span>Билет до 2 часов</span><strong>до 9 000 ₽</strong></div><div className="summary-line"><span>Суточные</span><strong>700 ₽ в день</strong></div>
        <ButtonLink to="/rules">Все правила</ButtonLink></section></aside>
    </div>
    {report && <Modal title="Отчёт по поездке в Минск" onClose={() => setReport(false)}><p>Собрали отчёт из броней. Проверьте сумму {rub(21900)}.</p><Button onClick={() => { setConfirmed(true); setReport(false); }}>Подтвердить отчёт</Button></Modal>}
    {document && <Modal title={'Документы · ' + document.city} onClose={() => setDocument(undefined)}><p>{document.details}</p><strong>{rub(document.total)}</strong></Modal>}
  </main>;
}
