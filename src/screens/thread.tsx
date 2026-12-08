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

function RequestCard({ trip, corrected, time, title, subtitle, alert, actions, own = false }: {
  trip: Trip; corrected?: boolean; time: string; title?: string; subtitle?: string; alert?: ReactNode; actions?: ReactNode; own?: boolean;
}) {
  const flights = [trip.flightOut, trip.flightBack].filter(Boolean).map((flight) => flight?.id.match(/^([A-Z]+)(\d+)/)?.slice(1).join(' ')).filter(Boolean);
  return <article className={'card workflow-request' + (own ? ' outgoing' : '')}>
    <RouteArt trip={trip} />
    <div className="workflow-request-body">
      <header className="thread-card-head">{!own && <img src="/art/avatar.jpg" alt="" />}<div><h2>{title ?? (own ? 'Вы отправили заявку' : 'Антон Мекрюгоров просит согласовать')}</h2>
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
    return <RequestCard trip={payload.trip} corrected={payload.corrected} own={!manager} actions={manager ? actions : <Badge tone={base.status === 'returned' ? 'warning' : 'neutral'}>{tripLabels[base.status]}</Badge>} time={time} />;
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

type ChatDispatch = (action: Parameters<Dispatch>[0], id: string) => ReturnType<Dispatch>;

const decisionMessage = {
  approve_trip: 'trip_card', approve_price_diff: 'price_diff_card',
  approve_change: 'change_card', approve_add_hotel: 'change_card',
} as const;

export function Thread({ inbox, dispatch, manager = true, cabinet = false, onDeclinePrice, dialog, supportMessages, onSupportMessage }: {
  inbox: TripState[]; dispatch: ChatDispatch; manager?: boolean; cabinet?: boolean;
  onDeclinePrice: (trip: Trip) => void; dialog: 'irina' | 'support';
  supportMessages: { text: string; at: string }[]; onSupportMessage: (text: string) => void;
}) {
  const support = !manager && dialog === 'support';
  const latest = inbox.reduce<TripState | undefined>((current, item) =>
    !current || (item.trip.sentAt ?? '') >= (current.trip.sentAt ?? '') ? item : current, undefined);
  const threadId = latest?.trip.threadId;
  const group = inbox.filter(({ trip }) => trip.threadId === threadId);
  const messages = group.flatMap(({ trip, messages }) => messages.map((message, index) => ({ trip, message, index })))
    .sort((a, b) => Date.parse(a.message.at) - Date.parse(b.message.at) || a.index - b.index);
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [reply, setReply] = useState<{ mode: 'return' | 'decline'; tripId: string }>();
  const [mobileThread, setMobileThread] = useState(true);
  const [showSearch, setShowSearch] = useState(false);
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const viewport = scroll.current;
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [threadId, messages.length, support, supportMessages.length, mobileThread, reply]);

  function openConversation() {
    setMobileThread(true);
    setReply(undefined);
    setText('');
  }

  function send() {
    const proposed = text.trim();
    if (!proposed) return;
    if (support) { onSupportMessage(proposed); setText(''); return; }
    const id = reply?.tripId ?? latest?.trip.id;
    if (!id) return;
    const action = reply?.mode === 'return' ? { type: 'return' as const, text: proposed, requires: 'hotel' as const }
      : reply?.mode === 'decline' ? { type: 'declineChange' as const, text: proposed } : { type: 'sendMessage' as const, text: proposed };
    if (dispatch(action, id).ok) { setText(''); setReply(undefined); }
  }

  function decisions(trip: Trip) {
    const pending = trip.pending;
    if (!manager || !pending) return undefined;
    function enterMode(mode: 'return' | 'decline') { setReply({ mode, tripId: trip.id }); box.current?.focus(); }
    return <div className="actions workflow-thread-decisions">
      {pending.kind === 'approve_trip' && <><Button onClick={() => dispatch({ type: 'approve' }, trip.id)}>Согласовать</Button><Button tone="secondary" onClick={() => enterMode('return')}>Вернуть с комментарием</Button></>}
      {pending.kind === 'approve_price_diff' && <><Button aria-label="Согласовать доплату" onClick={() => dispatch({ type: 'approvePriceDiff' }, trip.id)}>Согласовать +{rub(pending.diff)}</Button><Button tone="secondary" onClick={() => onDeclinePrice(trip)}>Вернуть Антону</Button></>}
      {pending.kind === 'approve_change' && <><Button onClick={() => dispatch({ type: 'approveChange' }, trip.id)}>Согласовать {pending.change.type === 'dates' ? 'перенос' : 'изменение'}</Button>
        <Button tone="secondary" onClick={() => enterMode('decline')}>Оставить как было</Button></>}
      {pending.kind === 'approve_add_hotel' && <Button onClick={() => dispatch({ type: 'approveAddHotel' }, trip.id)}>Согласовать отель</Button>}
    </div>;
  }

  const filter = query.trim().toLowerCase();
  const last = messages.at(-1)?.message;
  const unread = messages.filter(({ message }) => message.from !== (manager ? 'irina' : 'anton') && !message.readBy.includes(manager ? 'irina' : 'anton')).length;
  const lastTrip = latest?.trip;
  const over = lastTrip ? lastTrip.totals.overHotel || lastTrip.totals.overFlights : 0;
  const contact = manager ? 'Антон Мекрюгоров' : 'Ирина Соколова';
  const filterText = [contact, lastTrip && cityOf(lastTrip).name].filter(Boolean).join(' ').toLowerCase();
  const avatar = manager ? <img src="/art/avatar.jpg" alt="" /> : <IrinaAvatar />;

  const contactRow = <>{avatar}<span><strong>{contact}</strong>{lastTrip && <>
    <small>{cityOf(lastTrip).name} · {rub(lastTrip.totals.total)}</small>
    <Badge tone={over ? 'warning' : lastTrip.status === 'pending_approval' ? 'success' : 'neutral'}>
      {lastTrip.pending?.kind === 'approve_price_diff' ? 'Цена +' + rub(lastTrip.pending.diff)
        : lastTrip.status === 'pending_approval' ? (over ? '+' + rub(over) + ' к лимиту' : 'В лимите') : tripLabels[lastTrip.status]}
    </Badge></>}</span><span className="thread-inbox-meta"><small>{last && messageTime(last)}</small>
      {unread > 0 && <b aria-label={'Непрочитанных: ' + unread}>{unread}</b>}</span></>;

  return <main className={'workflow-messenger' + (mobileThread ? ' workflow-messenger-open' : '')}>
    <aside className="workflow-inbox">
      <label className="workflow-thread-search"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={manager ? 'Поиск по сотрудникам' : 'Поиск по диалогам'} aria-label="Поиск по диалогам" /><Icon name="thread-search" /></label>
      {filterText.includes(filter) && (manager ? lastTrip && <button type="button" className="workflow-inbox-item selected" onClick={openConversation}>{contactRow}</button>
        : <Link to="/thread" className={'workflow-inbox-item' + (!support ? ' selected' : '')} onClick={openConversation}>{contactRow}</Link>)}
      {!manager && 'поддержка'.includes(filter) && <Link to="/thread?dialog=support" className={'workflow-inbox-item' + (support ? ' selected' : '')} onClick={openConversation}>
        <IconTile name="support" /><span><strong>Поддержка</strong></span></Link>}
      {manager && team.filter((item) => (item.name + ' ' + item.trip).toLowerCase().includes(filter)).map((item) => <div key={item.name} className="workflow-inbox-item thread-inbox-example">
        <span className={'thread-initials ' + item.tone}>{item.initials}</span><span><strong>{item.name}</strong><small>{item.trip}</small><Badge tone={item.tone}>{item.status}</Badge></span>
        <span className="thread-inbox-meta"><small>{item.time}</small>{item.unread > 0 && <b aria-label={'Непрочитанных: ' + item.unread}>{item.unread}</b>}</span>
      </div>)}
    </aside>
    <section className={'workflow-thread' + (showSearch ? ' workflow-thread-searching' : '')}>
      <header className="workflow-thread-head">
        <button type="button" className="workflow-mobile-back close" onClick={() => setMobileThread(false)} aria-label="К списку"><Icon name="back" /></button>
        {support ? <IconTile name="support" /> : avatar}
        <div><h1>{support ? 'Поддержка' : contact}</h1>{!support && <small>{manager ? 'В сети · продуктовый дизайнер' : 'В сети · руководитель дизайна'}</small>}</div>
        <div className="actions"><button type="button" className="close" onClick={() => setShowSearch(!showSearch)} aria-label="Поиск в треде"><Icon name="thread-search" /></button>
          <button type="button" className="close" aria-label="Действия" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="thread-more" /></button></div>
        {menu && <div className="workflow-thread-menu">{manager && <Link to={cabinet ? '/manager' : '/approvals'}>{cabinet ? 'Рабочий чат' : 'Согласования'}</Link>}<Link to={lastTrip ? '/status' : '/trips'}>{lastTrip ? 'К поездке' : 'Мои поездки'}</Link></div>}
      </header>
      {showSearch && <label className="workflow-thread-search"><Icon name="thread-search" /><input autoFocus placeholder="Найти сообщение" aria-label="Найти сообщение" onChange={(event) => {
        const value = event.target.value.toLowerCase();
        if (value) Array.from(list.current?.children ?? []).find((node) => node.textContent?.toLowerCase().includes(value))?.scrollIntoView({ block: 'nearest' });
      }} /></label>}
      <div className="workflow-thread-scroll" ref={scroll}><div className="workflow-thread-messages" ref={list}>
        {support ? supportMessages.map(({ text, at }, index) => <Bubble key={at + index} text={text} time={localClock(at)} own />)
          : messages.map(({ message, trip }, index) => {
            const day = localDateTime(message.at, 'Europe/Moscow').slice(0, 10);
            const previous = messages[index - 1]?.message;
            const kind = trip.pending && decisionMessage[trip.pending.kind];
            const actionable = kind === message.kind && group.find((item) => item.trip.id === trip.id)?.messages.slice().reverse().find((item) => item.kind === kind)?.id === message.id;
            return <Fragment key={message.id}>
              {(!previous || localDateTime(previous.at, 'Europe/Moscow').slice(0, 10) !== day) &&
                <span className="chat-date">{day === localDateTime(demoNow, 'Europe/Moscow').slice(0, 10) ? 'Сегодня' : dateLabel(day, { day: 'numeric', month: 'long' })}</span>}
              <ThreadMessage message={message} base={trip} manager={manager} actions={actionable ? decisions(trip) : undefined} />
            </Fragment>;
          })}
      </div></div>
      <form className="workflow-composer" onSubmit={(event) => { event.preventDefault(); send(); }}>
        <div className="workflow-composer-row">
          <button type="button" className="close thread-plus" aria-label="Добавить" onClick={() => box.current?.focus()}><Icon name="thread-plus" /></button>
          <div className="thread-input">
            <textarea ref={box} rows={1} value={text} onChange={(event) => setText(event.target.value)}
              aria-label={reply ? 'Комментарий к возврату' : 'Сообщение'} placeholder={reply ? 'Что нужно поправить?' : 'Введите текст'}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setReply(undefined);
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); }
              }} />
            <button type="button" className="close" aria-label="Добавить эмодзи" onClick={() => { setText(text + ' 🙂'); box.current?.focus(); }}><Icon name="thread-emoji" /></button>
          </div>
          <Button type="submit" className="thread-send" aria-disabled={!text.trim() || !support && !latest} aria-label={reply?.mode === 'return' ? 'Вернуть заявку' : 'Отправить сообщение'}><Icon name="thread-send" /></Button>
        </div>
      </form>
    </section>
  </main>;
}
