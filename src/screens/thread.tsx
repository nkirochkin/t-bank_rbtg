import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Icon, IconTile, IrinaAvatar, Notification } from '../components/ui';
import { dateLabel, daysLabel, nightsLabel } from '../data/calendar';
import { rub } from '../data/trip';
import { demoNow } from '../domain/demo-data';
import { localDateTime } from '../domain/policy';
import type { ChangeRequest, Message, PendingDecision, Trip, TripState } from '../domain/types';
import { tripLabels } from './journey';
import { cityOf, localClock, MoneyTotal, noHotelText, tripDates, type Dispatch } from './trips-ui';

function flightDate(at: string, zone: string) {
  const local = localDateTime(at, zone);
  return dateLabel(local.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\.$/, '') + ', ' + local.slice(11);
}

function RouteArt({ trip }: { trip: Trip }) {
  const city = cityOf(trip);
  return <div className="workflow-route-art">
    <span><small>{trip.flightOut && flightDate(trip.flightOut.departAt, 'Europe/Moscow')}</small><strong>Москва</strong></span>
    <IconTile name="plane" />
    <span><small>{trip.flightBack && flightDate(trip.flightBack.departAt, city.timeZone)}</small><strong>{city.name}</strong></span>
  </div>;
}

function CostRow({ icon, title, caption, amount, warning }: {
  icon: string; title: string; caption?: string; amount?: number; warning?: boolean;
}) {
  return <div className="detail-row thread-cost-row"><IconTile name={icon} />
    <div><strong>{title}</strong>{caption && <small>{caption}</small>}</div>
    {amount !== undefined && <span className={warning ? 'thread-over' : undefined}>{rub(amount)}</span>}
  </div>;
}

function RequestCard({ trip, corrected, time, title, subtitle, alert, actions }: {
  trip: Trip; corrected?: boolean; time: string; title?: string; subtitle?: string; alert?: ReactNode; actions?: ReactNode;
}) {
  const flights = [trip.flightOut, trip.flightBack].filter(Boolean).map((flight) => flight?.id.match(/^([A-Z]+)(\d+)/)?.slice(1).join(' ')).filter(Boolean);
  return <article className="card workflow-request">
    <RouteArt trip={trip} />
    <div className="workflow-request-body">
      <header className="thread-card-head"><img src="/art/avatar.jpg" alt="" /><div><h2>{title ?? 'Антон Мекрюгоров просит согласовать'}</h2>
        <p>{subtitle ?? trip.form.purpose + ', ' + tripDates(trip)}</p>
        {corrected && <Badge tone="info">Исправлено: отель</Badge>}
      </div><small>{time}</small></header>
      <div className="thread-costs">
        <CostRow icon="plane" title="Перелёты" caption={(flights.length ? flights.join(' и ') + ', ' : '2 рейса, ') + 'эконом'} amount={trip.totals.flights} />
        <CostRow icon="hotel" title="Отель" caption={trip.hotel ? [trip.hotel.name, nightsLabel(trip.limits.nights), trip.hotel.minutesToOffice && trip.hotel.minutesToOffice + ' минут до офиса'].filter(Boolean).join(', ') : noHotelText(trip) ?? 'Без отеля'} amount={trip.hotel ? trip.totals.hotel : undefined} warning={trip.totals.overHotel > 0} />
        <CostRow icon="wallet" title="Суточные" caption={daysLabel(trip.limits.nights + 1) + ' по ' + rub(trip.limits.perDiem)} amount={trip.totals.perDiem} />
      </div>
      <MoneyTotal trip={trip} />
      {alert ?? (trip.zone === 'in' ? <Notification tone="success" title="Всё в лимите, решение одной кнопкой">
        Билеты {rub(trip.totals.flights)} из {rub(trip.limits.flights)}{trip.hotel ? ' · отель ' + rub(trip.totals.hotel) + ' из ' + rub(trip.limits.hotel) : ''}
      </Notification> : <Notification tone="warning" title={(trip.totals.overHotel ? 'Отель выше лимита на ' : 'Билеты выше лимита на ') + rub(trip.totals.overHotel || trip.totals.overFlights)}>{trip.overLimitReason ? '«' + trip.overLimitReason + '»' : null}</Notification>)}
      {trip.comment && <p>{trip.comment}</p>}
      {actions}
    </div>
  </article>;
}

function PriceCard({ price, base, actions, time }: {
  price: Extract<PendingDecision, { kind: 'approve_price_diff' }>; base: Trip; actions?: ReactNode; time: string;
}) {
  const hotel = price.quote.hotel && base.hotel ? { ...base.hotel, pricePerNight: price.quote.hotel.pricePerNight } : base.hotel;
  const hotelCost = hotel ? hotel.pricePerNight * base.limits.nights : 0;
  const hotelDiff = hotelCost - base.totals.hotel;
  const trip = { ...base, hotel, totals: { ...base.totals, flights: price.newTotal - hotelCost, hotel: hotelCost,
    overHotel: Math.max(0, hotelCost - base.limits.hotel), booking: price.newTotal, total: price.newTotal + base.totals.perDiem } };
  const percentage = Math.round(100 * price.diff / (price.newTotal - price.diff));
  return <RequestCard trip={trip} time={time} title="Цена выросла, пока шла бронь" subtitle="Остальное уже согласовано" actions={actions}
    alert={<Notification tone="warning" title={(hotelDiff ? 'Отель подорожал на ' : 'Билеты подорожали на ') + rub(price.diff)}>
      Это +{percentage}%, больше допуска 10%. Согласуете только разницу, остальное уже согласовано.
    </Notification>} />;
}

function ChangeCard({ change, base, actions, time }: { change: ChangeRequest; base: Trip; actions?: ReactNode; time: string }) {
  const before = { ...base, ...change.before };
  const after = { ...base, ...change.after };
  const dates = change.type === 'dates' || change.type === 'city';
  const booking = base.totals.booking + change.diff;
  const flights = (after.flightOut?.price ?? 0) + (after.flightBack?.price ?? 0);
  const trip = { ...after, totals: { ...base.totals, flights, hotel: booking - flights, booking, total: booking + base.totals.perDiem } };
  return <RequestCard trip={trip} time={time} title={dates ? 'Антон просит перенести даты' : 'Антон хочет изменить отель'} subtitle={change.reason ?? trip.form.purpose} actions={actions}
    alert={<Notification tone={base.zone === 'in' ? 'success' : 'warning'} title={'Разница ' + (change.diff > 0 ? '+' : '') + rub(change.diff) + (base.zone === 'in' ? ', всё в лимите' : '')}>
      {dates ? 'Пока вы не ответили, действуют прежние даты ' + tripDates(before) : 'Пока вы не ответили, действует прежняя бронь'}
    </Notification>} />;
}

const systemText: Record<string, string> = {
  approve: 'Поездка согласована', withdraw: 'Антон отозвал заявку', completePurchase: 'Бронирование обновлено',
  approvePriceDiff: 'Ирина согласовала доплату', declinePriceDiff: 'Ирина не согласовала доплату', approveChange: 'Ирина согласовала изменение',
  declineChange: 'Поездка осталась прежней', approveAddHotel: 'Ирина согласовала отель', cancel: 'Антон отменил поездку',
  flightCancelled: 'Рейс отменили', pickAlternative: 'Выбран другой вариант',
};

function messageTime(message: Message) {
  if (message.at !== demoNow) return localClock(message.at);
  if (message.event === 'submit') return '14:32';
  if (message.event === 'approve') return '14:40';
  if (message.kind === 'price_diff_card') return '14:58';
  if (message.kind === 'change_card') return '17:05';
  return localClock(message.at);
}

function Bubble({ text, time, own, read }: { text?: string; time: string; own?: boolean; read?: boolean }) {
  return <div className={'thread-bubble' + (own ? ' outgoing' : '')}>
    <p>{text}</p>
    <small>{time} {own && <span aria-label={read ? 'Прочитано' : 'Отправлено'}>{read ? <Icon name="thread-check-double" /> : '✓'}</span>}</small>
  </div>;
}

function ThreadMessage({ message, base, manager, actions }: { message: Message; base: Trip; manager: boolean; actions?: ReactNode }) {
  const time = messageTime(message);
  if (message.kind === 'trip_card') {
    const payload = message.payload as { trip: Trip; corrected?: boolean };
    return <RequestCard trip={payload.trip} corrected={payload.corrected} actions={actions} time={time} />;
  }
  if (message.kind === 'price_diff_card') {
    return <PriceCard price={message.payload as Extract<PendingDecision, { kind: 'approve_price_diff' }>} base={base} actions={actions} time={time} />;
  }
  if (message.kind === 'change_card') {
    if (message.event === 'addHotelAfterApproval') {
      const hotel = message.payload as { name: string; pricePerNight: number };
      return <article className="card stack workflow-decision"><h2>Антон хочет добавить отель</h2><p>{hotel.name}</p>
        <div className="summary-line"><span>Отель</span><strong>{rub(hotel.pricePerNight * base.limits.nights)}</strong></div>{message.text && <p>{message.text}</p>}{actions}</article>;
    }
    return <ChangeCard change={message.payload as ChangeRequest} base={base} actions={actions} time={time} />;
  }
  if (message.kind.startsWith('system')) {
    return <>
      {message.event === 'approve' && <Bubble text="Согласовала, хорошей поездки!" time={time} own={manager} read />}
      <Notification tone={message.kind === 'system_success' ? 'success' : message.kind === 'system_warning' ? 'warning' : 'info'}
        title={systemText[message.event] || 'Поездка обновлена'}>
        {message.event === 'approve' ? 'Бронируем билеты и отель, обычно минут 15. Антон получит всё на почту' : message.text}
      </Notification>
    </>;
  }
  return <Bubble text={message.text} time={time} own={message.from === (manager ? 'irina' : 'anton')} read={message.readBy.length > 1} />;
}

const team = [
  { initials: 'СЧ', name: 'Сергей Чернюков', trip: 'Екатеринбург · 21 400 ₽', status: 'В лимите', time: '12:10', tone: 'info', unread: 1 },
  { initials: 'МК', name: 'Мария Ким', trip: 'Минск · 18 400 ₽', status: 'Согласовано', time: 'вчера', tone: 'success', unread: 0 },
  { initials: 'ДЛ', name: 'Дина Лаптева', trip: 'Спасибо, всё получила', status: 'Поездка прошла', time: 'пн', tone: 'neutral', unread: 0 },
] as const;

export function Thread({ state, inbox, dispatch, openTrip, manager = true, cabinet = false, onApprove, onDeclinePrice }: {
  state: TripState; inbox: TripState[]; dispatch: Dispatch; openTrip: (id: string) => void; manager?: boolean; cabinet?: boolean;
  onApprove: () => void; onDeclinePrice: () => void;
}) {
  const { trip, messages } = state;
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'message' | 'return' | 'decline'>('message');
  const box = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [mobileThread, setMobileThread] = useState(true);
  const [showSearch, setShowSearch] = useState(false);
  const [menu, setMenu] = useState(false);
  useLayoutEffect(() => {
    const viewport = scroll.current;
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [trip.id, messages.length, mobileThread, mode]);
  function enterMode(next: typeof mode) { setMode(next); box.current?.focus(); }

  function send() {
    if (!text.trim()) return;
    const action = mode === 'return' ? { type: 'return' as const, text, requires: 'hotel' as const }
      : mode === 'decline' ? { type: 'declineChange' as const, text } : { type: 'sendMessage' as const, text };
    if (dispatch(action).ok) { setText(''); setMode('message'); }
  }

  const pending = manager ? trip.pending : undefined;
  const kind = pending?.kind === 'approve_trip' ? 'trip_card' : pending?.kind === 'approve_price_diff' ? 'price_diff_card' : 'change_card';
  const actionable = pending ? messages.slice().reverse().find((message) => message.kind === kind)?.id : undefined;
  const decisions = pending && <div className="actions workflow-thread-decisions">
    {pending.kind === 'approve_trip' && <><Button onClick={onApprove}>Согласовать</Button><Button tone="secondary" onClick={() => enterMode('return')}>Вернуть с комментарием</Button></>}
    {pending.kind === 'approve_price_diff' && <><Button aria-label="Согласовать доплату" onClick={() => dispatch({ type: 'approvePriceDiff' })}>Согласовать +{rub(pending.diff)}</Button><Button tone="secondary" onClick={onDeclinePrice}>Вернуть Антону</Button></>}
    {pending.kind === 'approve_change' && <><Button onClick={() => dispatch({ type: 'approveChange' })}>Согласовать {pending.change.type === 'dates' ? 'перенос' : 'изменение'}</Button>
      <Button tone="secondary" onClick={() => enterMode('decline')}>Оставить как было</Button></>}
    {pending.kind === 'approve_add_hotel' && <Button onClick={() => dispatch({ type: 'approveAddHotel' })}>Согласовать отель</Button>}
  </div>;

  const filter = query.trim().toLowerCase();
  return <main className={'workflow-messenger' + (mobileThread ? ' workflow-messenger-open' : '')}>
    {manager && <aside className="workflow-inbox">
      <label className="workflow-thread-search"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по сотрудникам" aria-label="Поиск по сотрудникам" /><Icon name="thread-search" /></label>
      {inbox.filter((item) => ('Антон Мекрюгоров ' + cityOf(item.trip).name).toLowerCase().includes(filter)).map((item) => {
        const last = item.messages.at(-1);
        const unread = item.messages.filter((message) => message.from !== 'irina' && !message.readBy.includes('irina')).length;
        const over = item.trip.totals.overHotel || item.trip.totals.overFlights;
        return <button key={item.trip.id} type="button" className={'workflow-inbox-item' + (item.trip.id === trip.id ? ' selected' : '')}
          onClick={() => { openTrip(item.trip.id); setMobileThread(true); setMode('message'); setText(''); }}>
          <img src="/art/avatar.jpg" alt="" /><span><strong>Антон Мекрюгоров</strong><small>{cityOf(item.trip).name} · {rub(item.trip.totals.total)}</small>
            <Badge tone={over ? 'warning' : item.trip.status === 'pending_approval' ? 'success' : 'neutral'}>{item.trip.pending?.kind === 'approve_price_diff' ? 'Цена +' + rub(item.trip.pending.diff) : item.trip.status === 'pending_approval' ? (over ? '+' + rub(over) + ' к лимиту' : 'В лимите') : tripLabels[item.trip.status]}</Badge></span>
          <span className="thread-inbox-meta"><small>{last && messageTime(last)}</small>{unread > 0 && <b aria-label={'Непрочитанных: ' + unread}>{unread}</b>}</span>
        </button>;
      })}
      {team.filter((item) => (item.name + ' ' + item.trip).toLowerCase().includes(filter)).map((item) => <div key={item.name} className="workflow-inbox-item thread-inbox-example">
        <span className={'thread-initials ' + item.tone}>{item.initials}</span><span><strong>{item.name}</strong><small>{item.trip}</small><Badge tone={item.tone}>{item.status}</Badge></span>
        <span className="thread-inbox-meta"><small>{item.time}</small>{item.unread > 0 && <b aria-label={'Непрочитанных: ' + item.unread}>{item.unread}</b>}</span>
      </div>)}
    </aside>}
    <section className={"workflow-thread" + (showSearch ? " workflow-thread-searching" : "")}>
      <header className="workflow-thread-head">
        {manager && <button type="button" className="workflow-mobile-back close" onClick={() => setMobileThread(false)} aria-label="К списку"><Icon name="back" /></button>}
        {manager ? <img src="/art/avatar.jpg" alt="" /> : <IrinaAvatar />}
        <div><h1>{manager ? 'Антон Мекрюгоров' : 'Ирина Соколова'}</h1><small>{manager ? 'В сети · продуктовый дизайнер' : 'В сети · руководитель дизайна'}</small></div>
        <div className="actions"><button type="button" className="close" onClick={() => setShowSearch(!showSearch)} aria-label="Поиск в треде"><Icon name="thread-search" /></button>
          <button type="button" className="close" aria-label="Действия" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="thread-more" /></button></div>
        {menu && <div className="workflow-thread-menu">{manager && <Link to={cabinet ? '/manager' : '/approvals'}>{cabinet ? 'Рабочий чат' : 'Согласования'}</Link>}<Link to="/status">К поездке</Link></div>}
      </header>
      {showSearch && <label className="workflow-thread-search"><Icon name="thread-search" /><input autoFocus placeholder="Найти сообщение" aria-label="Найти сообщение" onChange={(event) => {
        const value = event.target.value.toLowerCase();
        if (!value) return;
        Array.from(list.current?.children ?? []).find((node) => node.textContent?.toLowerCase().includes(value))?.scrollIntoView({ block: 'nearest' });
      }} /></label>}
      <div className="workflow-thread-scroll" ref={scroll}><div className="workflow-thread-messages" ref={list}>
        {messages.map((message, index) => {
          const day = localDateTime(message.at, 'Europe/Moscow').slice(0, 10);
          const previous = messages[index - 1];
          return <Fragment key={message.id}>
            {(!previous || localDateTime(previous.at, 'Europe/Moscow').slice(0, 10) !== day) &&
              <span className="chat-date">{day === localDateTime(demoNow, 'Europe/Moscow').slice(0, 10) ? 'Сегодня' : dateLabel(day, { day: 'numeric', month: 'long' })}</span>}
            <ThreadMessage message={message} base={trip} manager={manager} actions={message.id === actionable ? decisions : undefined} />
          </Fragment>;
        })}
      </div></div>
      <form className="workflow-composer" onSubmit={(event) => { event.preventDefault(); send(); }}>
        <div className="workflow-composer-row">
          <button type="button" className="close thread-plus" aria-label="Добавить" onClick={() => box.current?.focus()}><Icon name="thread-plus" /></button>
          <div className="thread-input">
            <textarea ref={box} rows={1} value={text} onChange={(event) => setText(event.target.value)}
              aria-label={mode === 'message' ? 'Сообщение' : 'Комментарий к возврату'}
              placeholder={mode === 'message' ? 'Введите текст' : 'Что нужно поправить?'}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setMode('message');
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); }
              }} />
            <button type="button" className="close" aria-label="Добавить эмодзи" onClick={() => { setText(text + ' 🙂'); box.current?.focus(); }}><Icon name="thread-emoji" /></button>
          </div>
          <Button type="submit" className="thread-send" aria-disabled={!text.trim()} aria-label={mode === 'return' ? 'Вернуть заявку' : 'Отправить сообщение'}><Icon name="thread-send" /></Button>
        </div>
      </form>
    </section>
  </main>;
}
