import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router-dom';
import { Banner, Breadcrumbs, Button, ButtonLink, Disclosure, Icon, IconTile, Notification, TripTotal, Modal, RoleSwitch } from '../components/ui';
import { dateLabel, daysLabel, formatRange, nightsLabel, shiftRange } from '../data/calendar';
import { booking, dateChangeFee, rub, type Trip } from '../data/trip';
import { FlightTickets } from '../components/FlightTickets';
import { Timeline } from './booking';

export function StatusScreen({ trip, inTrip = false, autoTravel = false, onChange, onWithdraw }: { trip: Trip; inTrip?: boolean; autoTravel?: boolean; onChange: (reason: string) => void; onWithdraw: () => void }) {
  const { hotel, total, allowance, days, nights } = booking(trip);
  const dates = formatRange(trip.range);
  const nextRange = shiftRange(trip.range);
  const changedDates = formatRange(nextRange);
  const visibleRange = trip.status === 'changed' ? nextRange : trip.range;
  const reduce = useReducedMotion();
  const [dialog, setDialog] = useState<'withdraw' | 'support' | 'tickets' | 'documents' | 'booking'>();
  const [editing, setEditing] = useState(false);
  const [changeReason, setChangeReason] = useState('Встречу перенесли на четверг');
  const pending = trip.status === 'sent';
  const returned = trip.status === 'returned';
  const changePending = trip.status === 'change-pending';
  const changed = trip.status === 'changed';
  const bookedDates = changed ? changedDates : dates;
  const price = total + (changed ? dateChangeFee : 0);

  const steps = [
    { title: 'Заявка отправлена', description: 'Сегодня, 14:32' },
    { title: pending || returned ? 'Согласование руководителя' : 'Согласовано руководителем', description: returned ? trip.managerComment : pending ? 'Ирина проверяет заявку' : 'Сегодня, 14:40' },
    { title: 'Бронирование', description: changePending || inTrip || changed ? hotel ? 'Билеты и отель забронированы' : 'Билеты забронированы' : 'Обычно занимает около 15 минут' },
    { title: hotel ? 'Билеты и ваучер' : 'Билеты', description: inTrip ? 'Пришли на почту и сюда' : 'Пришлём на почту и в «Мои поездки»' },
    { title: 'Поездка', description: inTrip ? 'Сейчас, до ' + dateLabel(visibleRange.end, { day: 'numeric', month: 'long' }) : bookedDates + ', Казань' },
    { title: 'Отчёт', description: 'Соберём из броней сами, останется подтвердить' },
  ];

  const title = inTrip ? 'Вы в поездке' : changed ? 'Даты перенесли' : returned ? 'Нужны правки' : pending || changePending ? 'На согласовании' : 'Поездка согласована';
  const caption = inTrip ? 'Билеты и бронь ниже, их можно добавить в Wallet' :
    changed ? 'Выкупили по новым датам, как согласовала Ирина' :
    changePending ? 'Поездка пока остаётся на ' + dates :
    returned ? 'Ирина оставила комментарий к заявке' :
    pending ? autoTravel ? 'В демо статус обновится через несколько секунд' : 'Обычно отвечают за 3 часа. Напишем, как только будет решение' : 'Бронируем билеты и отель, обычно минут 15';

  return <main className={'container status-screen' + (inTrip ? ' in-trip-screen' : '')}>
    <Breadcrumbs>Казань, {bookedDates}</Breadcrumbs>
    {!inTrip && <RoleSwitch />}
    <div className="columns status-columns">
      <div className="stack">
        {inTrip && <section className="card travel-card">
          <h2>В дорогу</h2>
          <div className="detail-row"><IconTile name="plane" /><div><strong>Билет туда</strong><small>{dateLabel(visibleRange.start, { day: 'numeric', month: 'long' })}, 07:40, Шереметьево → Казань им. Тукая, место 12A</small></div></div>
          <div className="detail-row"><IconTile name="plane" /><div><strong>Билет обратно</strong><small>{dateLabel(visibleRange.end, { day: 'numeric', month: 'long' })}, 19:20, Казань им. Тукая → Шереметьево, место 9C</small></div></div>
          {hotel && <div className="detail-row"><IconTile name="hotel" /><div><strong>{hotel.name}</strong><small>Заезд с 14:00, бронь № 48213, {hotel.location}</small></div></div>}
          <div className="detail-row"><IconTile name="doc" /><div><strong>Маршрутные квитанции и ваучер</strong><small>Один PDF для бухгалтерии, в отчёт уже приложили</small></div></div>
        </section>}
        <section className="card status-card">
          <div className="status-heading"><h2>Где сейчас заявка</h2></div>
          <Timeline active={inTrip ? 4 : pending || returned ? 1 : changePending || changed ? 3 : 2} steps={steps} />
        </section>
        <Disclosure title="История заявки" description="Кто, когда и что сделал с заявкой. Записи не редактируются">
            <p>14:32 · Антон отправил заявку</p>
            {!pending && !returned && <p>14:40 · Ирина согласовала поездку</p>}
            {(changePending || changed) && <p>17:05 · Антон запросил перенос дат</p>}
            {changed && <p>17:08 · Ирина согласовала перенос</p>}
        </Disclosure>
      </div>
      <aside className="stack">
        <AnimatePresence initial={false} mode="wait">
          <motion.div key={title} initial={{ opacity: reduce ? 1 : 0 }} animate={{ opacity: 1 }} exit={{ opacity: reduce ? 1 : 0 }}>
            <Banner image={inTrip ? 'travel' : changed ? 'changed' : pending || returned || changePending ? 'pending' : 'limit'} title={title} caption={caption} light={!inTrip && (pending || returned || changePending || changed)} />
          </motion.div>
        </AnimatePresence>
        {changePending && <section className="card compact"><h2>Перенос на согласовании</h2><p>Новые даты: {changedDates}</p><small>{rub(total + dateChangeFee)} · на {rub(dateChangeFee)} больше</small></section>}
        {returned && <Notification tone="warning" title="Комментарий Ирины" action={<Link to="/review">Исправить заявку</Link>}>{trip.managerComment}</Notification>}
        <section className="card itinerary">
          <h2>Казань, {bookedDates}</h2>
          <div className="detail-row"><IconTile name="plane" /><div><strong>Перелёты</strong><small>2 рейса, эконом</small></div>{inTrip && <button className="edit-icon" type="button" aria-label="Изменить билеты" onClick={() => setDialog('booking')}><Icon name="edit" /></button>}{trip.status === 'approved' && !inTrip && <button className="edit-icon" type="button" aria-label="Изменить даты поездки" aria-expanded={editing} onClick={() => setEditing(!editing)}><Icon name="edit" /></button>}</div>
          <AnimatePresence initial={false}>{editing && <motion.div className="inline-reveal" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}><div className="inline-change">
            <label><small>Новые даты</small><span>{changedDates}, {daysLabel(days)}</span></label>
            <label><small>Причина для руководителя</small><textarea value={changeReason} onChange={(event) => setChangeReason(event.target.value)} /></label>
          </div></motion.div>}</AnimatePresence>
          <div className="detail-row"><IconTile name="hotel" /><div><strong>Отель</strong><small>{hotel ? hotel.name + ', ' + nightsLabel(nights) : 'Не нужен'}</small></div>{inTrip && hotel && <button className="edit-icon" type="button" aria-label="Изменить бронь отеля" onClick={() => setDialog('booking')}><Icon name="edit" /></button>}</div>
          <div className="detail-row"><IconTile name="wallet" /><div><strong>Суточные</strong><small>{daysLabel(days)}</small></div></div>
          <div className="itinerary-total"><TripTotal booking={rub((editing ? total + dateChangeFee : price) - allowance)} perDiem={rub(allowance)} total={rub(editing ? total + dateChangeFee : price)} /></div>
          <small>{editing ? 'Было ' + rub(total) + '. Обмен билетов 900 ₽ уже в сумме. Пока Ирина не ответила, едете ' + dates + '.' : inTrip ? 'Суточные ' + rub(booking(trip).allowance) + ' уже на карте. После поездки отчёт соберём из броней сами.' : 'Если цена вырастет до 10%, доплатим сами. Если больше, спросим Ирину.'}</small>
          {editing && <><Button className="block" disabled={!changeReason.trim()} onClick={() => { onChange(changeReason.trim()); setEditing(false); }}>Отправить запрос</Button><Button tone="ghost" onClick={() => setEditing(false)}>Не менять</Button></>}
        </section>
        {inTrip && <section className="card travel-tools" aria-label="Билеты и документы">
          <p>Всё уже на почте и в «Мои поездки». Посадочные откроются в Wallet без интернета.</p>
          <div className="travel-buttons">
            <Button small tone="secondary" icon="trip-plane" onClick={() => setDialog('tickets')}>Билеты</Button>
            <Button small tone="secondary" icon="trip-receipt" onClick={() => setDialog('documents')}>Квитанции</Button>
            <Button small tone="secondary" icon="trip-support" aria-label="Чат поддержки" onClick={() => setDialog('support')} />
          </div>
        </section>}
        {!inTrip && <div className="actions status-actions"><Button tone="secondary" icon="support" onClick={() => setDialog('support')}>Чат поддержки</Button><Button tone="destructive" icon="withdraw" onClick={() => setDialog('withdraw')}>Отозвать</Button></div>}
        {(changed || trip.status === 'approved') && !inTrip && <ButtonLink to="/in-trip" tone="ghost">Открыть поездку</ButtonLink>}
      </aside>
    </div>
    {dialog === 'withdraw' && <Modal title="Отозвать заявку?" onClose={() => setDialog(undefined)}>
      <p>Заявка исчезнет из списка на согласовании.</p><Button className="block" tone="destructive" icon="withdraw" onClick={onWithdraw}>Отозвать заявку</Button>
    </Modal>}
    {dialog === 'support' && <Modal title="Чат поддержки" onClose={() => setDialog(undefined)}><p>Чат поддержки доступен в рабочей версии сервиса.</p></Modal>}
    {dialog === 'tickets' && <Modal title="Билеты" onClose={() => setDialog(undefined)}><FlightTickets range={visibleRange} boarding /></Modal>}
    {dialog === 'documents' && <Modal title="Квитанции поездки" onClose={() => setDialog(undefined)}><p>Казань, {bookedDates}</p><p>Билеты и {hotel ? 'ваучер отеля' : 'маршрутные квитанции'} приложены к отчёту.</p><p>Сумма поездки — {rub(price)}.</p></Modal>}
    {dialog === 'booking' && <Modal title="Изменить бронирование" onClose={() => setDialog(undefined)}><p>После выкупа билетов изменить поездку поможет поддержка.</p><Button icon="trip-support" tone="secondary" onClick={() => setDialog('support')}>Чат поддержки</Button></Modal>}
  </main>;
}

export function Manager({ trip, onApprove, onReturn, onChangeDecision, changeReason }: {
  trip: Trip; onApprove: () => void; onReturn: (comment: string) => void; onChangeDecision: (approved: boolean) => void; changeReason: string;
}) {
  const { hotel, total, allowance, over } = booking(trip);
  const dates = formatRange(trip.range);
  const changedDates = formatRange(shiftRange(trip.range));
  const reduce = useReducedMotion();
  const [returning, setReturning] = useState(false);
  const [comment, setComment] = useState('');
  const pending = trip.status === 'sent';
  const changePending = trip.status === 'change-pending';
  const approved = trip.status === 'approved' || trip.status === 'changed' || changePending;
  const changed = trip.status === 'changed';
  const preview = changePending ? 'Запрос на перенос дат' : pending ? 'Заявка на согласовании' : approved ? 'Поездка согласована' : 'Заявка возвращена';

  return <main className="manager">
    <aside className="chat-sidebar">
      <h1>Чаты</h1>
      <div className="chat-search"><Icon name="search" />Поиск</div>
      <div className="chat-list-item selected"><IconTile name="plane" /><div><strong>Поездки</strong><small>{preview}</small></div><small>{changePending ? '17:05' : pending ? '14:32' : '14:40'}</small></div>
      {[['Д', 'Дизайн-команда', 'Кто идёт на джем в четверг?', '13:10'], ['П', 'Продуктовая команда', 'Макеты лежат в фигме', 'Вчера'], ['С', 'Сергей Мекрюков', 'Ок, давай после обеда', 'Пн']].map(([initial, name, message, time]) =>
        <div className="chat-list-item" key={name}><span className="chat-initial">{initial}</span><div><strong>{name}</strong><small>{message}</small></div><small>{time}</small></div>)}
    </aside>
    <div className="chat">
      <header className="chat-header"><span className="brand-mark"><Icon name="plane" /></span><h2>Поездки</h2><span className="bot">бот</span></header>
      <RoleSwitch manager />
      <motion.div layout={!reduce} className="chat-messages">
        {pending && <div className="chat-history">
          <span className="chat-date">Вчера</span>
          <div className="bubble">Мария Ким просит согласовать поездку в Минск, 5–6 декабря. 18 400 ₽, всё в лимите.<small>16:02</small></div>
          <div className="bubble outgoing">Согласовать <small>16:05</small></div>
          <div className="bubble">Готово, Мария получит билеты на почту и в «Мои поездки».<small>16:05</small></div>
        </div>}
        <span className="chat-date">Сегодня</span>
        {!changePending && !changed && <article className="card request">
          <header><img src="/art/manager-avatar.jpg" alt="" width="40" height="40" /><div><h2>Поездка Антона в Казань</h2><small>Продуктовый дизайнер</small></div></header>
          <div className="route-widget">
            <div className="route-dates">{[trip.range.start, trip.range.end].map((day) => <span key={day}>{dateLabel(day, { weekday: 'short', day: 'numeric', month: 'short' })}</span>)}</div>
            <div className="route-line"><IconTile name="plane" /></div>
            <div className="route-cities"><div><small>Откуда</small><strong>Москва</strong></div><div><small>Куда</small><strong>Казань</strong></div></div>
          </div>
          <div className="request-facts"><div><small>Цель</small><strong>{trip.goal}</strong></div><div><small>Отель</small><strong>{hotel?.name ?? 'Не нужен'}</strong></div></div>
          <TripTotal booking={rub(total - allowance)} perDiem={rub(allowance)} total={rub(total)} />
          {(over > 0 || !hotel) && <div className={over > 0 ? 'request-warning' : 'request-facts'}><div><strong>{over > 0 ? 'Сверх лимита на ' + rub(over) : 'Почему отель не нужен'}</strong><p>{trip.note || trip.hotelReason}</p></div></div>}
          <footer><Link className="button ghost small" to="/status">Открыть заявку</Link><small>14:32</small></footer>
        </article>}
        {pending && <div className="request-actions"><Button onClick={onApprove}>Согласовать поездку</Button><Button tone="secondary" onClick={() => setReturning(true)}>Вернуть с комментарием</Button></div>}
        {approved && <motion.div className="chat-history" initial={{ opacity: reduce ? 1 : 0, y: reduce ? 0 : 7 }} animate={{ opacity: 1, y: 0 }}><div className="bubble outgoing">Согласовать поездку <small>14:40</small></div><div className="bubble success">Поездка согласована. {changePending || changed ? 'Билеты и отель забронированы.' : 'Бронь займёт около 15 минут. Билеты появятся у Антона в «Моих поездках» и придут на почту.'}<small>14:40</small></div></motion.div>}
        {trip.status === 'returned' && <div className="bubble outgoing">{trip.managerComment}<small>14:40</small></div>}
        {(changePending || changed) && <article className="card request">
          <h2>Антон просит перенести даты</h2><p>{changeReason || 'Встречу перенесли на четверг'}</p>
          <div className="date-range"><span>Текущие даты<strong>{dates}</strong></span><span>Новые даты<strong>{changedDates}</strong></span></div>
          <div className="request-facts"><div><small>Было</small><strong>{rub(total)}</strong></div><div><small>Стало</small><strong>{rub(total + dateChangeFee)}</strong></div><div><small>Разница</small><strong>+{rub(dateChangeFee)}</strong></div></div>
        </article>}
        {changePending && <div className="request-actions"><Button onClick={() => onChangeDecision(true)}>Согласовать перенос</Button><Button tone="secondary" onClick={() => onChangeDecision(false)}>Оставить как было</Button></div>}
        {changed && <div className="bubble success">Даты перенесли на {changedDates}. Антон увидит обновлённую поездку.<small>17:08</small></div>}
      </motion.div>
      <div className="composer" aria-hidden="true"><IconTile name="plus" /><span>Сообщение</span><IconTile name="back" /></div>
    </div>
    {returning && <Modal title="Вернуть заявку с комментарием" onClose={() => setReturning(false)}><label className="modal-label">Что нужно поправить?<textarea value={comment} onChange={(event) => setComment(event.target.value)} /></label><Button className="block" disabled={!comment.trim()} onClick={() => { onReturn(comment.trim()); setReturning(false); }}>Вернуть заявку</Button></Modal>}
  </main>;
}
