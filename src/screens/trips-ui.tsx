import { HotelGallery, hotelPhotos } from '../components/HotelGallery';
import { Fragment, lazy, Suspense, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Banner, Breadcrumbs, Button, ButtonLink, Chip, Disclosure, Icon, IconTile, Modal, Notification, Progress, TripTotal } from '../components/ui';
import { dateLabel, daysLabel, formatRange, nightsLabel } from '../data/calendar';
import { hotels as mapHotels, rub } from '../data/trip';
import { airline, catalogForDates, demoCatalog, displayFlightNumber, noHotelLabels } from '../domain/demo-data';
import { flightWindows, localDateTime } from '../domain/policy';
import { canResubmit, type Action, type Result } from '../domain/trip';
import type { Step } from '../demo/scenarios';
import type { Flight, Hotel, NoHotelReason, Trip, TripState } from '../domain/types';

const HotelMap = lazy(() => import('../components/HotelMap').then(({ HotelMap }) => ({ default: HotelMap })));
export type Dispatch = (action: Action) => Result;
export const cityOf = (trip: Pick<Trip, 'form'>) => demoCatalog.cities.find((city) => city.id === trip.form.cityId)!;
export const localClock = (at: string, zone = 'Europe/Moscow') => localDateTime(at, zone).slice(11);
export const tripRange = (trip: Pick<Trip, 'form'>) => ({
  start: localDateTime(trip.form.meetingAt, cityOf(trip).timeZone).slice(0, 10),
  end: localDateTime(trip.form.backAt, cityOf(trip).timeZone).slice(0, 10),
});
export const tripDates = (trip: Trip) => formatRange(tripRange(trip));
export const noHotelText = (trip: Trip) => trip.noHotelReason === 'other' ? trip.noHotelOther : trip.noHotelReason ? noHotelLabels[trip.noHotelReason] : undefined;
export const perDiemCaption = ({ limits, totals }: Pick<Trip, 'limits' | 'totals'>) =>
  daysLabel(limits.nights + 1) + ', ' + rub(totals.perDiem);
const inCity = { kazan: 'Казань', tobolsk: 'Тобольск', novosibirsk: 'Новосибирск' };

export function TripHeading({ trip, title, step, crumb, subtitle }: {
  trip: Trip; title: string; step?: 2 | 3; crumb?: string; subtitle?: string;
}) {
  return <div className="screen-title">
    <Breadcrumbs>{crumb === 'Новая поездка' ? crumb : crumb ? <><Link to="/trip">Новая поездка</Link><Icon name="separator" />{crumb}</> : cityOf(trip).name + ', ' + tripDates(trip)}</Breadcrumbs>
    <h1>{title}</h1>
    <p>{subtitle ?? (cityOf(trip).name + ', ' + tripDates(trip) + ', ' + trip.form.purpose.toLowerCase() + ' в ' + localClock(trip.form.meetingAt, cityOf(trip).timeZone))}</p>
    {step && <Progress label={step === 2 ? 'Подборка' : 'Отправка'} step={step} />}
  </div>;
}

export function MoneyTotal({ trip }: { trip: Trip }) {
  return <TripTotal booking={rub(trip.totals.booking)} perDiem={rub(trip.totals.perDiem)} total={rub(trip.totals.total)} />;
}

export function EmployeeTripTotal({ total }: { total: number }) {
  return <div className="summary-line workflow-summary-total"><span>Поездка</span><strong>{rub(total)}</strong></div>;
}

export function Ticket({ flight, trip, onSelect, selected = false }: {
  flight: Flight; trip: Trip; onSelect?: () => void; selected?: boolean;
}) {
  const awayZone = cityOf(trip).timeZone;
  const fromZone = flight.dir === 'out' ? 'Europe/Moscow' : awayZone;
  const toZone = flight.dir === 'out' ? awayZone : 'Europe/Moscow';
  const date = localDateTime(flight.departAt, fromZone).slice(0, 10);
  const duration = Math.round((Date.parse(flight.arriveAt) - Date.parse(flight.departAt)) / 60000);
  const direction = flight.dir === 'out' ? 'Билет туда' : 'Билет обратно';
  const dateText = dateLabel(date, { weekday: 'short', day: 'numeric', month: 'short' });
  const price = rub(flight.price);
  const number = displayFlightNumber(flight);
  return <article className={'workflow-ticket' + (selected ? ' workflow-ticket-selected' : '')} aria-label={onSelect ? undefined : direction}>
    <div className="workflow-ticket-main">
      <div className="workflow-ticket-label"><span><img className="workflow-carrier-logo" src="/icons/aeroflot.png" alt="" />{airline}</span><small>{number} · эконом</small></div>
      <div className="workflow-ticket-route">
        <div><strong>{localClock(flight.departAt, fromZone)}</strong><small>{flight.from}</small></div>
        <div className="workflow-ticket-duration"><small>{Math.floor(duration / 60)} ч {duration % 60} мин</small><span /></div>
        <div><strong>{localClock(flight.arriveAt, toZone)}</strong><small>{flight.to}</small></div>
      </div>
    </div>
    <div className="workflow-ticket-stub"><small>{dateText}</small><strong>{price}</strong></div>
    {onSelect && <button className="workflow-ticket-hit" type="button" onClick={onSelect}
      aria-label={direction + ', ' + number + ', эконом, ' + dateText + ', ' + flight.from + ' ' + localClock(flight.departAt, fromZone)
        + ' — ' + flight.to + ' ' + localClock(flight.arriveAt, toZone) + ', ' + price + (selected ? ', текущий рейс' : '')} />}
  </article>;
}

export function Tickets({ trip }: { trip: Trip }) {
  return <div className="stack">{[trip.flightOut, trip.flightBack].map((flight) => flight && <Ticket key={flight.id} flight={flight} trip={trip} />)}</div>;
}

export function flightReplacementText(trip: Trip, before: Flight, after: Flight, selected: boolean) {
  const city = cityOf(trip);
  const departureZone = after.dir === 'out' ? 'Europe/Moscow' : city.timeZone;
  const arrivalZone = after.dir === 'out' ? city.timeZone : 'Europe/Moscow';
  const date = localDateTime(after.departAt, departureZone).slice(0, 10);
  const sameDay = localDateTime(before.departAt, departureZone).startsWith(date);
  const when = sameDay ? 'в тот же день' : dateLabel(date, { day: 'numeric', month: 'long' });
  const price = before.price === after.price ? 'Цена та же.' : 'Новая цена — ' + rub(after.price) + '.';
  const clearsMeeting = after.dir === 'out' && Date.parse(after.arriveAt) <= flightWindows(trip.form, city).latestArrival;
  const meetingText = clearsMeeting ? ', к встрече в ' + localClock(trip.form.meetingAt, city.timeZone) + ' успеваете' : '';
  return (selected ? 'Подставили ' : 'Есть ') + displayFlightNumber(after) + ' ' + when
    + ': прилёт в ' + localClock(after.arriveAt, arrivalZone) + meetingText + '. ' + price;
}

function FlightAvailability({ trip, flight, replacement, selected = false }: {
  trip: Trip; flight: Flight; replacement: Flight; selected?: boolean;
}) {
  return <Notification tone={selected ? 'info' : 'warning'} title={'Билеты на рейс ' + displayFlightNumber(flight) + ' закончились'}>
    {flightReplacementText(trip, flight, replacement, selected)}{!selected && ' Нажмите «Заменить», чтобы выбрать рейс.'}
  </Notification>;
}

function AppLimit({ title, value, max }: { title: string; value: number; max: number }) {
  return <div className={'limit' + (value > max ? ' over' : '')}><div><span>{title}</span>
    <strong>{rub(value).replace(' ₽', '')} из {rub(max)}</strong></div><progress aria-label={title} value={Math.min(value, max)} max={max || 1} /></div>;
}

function TripLimits({ trip }: { trip: Trip }) {
  return <>
    <AppLimit title="Билеты" value={trip.totals.flights} max={trip.limits.flights} />
    {trip.hotel ? <AppLimit title="Отель" value={trip.totals.hotel} max={trip.limits.hotel} /> : <div className="summary-line"><span>Отель</span><strong>Без отеля</strong></div>}
  </>;
}

function CostAside({ trip, dispatch, hotelReplaced, primary, returned, showPrices }: {
  trip: Trip; dispatch: Dispatch; hotelReplaced: boolean; primary: ReactNode; returned?: boolean; showPrices?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const overLimit = trip.zone !== 'in';
  const noHotel = trip.hotel === null && Boolean(trip.noHotelReason);
  const customReason = noHotel && trip.noHotelReason === 'other';
  const text = overLimit ? trip.overLimitReason
    : noHotel ? noHotelText(trip) : hotelReplaced ? trip.comment : undefined;
  const canEdit = overLimit || customReason || (hotelReplaced && !noHotel);

  function saveComment(text: string) {
    const action = overLimit ? { type: 'setOverLimitReason' as const, text }
      : customReason ? { type: 'setNoHotelReason' as const, reason: 'other' as const, text }
        : { type: 'setComment' as const, text };
    if (dispatch(action).ok) setEditing(false);
  }
  return <aside className="stack">
    {returned ? <Banner image="returned-hotel" title="Осталось решить с отелем" caption="Замените отель, остальное Ирина уже согласовала" light />
      : showPrices && trip.zone === 'in' ? <Banner image="limit" title="Всё в лимите" caption={trip.hotel === null ? 'Без отеля. Причину Ирина увидит в заявке' : 'Причина не нужна, Ирине хватит одной кнопки'} />
        : null}
    <section className="card workflow-summary">
      <EmployeeTripTotal total={trip.totals.total} />
      <TripLimits trip={trip} />
      {(canEdit || text) && <div className="workflow-comment"><div><strong>Комментарий</strong>
        {canEdit && <button type="button" className="workflow-comment-edit" onClick={() => setEditing(true)}>{text ? 'Изменить' : 'Добавить'}</button>}</div>{text && <p>{text}</p>}</div>}
      <div className="summary-line"><span>Суточные</span><strong>{rub(trip.totals.perDiem)}</strong></div>
      <div className="summary-line summary-manager"><span>Согласует</span><strong>Ирина Соколова</strong></div>
      {primary}
      {!showPrices && <small>{returned ? 'Кнопка станет активной, когда отель заменён' : 'Пока руководитель не ответил, заявку можно поменять или отозвать'}</small>}
    </section>
    {editing && canEdit && <TextDialog title={customReason && !overLimit ? 'Почему отель не нужен?' : 'Комментарий'}
      label={customReason && !overLimit ? 'Причина' : 'Комментарий для руководителя'} initial={text}
      min={customReason && !overLimit ? 3 : 1} limit={customReason && !overLimit ? 300 : 500}
      onClose={() => setEditing(false)} onSave={saveComment} />}
  </aside>;
}

function Allowances({ trip, inline = false }: { trip: Trip; inline?: boolean }) {
  return <div className={inline ? 'card-heading' : 'card card-heading'}>
    <IconTile name="wallet" />
    <div><h2>Суточные</h2>
      <small>{daysLabel(trip.limits.nights + 1)} по {rub(trip.limits.perDiem)}, начислим на карту после согласования</small>
    </div>
    <strong className="per-diem-amount">{rub(trip.totals.perDiem)}</strong>
  </div>;
}

function TripTerms({ trip }: { trip: Trip }) {
  return <Disclosure className="trip-terms" icon="doc" title="Условия командировки" description="Как считаются лимиты и суточные, что делать, если планы поменялись">
    Билеты до {rub(trip.limits.flights)}, отель до {rub(trip.limits.hotelPerNight)} за ночь. Суточные {rub(trip.limits.perDiem)} в день.
    <Link to="/rules"> Все правила</Link>
  </Disclosure>;
}

const hotelInfo: Record<string, { reviews: string; tags: string[] }> = {
  azimut: { reviews: '2 140 отзывов', tags: ['Завтрак', 'Фитнес', 'Поздний выезд'] },
  suvar: { reviews: '128 отзывов', tags: ['Кухня', 'Wi-Fi', 'Стирка'] },
  tatarstan: { reviews: '860 отзывов', tags: ['Без завтрака', 'Wi-Fi'] },
  suleiman: { reviews: '1 320 отзывов', tags: ['Завтрак', 'Спа', 'Тихие номера'] },
};

function HotelMapDialog({ hotel, onClose }: { hotel: Hotel; onClose: () => void }) {
  const marker = mapHotels.find((item) => item.id === hotel.id);
  return <Modal title={hotel.name} className="hotel-map-dialog" onClose={onClose} footer={(close) =>
    <footer><small>{marker && hotel.minutesToOffice ? 'Пунктир: ' + hotel.minutesToOffice + ' мин до офиса' : hotel.address}</small>
      <Button tone="secondary" onClick={close}>Закрыть</Button></footer>}>
    {marker ? <Suspense fallback={<div className="map-placeholder" aria-busy="true" />}><HotelMap markers={[marker]} selected={marker.id}
      onSelect={() => {}} inDialog /></Suspense> : <p>Карта для этого отеля недоступна</p>}
  </Modal>;
}

export function ReadyHotel({ trip, remove, travelling = false }: { trip: Trip; remove?: () => void; travelling?: boolean }) {
  const hotel = trip.hotel!;
  const [photo, setPhoto] = useState<number>();
  const [mapOpen, setMapOpen] = useState(false);
  const photos = hotelPhotos(hotel);
  const info = hotelInfo[hotel.id];
  const secondaryPhoto = photos.length > 1 ? 1 : 0;
  const listing = demoCatalog.hotels.find(({ id }) => id === hotel.id);
  const tags = hotel.id === 'azimut' ? ['Завтрак', 'Wi-Fi', 'Фитнес', 'Поздний выезд'] : info?.tags;
  return <section className="card workflow-ready-hotel">
    {photos.length > 0 && <div className="workflow-gallery">
      <button type="button" className="workflow-gallery-main" aria-label="Открыть фотографии отеля" onClick={() => setPhoto(0)}><img src={photos[0].full} alt={hotel.name} /></button>
      <button type="button" onClick={() => setPhoto(secondaryPhoto)} aria-label={secondaryPhoto ? "Ещё фото" : "Фото отеля"}><img src={photos[secondaryPhoto].preview} alt="" /><span>{secondaryPhoto ? "+" + (photos.length - 1) + " фото" : "Фото"}</span></button>
      <button type="button" onClick={() => setMapOpen(true)}><img src="/art/map.jpg" alt="" /><Icon name="pin" className="workflow-hotel-map-pin" /><span>На карте</span></button>
    </div>}
    <div className="workflow-hotel-title"><div>
      <h2>{hotel.name}
        {listing?.supplierUrl && <a className="workflow-hotel-external" href={listing.supplierUrl} target="_blank" rel="noopener noreferrer" aria-label={'Страница отеля «' + hotel.name + '»'}><Icon name="hotel-external-link" /></a>}
        {hotel.stars && <span className="stars">{'★'.repeat(hotel.stars)}</span>}
      </h2>
      <div className="hotel-rating">{hotel.rating && <Badge tone="success">★ {String(hotel.rating).replace('.', ',')}</Badge>}
        {info && (listing?.supplierReviewsUrl
          ? <a href={listing.supplierReviewsUrl} target="_blank" rel="noopener noreferrer">{info.reviews}</a>
          : <small>{info.reviews}</small>)}
      </div>
      {hotel.address && <p className="workflow-hotel-address"><Icon name="pin" />{hotel.address}</p>}
      <div className="chips">{tags?.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>
    </div><div className="workflow-hotel-price"><strong>{rub(trip.totals.hotel)}</strong><small>{rub(hotel.pricePerNight)} за ночь · {nightsLabel(trip.limits.nights)}</small>
      <Badge tone={trip.totals.overHotel ? 'warning' : 'success'}>{trip.totals.overHotel ? '+' + Math.round(100 * trip.totals.overHotel / trip.limits.hotel) + '% к лимиту' : 'В лимите'}</Badge>
    </div></div>
    <div className="workflow-hotel-foot"><div className="workflow-hotel-facts">
      {hotel.id === 'azimut' && <small><Icon name="hotel-clock" />Заезд с 14:00, выезд до 12:00</small>}
      {hotel.minutesToOffice && <small><Icon name="hotel-walk" />{hotel.minutesToOffice} мин. до офиса</small>}
    </div><div className="actions">
      {remove && <Button tone="secondary" small onClick={remove}>Отель не нужен</Button>}
      {travelling && <Button tone="secondary" small onClick={() => setMapOpen(true)}>Маршрут</Button>}
      {!trip.pending && <Link className="button secondary small" to={travelling ? "/hotels?change=1" : "/hotels"}>Заменить</Link>}
    </div></div>
    {mapOpen && <HotelMapDialog hotel={hotel} onClose={() => setMapOpen(false)} />}
    {photo !== undefined && <HotelGallery hotel={hotel} start={photo} reviews={info?.reviews} onClose={() => setPhoto(undefined)} />}
  </section>;
}

function TextDialog({ title, label, initial = '', limit = 500, min = 1, caption, button = 'Сохранить', onSave, onClose }: {
  title: string; label: string; initial?: string; limit?: number; min?: number; caption?: string; button?: string; onSave: (text: string) => void; onClose: () => void;
}) {
  const [text, setText] = useState(initial);
  const [touched, setTouched] = useState(false);
  return <Modal title={title} onClose={onClose}>
    {caption && <p>{caption}</p>}
    <form className="stack" onSubmit={(event) => {
      event.preventDefault(); setTouched(true);
      if (text.trim().length >= min && text.trim().length <= limit) onSave(text.trim());
    }}><label><small>{label}</small><textarea autoFocus value={text} onChange={(event) => setText(event.target.value)} /></label>
      {touched && text.trim().length < min && <small role="alert" className="field-error">Напишите причину</small>}
      {text.trim().length > limit && <small role="alert" className="field-error">Сократите до {limit} символов</small>}
      <Button type="submit">{button}</Button>
    </form>
  </Modal>;
}

function Alternatives({ trip, dispatch }: { trip: Trip; dispatch: Dispatch }) {
  if (!trip.alternatives) return null;
  return <section className="card stack"><h2>Ближайшие варианты</h2>
    {trip.alternatives.map((option, index) => <div className="detail-row" key={index}><IconTile name={option.hotel?.id !== trip.hotel?.id ? 'hotel' : 'plane'} />
      <div><strong>{option.hotel?.id !== trip.hotel?.id ? option.hotel?.name : option.flightOut?.to}</strong>
        <small>{option.hotel?.id !== trip.hotel?.id && option.hotel ? rub(option.hotel.pricePerNight) + ' за ночь' : option.flightOut && localClock(option.flightOut.departAt) + ' · ' + rub(option.flightOut.price)}</small></div>
      <Button tone="secondary" small onClick={() => dispatch({ type: 'pickAlternative', index })}>Взять</Button></div>)}
    {!trip.alternatives.length && <p>Пока нет доступных вариантов в лимите</p>}
  </section>;
}

function hasChangedHotel({ trip, history }: TripState) {
  return Boolean(trip.hotel && history.some((event) => event.before?.hotel
    && event.before.hotel.id !== trip.hotel?.id && event.after.hotel?.id === trip.hotel?.id));
}

export function Selection({ state, dispatch, openReview, checkPrice, phase, guided, onGuideAdvance }: {
  state: TripState; dispatch: Dispatch; openReview: () => void; checkPrice: () => void; phase?: string; guided?: Step; onGuideAdvance: () => void;
}) {
  const { trip } = state;
  const [modal, setModal] = useState<'other' | 'flight' | undefined>(guided?.edit);
  const [submitted, setSubmitted] = useState(guided?.error === 'no-hotel');
  const reasonGroup = useRef<HTMLDivElement>(null);
  const missingReason = submitted && trip.hotel === null && !trip.noHotelReason;
  const bookedFlights = [trip.flightOut, trip.flightBack].filter((flight) => flight !== undefined);
  const replacementFlights = (trip.alternatives ?? []).flatMap((option, alternativeIndex) =>
    [option.flightOut, option.flightBack].flatMap((flight) =>
      flight && !bookedFlights.some(({ id }) => id === flight.id) ? [{ flight, alternativeIndex }] : []));
  const flightGone = replacementFlights.length > 0;
  const flightChoices = !flightGone && modal === 'flight'
    ? catalogForDates(trip.form).flights.filter((flight) => !flight.id.endsWith('-eve'))
      .map((flight) => ({ flight, alternativeIndex: undefined }))
    : replacementFlights;
  const selectReason = (reason: NoHotelReason) => {
    if (reason === 'other' && guided?.error) onGuideAdvance();
    else if (reason === 'other') setModal('other'); else dispatch({ type: 'setNoHotelReason', reason });
  };
  return <main className="container selection-screen">
    <TripHeading title={'Поездка в ' + inCity[trip.form.cityId as keyof typeof inCity] + ' собрана'} trip={trip} step={2} crumb="Новая поездка"
      subtitle={tripDates(trip) + ', ' + trip.form.purpose.toLowerCase() + ' в ' + localClock(trip.form.meetingAt, cityOf(trip).timeZone)} />
    <div className="columns booking-columns">
      <div className="stack">
        {phase === 'updated' && <Notification tone="info" title="Цена изменилась">Отель подорожал на {rub(trip.totals.booking - (trip.previousBooking ?? trip.totals.booking))}, но всё ещё в лимите</Notification>}
        <section className="card stack">
          <div className="card-heading"><IconTile name="plane" /><h2>Перелёты</h2><strong>{rub(trip.totals.flights)}</strong></div>
          <div className="stack">{bookedFlights.map((flight) => {
            const options = replacementFlights.filter((option) => option.flight.dir === flight.dir);
            const replacement = (options.find((option) => option.flight.price === flight.price) ?? options[0])?.flight;
            return <Fragment key={flight.id}><Ticket flight={flight} trip={trip} />
              {replacement && <FlightAvailability trip={trip} flight={flight} replacement={replacement} />}
            </Fragment>;
          })}</div>
          <div className="workflow-card-foot"><small>Прилёт к встрече, вылет после окончания</small><Button small tone="secondary" onClick={() => setModal('flight')}>Заменить</Button></div>
        </section>
        {!flightGone && <Alternatives trip={trip} dispatch={dispatch} />}
        {trip.hotel ? <ReadyHotel trip={trip} remove={() => { dispatch({ type: 'removeHotel' }); setSubmitted(false); }} />
          : <section className="card stack" ref={reasonGroup}>
            <div className="workflow-card-foot"><div className="card-heading"><IconTile name="hotel" /><div>
              <h2>{trip.hotel === null ? 'Отель не нужен' : 'Отель не выбран'}</h2><small>{trip.hotel === null ? 'Отметьте причину, её увидит руководитель' : 'Выберите отель или укажите, почему он не нужен'}</small>
            </div></div><ButtonLink to="/hotels">{trip.hotel === null ? 'Вернуть отель' : 'Выбрать отель'}</ButtonLink></div>
            {trip.hotel === null ? <div className={'chips no-hotel-reasons' + (missingReason ? ' workflow-invalid-chips' : '')}>
              {Object.entries(noHotelLabels).map(([reason, label]) => <Chip key={reason} selected={trip.noHotelReason === reason} onClick={() => selectReason(reason as NoHotelReason)}>{label}</Chip>)}
            </div> : <Button small tone="ghost" onClick={() => dispatch({ type: 'removeHotel' })}>Отель не нужен</Button>}
            {missingReason && <small role="alert" className="field-error">Выберите причину, чтобы отправить заявку</small>}
            {trip.noHotelOther && <Button small tone="ghost" onClick={() => setModal('other')}>Изменить</Button>}
          </section>}
        <Allowances trip={trip} /><TripTerms trip={trip} />
      </div>
      <CostAside trip={trip} dispatch={dispatch} hotelReplaced={hasChangedHotel(state)} showPrices
        primary={<Button className="block" disabled={phase === 'checking' || Boolean(trip.alternatives)} onClick={() => {
          if (trip.hotel === null && !trip.noHotelReason) {
            if (guided?.hint === 'Попробуйте отправить заявку без причины') { onGuideAdvance(); return; }
            setSubmitted(true); reasonGroup.current?.scrollIntoView({ block: 'center', behavior: 'instant' }); return;
          }
          if (trip.hotel === undefined && trip.limits.nights) {
            reasonGroup.current?.scrollIntoView({ block: 'center', behavior: 'instant' }); return;
          }
          if (phase === 'updated') checkPrice(); else openReview();
        }}>{phase === 'checking' ? 'Проверяем цены и места…' : phase === 'updated' ? 'Проверить и отправить' : 'Отправить на согласование'}</Button>} />
    </div>
    {modal === 'other' && <TextDialog title="Другая причина" label="Причина" caption="Напишите, почему отель не нужен. Руководитель увидит это в заявке." button="Сохранить причину" initial={trip.noHotelOther} limit={300} min={3} onClose={() => setModal(undefined)}
      onSave={(text) => { dispatch({ type: 'setNoHotelReason', reason: 'other', text }); setModal(undefined); }} />}
    {modal === 'flight' && <Modal title="Выберите рейс" plainClose onClose={() => setModal(undefined)}>
      {flightChoices.map(({ flight, alternativeIndex }, index, list) => <div className="stack" key={flight.id + '-' + alternativeIndex}>
        {list[index - 1]?.flight.dir !== flight.dir && <small className="workflow-flight-group">{(flight.dir === 'out' ? 'Туда, ' : 'Обратно, ') + new Date(flight.departAt).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'Europe/Moscow' })}</small>}
        <Ticket flight={flight} trip={trip} selected={bookedFlights.some(({ id }) => id === flight.id)} onSelect={() => {
          const action = alternativeIndex === undefined
            ? { type: 'selectFlight' as const, flightId: flight.id }
            : { type: 'pickAlternative' as const, index: alternativeIndex };
          if (dispatch(action).ok) setModal(undefined);
        }} /></div>)}
    </Modal>}
  </main>;
}

export function HotelsScreen({ trip, choose, mapOpen, mode = 'select', remove, reserve, mapOnly, over = false, changeError }: {
  trip: Trip; choose: (hotel: Hotel, reason?: string) => void; mapOpen: boolean;
  mode?: 'select' | 'add' | 'change' | 'availability'; remove?: () => void;
  reserve?: (index: number) => void; mapOnly?: boolean; over?: boolean; changeError?: string;
}) {
  const filters = ['Ближе к встрече', 'Дешевле', 'С завтраком', 'Только в лимите'];
  const [filter, setFilter] = useState(filters[0]);
  const [galleryHotel, setGalleryHotel] = useState<Hotel>();
  const [focused, setFocused] = useState(mode === 'availability' ? trip.alternatives?.[0]?.hotel?.id ?? null : trip.hotel?.id ?? null);
  const [expanded, setExpanded] = useState(over);
  const [warning, setWarning] = useState<Hotel | undefined>(over ? trip.hotel ?? undefined : undefined);
  const [cause, setCause] = useState(over ? 'Встречи каждое утро, такси не нужно' : '');
  const [choseCause, setChoseCause] = useState('');
  const cards = useRef<Record<string, HTMLElement | null>>({});
  const options = demoCatalog.hotels.filter((hotel) => hotel.cityId === trip.form.cityId && hotel.available
    && (filter !== 'С завтраком' || hotel.breakfast)
    && (filter !== 'Только в лимите' || hotel.pricePerNight <= trip.limits.hotelPerNight));
  const normal = options.filter((hotel) => hotel.pricePerNight <= trip.limits.hotelPerNight);
  if (filter === 'Дешевле') normal.sort((a, b) => a.pricePerNight - b.pricePerNight);
  const expensive = options.filter((hotel) => !normal.includes(hotel));
  const selected = options.find((hotel) => hotel.id === focused);
  const proposed = selected ? trip.totals.total - trip.totals.hotel + selected.pricePerNight * trip.limits.nights : undefined;
  const availabilityIndex = trip.alternatives?.findIndex((option) => option.hotel?.id === focused) ?? -1;
  function pick(hotel: Hotel) {
    if (mapOnly) { setFocused(hotel.id); return; }
    if (mode === 'availability') { setFocused(hotel.id); return; }
    if (mode === 'add' && hotel.pricePerNight > trip.limits.hotelPerNight) return;

    if (hotel.pricePerNight > trip.limits.hotelPerNight * 1.1) { setWarning(hotel); setCause(''); }
    else if (mode === 'select') choose(hotel);
    else { setFocused(hotel.id); setChoseCause(''); }
  }
  function card(hotel: Hotel) {
    const cover = hotelPhotos(hotel)[0];
    return <article key={hotel.id} className={'hotel-card card' + (focused === hotel.id ? ' hotel-selected' : '')}
      ref={(node) => { cards.current[hotel.id] = node; }}>
      {cover ? <button className="hotel-photo" type="button" aria-label={'Фото отеля «' + hotel.name + '»'} onClick={() => setGalleryHotel(hotel)}><img src={cover.full} alt="" loading="lazy" /></button> : <div className="hotel-photo hotel-photo-empty"><IconTile name="hotel" /></div>}
      <div className="hotel-copy"><h2>{hotel.name} {hotel.stars && <span className="stars">{'★'.repeat(hotel.stars)}</span>}</h2>
        {hotel.rating && <div className="hotel-rating"><Badge tone="success">★ {String(hotel.rating).replace('.', ',')}</Badge>
          {hotel.supplierReviewsUrl ? <a href={hotel.supplierReviewsUrl} target="_blank" rel="noopener noreferrer">{hotelInfo[hotel.id]?.reviews}</a> : <small>{hotelInfo[hotel.id]?.reviews}</small>}</div>}
        <div className="hotel-meta"><div className="chips">{hotelInfo[hotel.id]?.tags.map((item) => <span key={item} className="tag">{item}</span>)}</div>
          {hotel.address && <small><Icon name="pin" /> {hotel.address}{hotel.minutesToOffice ? ', ' + hotel.minutesToOffice + ' мин пешком до офиса' : ''}</small>}</div>
      </div>
      <div className="hotel-price"><strong>{rub(hotel.pricePerNight)}</strong><small>{rub(hotel.pricePerNight * trip.limits.nights)} за {nightsLabel(trip.limits.nights)}</small>
        <Button tone="secondary" small onClick={() => pick(hotel)}>{mapOnly ? 'На карте' : focused === hotel.id ? 'Выбрано' : 'Выбрать'}</Button></div>
    </article>;
  }
  return <main className="container">
    {mode === 'availability' ? <Breadcrumbs>{cityOf(trip).name}, {tripDates(trip)} <Icon name="separator" /> Замена отеля</Breadcrumbs>
      : <TripHeading title="Выберите отель" trip={trip} step={2} crumb="Выбор отеля" subtitle={cityOf(trip).name + ', ' + nightsLabel(trip.limits.nights) + ', ' + tripDates(trip) + '. Сначала ближайшие к месту встречи'} />}
    <div className="columns booking-columns"><div className="stack">
      <div className="chips">{filters.map((name) => <Chip key={name} selected={name === filter} onClick={() => setFilter(name)}>{name}</Chip>)}</div>
      {mode === 'availability' && <section className="card workflow-card-foot">
        <div className="card-heading"><IconTile name="hotel" /><div>
          <strong>{trip.hotel ? 'В ' + trip.hotel.name + ' закончились номера' : 'Отель закончился'}</strong>
          <small>Пока бронировали, номера разобрали. Выберите похожий отель ниже, забронируем без повторного согласования.</small>
        </div></div><Badge tone="warning">Закончилось</Badge>
      </section>}
      {normal.filter((hotel) => mode !== 'availability' || trip.alternatives?.some((option) => option.hotel?.id === hotel.id)).map(card)}
      {mode !== 'availability' && mode !== 'add' && expensive.length > 0 && <button className="card workflow-expensive-toggle" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <span><strong>{expensive.length === 1 ? 'Ещё 1 отель ближе к встрече, но дороже лимита' : 'Отели дороже лимита'}</strong>
        <small>Взять его можно, понадобится причина для руководителя</small></span><Icon name="chevron" />
      </button>}
      {expanded && mode !== 'add' && mode !== 'availability' && expensive.map(card)}
    </div><aside className={'stack' + (mapOpen ? ' workflow-map-target' : '')}>
      {trip.form.cityId === 'kazan' && <Suspense fallback={<div className="card map-placeholder" />}><HotelMap selected={focused} markers={mapHotels.filter((hotel) => options.some((item) => item.id === hotel.id))} onSelect={(id) => {
        setFocused(id); if (expensive.some((hotel) => hotel.id === id)) setExpanded(true);
        requestAnimationFrame(() => cards.current[id]?.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
      }} /></Suspense>}
      <section className="card stack"><div className="summary-line"><span>Поездка сейчас</span><strong>{rub(trip.totals.total)}</strong></div>
        {mode !== 'select' && proposed !== undefined && <div className="summary-line"><span>{mode === 'add' ? 'С отелем' : 'С новым отелем'}</span><strong>{rub(proposed)}</strong></div>}
        <AppLimit title="Отель" value={mode !== 'select' && selected ? selected.pricePerNight * trip.limits.nights : trip.totals.hotel} max={trip.limits.hotel} />
        {mode === 'availability' ? <>
          <Button disabled={availabilityIndex < 0} onClick={() => reserve?.(availabilityIndex)}>Забронировать</Button>
          <small>Разница в пределах согласованного, Ирину не спрашиваем. Бронируем сразу.</small>
        </>
          : (mode === 'change' || mode === 'add') && <>
            <Button disabled={!selected || selected.id === trip.hotel?.id} onClick={() => selected && choose(selected, choseCause || undefined)}>Отправить заявку Ирине</Button>
            {changeError && <p className="field-error" role="alert">{changeError}</p>}
            {mode === 'change' && trip.status !== 'in_trip' && <Button tone="secondary" onClick={remove}>Отель больше не нужен</Button>}
            <small>{mode === 'add' ? 'Пока Ирина не ответила, поездка остаётся без отеля. Бронируем сразу после её ответа.' : 'Пока Ирина не ответила, действует текущая бронь.'}</small>
          </>}
      </section>
    </aside></div>
    {galleryHotel && <HotelGallery hotel={galleryHotel} start={0} reviews={hotelInfo[galleryHotel.id]?.reviews} onClose={() => setGalleryHotel(undefined)} />}
    {warning && <Modal title={'Дороже лимита на ' + rub(warning.pricePerNight - trip.limits.hotelPerNight) + ' за ночь'} onClose={() => setWarning(undefined)}>
      <p>Выбрать его можно. Руководитель увидит превышение и вашу причину, поэтому согласование может занять чуть больше времени.</p>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); if (cause.trim()) { if (mode === 'select') choose(warning, cause.trim()); else { setFocused(warning.id); setChoseCause(cause.trim()); setWarning(undefined); } } }}>
        <label className="field"><small>Причина</small><input autoFocus value={cause} onChange={(event) => setCause(event.target.value)} placeholder="Встречи каждое утро, такси не нужно" maxLength={500} required /></label>
        <Button type="submit" disabled={!cause.trim()}>Оставить с причиной</Button>
      </form>
    </Modal>}
  </main>;
}

export function ReviewScreen({ state, dispatch, send, error }: {
  state: TripState; dispatch: Dispatch; send: () => void; error?: string;
}) {
  const { trip } = state;
  const returned = trip.status === 'returned';
  const replacement = state.history.slice().reverse().find((event) => event.type === 'pickAlternative'
    && event.before?.status === 'draft' && event.before.flightOut?.id !== event.after.flightOut?.id
    && event.after.flightOut?.id === trip.flightOut?.id);
  return <main className={"container review-screen" + (returned ? " returned-review" : "")}>
    <TripHeading trip={trip} title={returned ? 'Заявку вернули с комментарием' : 'Проверьте и отправьте'} step={3} crumb="Проверка"
      subtitle={returned ? 'Остальное согласовано, поменять нужно только отель' : undefined} />
    <div className="columns booking-columns"><div className="stack">
      {returned && <Notification tone="info" title="Ирина вернула заявку" action={<Link className="button secondary small" to="/hotels?return=1">Заменить отель</Link>}>«{trip.returned?.text}»</Notification>}
      <section className="card stack review-itinerary"><h2>Что в поездке</h2><Tickets trip={trip} />
        {replacement?.before?.flightOut && trip.flightOut &&
          <FlightAvailability trip={trip} flight={replacement.before.flightOut} replacement={trip.flightOut} selected />}
        <div className="card-heading"><IconTile name="hotel" /><div><h2>{trip.hotel?.name ?? 'Без отеля'}</h2>
          <small>{trip.hotel ? nightsLabel(trip.limits.nights) + (trip.hotel.minutesToOffice ? ', ' + trip.hotel.minutesToOffice + ' минут пешком до встречи' : '') : noHotelText(trip)}</small></div>
          {trip.hotel && <strong>{rub(trip.totals.hotel)}</strong>}</div>
        <Allowances trip={trip} inline />
      </section>
      <section className="card stack"><h2>Что будет дальше</h2><ol className="timeline">
        {[
          ['Руководитель согласует поездку', 'Обычно отвечает за 3 часа, пришлём пуш, когда будет решение'],
          ['Забронируем билеты и отель', 'Сразу после согласования по согласованной цене'],
          ['Пришлём билеты и ваучер', 'На почту и в раздел «Мои поездки»'],
        ].map(([title, detail], index) => <li key={title} className={!returned && index === 0 ? 'current' : 'upcoming'}><span className="step-marker" /><div><strong>{title}</strong><small>{detail}</small></div></li>)}
      </ol></section><TripTerms trip={trip} />
    </div>
    <CostAside trip={trip} dispatch={dispatch} hotelReplaced={hasChangedHotel(state)} returned={returned} primary={<>
      {error && <small className="field-error" role="alert">{error}</small>}
      <Button className="block" disabled={returned && !canResubmit(trip)} onClick={send}>{returned ? 'Отправить снова' : 'Отправить на согласование'}</Button>
    </>} />
    </div>
  </main>;
}

export { Alternatives, TextDialog };
