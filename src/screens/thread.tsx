import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Icon, IconTile, Notification } from '../components/ui';
import { parseDay, shiftDay } from '../data/calendar';
import { rub } from '../data/trip';
import type { ChangeRequest, Message, PendingDecision, Trip, TripState } from '../domain/types';
import { tripLabels } from './journey';
import { cityOf, localClock, MoneyTotal, noHotelText, tripDates, tripRange, type Dispatch } from './trips-ui';

function RequestCard({ trip, corrected }: { trip: Trip; corrected?: boolean }) {
  return <article className="card workflow-request">
    <div className="workflow-route-art">
      <span>{trip.flightOut && localClock(trip.flightOut.departAt)}<strong>Москва</strong></span>
      <IconTile name="plane" />
      <span>{trip.flightBack && localClock(trip.flightBack.departAt, cityOf(trip).timeZone)}<strong>{cityOf(trip).name}</strong></span>
    </div>
    <div className="stack workflow-request-body"><div><h2>Антон Мекрюгоров просит согласовать</h2>
      <p>{trip.form.purpose}, {tripDates(trip)}</p>{corrected && <Badge tone="info">Исправлено: отель</Badge>}</div>
      <div className="detail-row"><IconTile name="plane" /><div><strong>Перелёты</strong><small>2 рейса, эконом</small></div><strong>{rub(trip.totals.flights)}</strong></div>
      <div className="detail-row"><IconTile name="hotel" /><div><strong>{trip.hotel ? 'Отель' : 'Без отеля'}</strong>
        <small>{trip.hotel?.name ?? noHotelText(trip)}</small></div>{trip.hotel && <strong>{rub(trip.totals.hotel)}</strong>}</div>
      <MoneyTotal trip={trip} />
      {trip.zone === 'in' ? <Notification tone="info" title="Всё в лимите, решение одной кнопкой">
        Билеты {rub(trip.totals.flights)} из {rub(trip.limits.flights)}{trip.hotel ? ' · отель ' + rub(trip.totals.hotel) + ' из ' + rub(trip.limits.hotel) : ''}
      </Notification> : <Notification tone="warning" title={'Сверх лимита на ' + rub(Math.max(trip.totals.overHotel, trip.totals.overFlights))}>{trip.overLimitReason}</Notification>}
      {trip.comment && <p>{trip.comment}</p>}
    </div>
  </article>;
}

function ChangeCard({ change, base }: { change: ChangeRequest; base: Trip }) {
  const before = { ...base, ...change.before };
  const after = { ...base, ...change.after };
  const dates = change.type === 'dates' || change.type === 'city';
  const old = tripRange(before);
  const updated = tripRange(after);
  const first = old.start < updated.start ? old.start : updated.start;
  const start = shiftDay(first, -((parseDay(first).getUTCDay() + 6) % 7));
  return <article className="card stack workflow-decision">
    <h2>{dates ? 'Антон просит перенести поездку' : 'Антон хочет изменить отель'}</h2>
    {change.reason && <p>{change.reason}</p>}
    {dates && <div className="workflow-week" aria-label="Даты до и после переноса">
      {['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((day, index) => {
        const date = shiftDay(start, index);
        return <span key={day} className={(date >= old.start && date <= old.end ? 'week-old ' : '') + (date >= updated.start && date <= updated.end ? 'week-new' : '')}><small>{day}</small>{Number(date.slice(-2))}</span>;
      })}
    </div>}
    <div className="summary-line"><span>Было</span><strong>{dates ? tripDates(before) : before.hotel?.name ?? 'Без отеля'}</strong></div>
    <div className="summary-line"><span>Стало</span><strong>{dates ? tripDates(after) : after.hotel?.name ?? 'Без отеля'}</strong></div>
    <div className="summary-line"><span>Разница</span><strong>{change.diff > 0 ? '+' : ''}{rub(change.diff)}</strong></div>
  </article>;
}
const systemText: Record<string, string> = {
  approve: 'Поездка согласована', withdraw: 'Антон отозвал заявку', completePurchase: 'Бронирование обновлено',
  approvePriceDiff: 'Ирина согласовала доплату', declinePriceDiff: 'Ирина не согласовала доплату', approveChange: 'Ирина согласовала изменение',
  declineChange: 'Поездка осталась прежней', approveAddHotel: 'Ирина согласовала отель', cancel: 'Антон отменил поездку',
  flightCancelled: 'Рейс отменили', pickAlternative: 'Выбран другой вариант',
};

function ThreadMessage({ message, base, manager }: { message: Message; base: Trip; manager: boolean }) {
  if (message.kind === 'trip_card') {
    const payload = message.payload as { trip: Trip; corrected?: boolean };
    return <RequestCard trip={payload.trip} corrected={payload.corrected} />;
  }
  if (message.kind === 'price_diff_card') {
    const price = message.payload as Extract<PendingDecision, { kind: 'approve_price_diff' }>;
    return <article className="card stack workflow-decision"><h2>Цена выросла больше чем на 10%</h2>
      <div className="summary-line"><span>Бронь</span><strong>{rub(price.newTotal)}</strong></div>
      <div className="summary-line"><span>Разница</span><strong>+{rub(price.diff)}</strong></div></article>;
  }
  if (message.kind === 'change_card') {
    if (message.event === 'addHotelAfterApproval') {
      const hotel = message.payload as { name: string; pricePerNight: number };
      return <article className="card stack workflow-decision"><h2>Антон хочет добавить отель</h2><p>{hotel.name}</p>
        <div className="summary-line"><span>Отель</span><strong>{rub(hotel.pricePerNight * base.limits.nights)}</strong></div>{message.text && <p>{message.text}</p>}</article>;
    }
    return <ChangeCard change={message.payload as ChangeRequest} base={base} />;
  }
  if (message.kind.startsWith('system')) {
    return <Notification tone={message.kind === 'system_success' ? 'success' : message.kind === 'system_warning' ? 'warning' : 'info'}
      title={systemText[message.event] || 'Поездка обновлена'}>
      {message.event === 'approve' ? 'Бронируем билеты и отель, обычно минут 15. Антон получит всё на почту' : message.text}
    </Notification>;
  }
  const own = message.from === (manager ? 'irina' : 'anton');
  return <div className={'bubble' + (own ? ' outgoing' : '')}>{message.text}<small>{localClock(message.at)} {own && <span aria-label={message.readBy.length > 1 ? 'Прочитано' : 'Отправлено'}>{message.readBy.length > 1 ? '✓✓' : '✓'}</span>}</small></div>;
}

export function Thread({ state, inbox, dispatch, openTrip, manager = true, cabinet = false, onApprove, onDeclinePrice }: {
  state: TripState; inbox: TripState[]; dispatch: Dispatch; openTrip: (id: string) => void; manager?: boolean; cabinet?: boolean;
  onApprove: () => void; onDeclinePrice: () => void;
}) {
  const { trip, messages } = state;
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'message' | 'return' | 'decline'>('message');
  const box = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const [mobileThread, setMobileThread] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [messages.length]);
  function enterMode(next: typeof mode) { setMode(next); box.current?.focus(); }

  function send() {
    if (!text.trim()) return;
    const action = mode === 'return' ? { type: 'return' as const, text, requires: 'hotel' as const }
      : mode === 'decline' ? { type: 'declineChange' as const, text } : { type: 'sendMessage' as const, text };
    if (dispatch(action).ok) { setText(''); setMode('message'); }
  }
  const pending = manager ? trip.pending : undefined;
  const threadHref = cabinet ? '/manager' : '/approvals';
  const decisions = pending && <div className="actions workflow-thread-decisions">
          {pending.kind === 'approve_trip' && <><Button onClick={onApprove}>Согласовать</Button><Button tone="secondary" onClick={() => enterMode('return')}>Вернуть с комментарием</Button></>}
          {pending.kind === 'approve_price_diff' && <><Button onClick={() => dispatch({ type: 'approvePriceDiff' })}>Согласовать доплату</Button><Button tone="secondary" onClick={onDeclinePrice}>Не согласовать</Button></>}
          {pending.kind === 'approve_change' && <><Button onClick={() => dispatch({ type: 'approveChange' })}>Согласовать {pending.change.type === 'dates' ? 'перенос' : 'изменение'}</Button>
            <Button tone="secondary" onClick={() => enterMode('decline')}>Оставить как было</Button></>}
          {pending.kind === 'approve_add_hotel' && <Button onClick={() => dispatch({ type: 'approveAddHotel' })}>Согласовать отель</Button>}
        </div>;
  return <main className={'workflow-messenger' + (cabinet ? ' workflow-cabinet' : '') + (mobileThread || !cabinet ? ' workflow-messenger-open' : '')}>
    {manager && <aside className="workflow-inbox">
      <label className="workflow-thread-search"><Icon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по сотрудникам" aria-label="Поиск по сотрудникам" /></label>
      {inbox.filter((item) => ('Антон Мекрюгоров ' + cityOf(item.trip).name).toLowerCase().includes(query.toLowerCase())).map((item) => <button key={item.trip.id} type="button" className={'workflow-inbox-item' + (item.trip.id === trip.id ? ' selected' : '')}
        onClick={() => { openTrip(item.trip.id); setMobileThread(true); setMode('message'); setText(''); }}>
        <img src="/art/avatar.jpg" alt="" /><span><strong>Антон Мекрюгоров</strong><small>{cityOf(item.trip).name} · {rub(item.trip.totals.total)}</small>
          <Badge tone={item.trip.status === 'pending_approval' ? 'info' : 'success'}>{item.trip.status === 'pending_approval' && item.trip.zone === 'in' ? 'В лимите' : tripLabels[item.trip.status]}</Badge></span>
        {item.messages.some((message) => message.from !== 'irina' && !message.readBy.includes('irina')) && <i aria-label="Непрочитанные сообщения" />}
      </button>)}
    </aside>}
    <section className="workflow-thread">
      <header className="workflow-thread-head">
        <button type="button" className="workflow-mobile-back close" onClick={() => setMobileThread(false)} aria-label="К списку"><Icon name="back" /></button>
        <img src={manager ? '/art/avatar.jpg' : '/art/manager-avatar.jpg'} alt="" />
        <div><h1>{manager ? 'Антон Мекрюгоров' : 'Ирина Соколова'}</h1><small>{manager ? 'В сети · продуктовый дизайнер' : 'Руководитель дизайна'}</small></div>
        <div className="actions"><button type="button" className="close" onClick={() => setShowSearch(!showSearch)} aria-label="Поиск в треде"><Icon name="search" /></button>
          <button type="button" className="close workflow-more" aria-label="Действия" aria-expanded={menu} onClick={() => setMenu(!menu)}>⋮</button></div>
        {menu && <div className="workflow-thread-menu"><Link to={manager ? threadHref : '/status'}>{manager ? cabinet ? 'Рабочий чат' : 'Согласования' : 'К поездке'}</Link><Link to="/status">Посмотреть за Антона</Link></div>}
      </header>
      {showSearch && <label className="workflow-thread-search"><Icon name="search" /><input placeholder="Найти сообщение" aria-label="Найти сообщение" onChange={(event) => {
        const value = event.target.value.toLowerCase();
        if (!value) return;
        const matches = Array.from(bottom.current?.parentElement?.querySelectorAll('article, .bubble, .notification') ?? []);
        matches.find((node) => node.textContent?.toLowerCase().includes(value))?.scrollIntoView({ block: 'nearest' });
      }} /></label>}
      <div className="workflow-thread-scroll"><div className="workflow-thread-messages">
        <span className="chat-date">Сегодня</span>
        {messages.map((message) => <ThreadMessage key={message.id} message={message} base={trip} manager={manager} />)}
        {!cabinet && decisions}
        <div ref={bottom} />
      </div></div>
      <form className="workflow-composer" onSubmit={(event) => { event.preventDefault(); send(); }}>
        {mode !== 'message' && <div className="workflow-card-foot"><strong>{mode === 'return' ? 'Вернуть заявку' : 'Оставить прежнюю поездку'}</strong><button className="close" type="button" onClick={() => setMode('message')} aria-label="Вернуться к сообщению">×</button></div>}
        <div className="workflow-composer-row">
          <textarea ref={box} rows={1} value={text} onChange={(event) => setText(event.target.value)}
            aria-label={mode === 'message' ? 'Сообщение' : 'Комментарий к возврату'}
            placeholder={mode === 'message' ? 'Введите текст' : 'Что нужно поправить?'}
            onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); } }} />
          <button type="button" className="close" aria-label="Добавить эмодзи" onClick={() => { setText(text + ' 🙂'); box.current?.focus(); }}>☺</button>
          <Button type="submit" small disabled={!text.trim()} aria-label={mode === 'return' ? 'Вернуть заявку' : 'Отправить сообщение'}>↑</Button>
        </div>
      </form>
    </section>
    {cabinet && <aside className="workflow-approval-details">
      <section className="card stack">
        <h2>Детали заявки</h2>
        <div><strong>{cityOf(trip).name}, {tripDates(trip)}</strong><small>{trip.form.purpose}</small></div>
        <div className="detail-row"><IconTile name="hotel" /><div><strong>{trip.hotel?.name ?? 'Без отеля'}</strong><small>{trip.overLimitReason || noHotelText(trip)}</small></div></div>
        <MoneyTotal trip={trip} />
        {decisions}
        <Link to="/manager">Открыть в чате</Link>
      </section>
    </aside>}

  </main>;
}
