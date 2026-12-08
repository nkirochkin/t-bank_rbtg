import { useState } from 'react';
import { Badge, Button, Chip, IconTile, Modal, Notification } from '../components/ui';
import { demoCatalog } from '../domain/demo-data';
import { calculateLimits } from '../domain/policy';
import type { Grade } from '../domain/types';
import { rub } from '../data/trip';

const grades = { specialist: 'Специалист', lead: 'Лид', director: 'Директор' } as const;

export function RulesScreen() {
  const [grade, setGrade] = useState<Grade>('specialist');
  const [support, setSupport] = useState(false);
  const [kazan, tobolsk, novosibirsk] = demoCatalog.cities;
  const rate = (city: typeof kazan) => calculateLimits(city, 1, grade);
  const tables = [
    { title: 'Отель за ночь', intro: 'Ищем ближе к месту встречи, с завтраком, если он укладывается в лимит', icon: 'hotel',
      headers: ['Город', 'Лимит'], rows: [
        ['Москва и Петербург', rate({ ...kazan, hotelTier: 'capital' }).hotelPerNight],
        ['Казань и миллионники', rate(kazan).hotelPerNight], ['Остальные города', rate(tobolsk).hotelPerNight],
      ] },
    { title: 'Перелёты', intro: 'Эконом. Вылет не раньше чем через 2 часа после окончания встречи', icon: 'plane',
      headers: ['Время в полёте', 'Билет в одну сторону'], rows: [
        ['До 2 часов: Петербург, Казань, Нижний Новгород', rate(kazan).flightOneWay],
        ['2–4 часа: Екатеринбург, Сочи, Омск', rate(tobolsk).flightOneWay],
        ['Больше 4 часов: Новосибирск, Иркутск, Владивосток', rate(novosibirsk).flightOneWay],
      ] },
  ];
  return <main className="container"><div className="screen-title"><h1>Правила поездок</h1><p>Коротко, что учитывает сервис. Всё это уже встроено в подбор, считать ничего не нужно</p></div>
    <div className="columns status-columns"><div className="stack">
      {tables.map((table) => <section key={table.title} className="card stack"><div className="card-heading"><IconTile name={table.icon} />
        <div><h2>{table.title}</h2><small>{table.intro}</small></div></div>
        <table className="workflow-rules-table"><thead><tr>{table.headers.map((value) => <th key={value} scope="col">{value}</th>)}</tr></thead>
          <tbody>{table.rows.map(([label, amount]) => <tr key={label}><td>{label}</td><td>{rub(Number(amount))}</td></tr>)}</tbody></table>
      </section>)}
      <section className="card stack"><h2>Если дороже лимита</h2><p>Процент считается от того лимита, который превышен: на билеты или на отель</p>
        {([
          ['В лимите', 'Причина не нужна, руководитель согласует в один клик', 'success'],
          ['До +10%', 'Допуск на колебания цен. Причина не нужна, руководитель видит превышение в карточке', 'warning'],
          ['От 10 до 30%', 'Нужна причина в один клик. Руководитель видит её и согласует за один заход', 'warning'],
          ['Больше 30%', 'Сотрудник сам не отправит. Заявку подхватывает тревел-менеджер и ищет вариант дешевле', 'negative'],
        ] as const).map(([label, detail, tone]) => <div key={label} className="workflow-rule"><Badge tone={tone}>{label}</Badge><p>{detail}</p></div>)}
      </section>
      <section className="card stack"><h2>Если цена изменилась или вариант закончился</h2>
        <p>Если бронь подорожала до 10%, выкупим сами. Если больше, спросим Ирину. Если рейс или отель закончился, подберём замену.</p></section>
      {[['Суточные','700 ₽ в день по России. Начислим на карту сразу после согласования'], ['Отчёт','Соберём из броней сами. Останется подтвердить в течение 3 дней после поездки'], ['Экономия','Если поездка вышла дешевле лимитов, 30% экономии остаётся у вас. Ею можно закрыть небольшое превышение в следующий раз']].map(([title, detail]) =>
        <section className="card stack" key={title}><h2>{title}</h2><p>{detail}</p></section>)}
    </div><aside className="stack">
      <section className="card stack"><h2>Ваш уровень</h2><div className="chips">{Object.entries(grades).map(([key, name]) =>
        <Chip key={key} selected={grade === key} onClick={() => setGrade(key as Grade)}>{name}</Chip>)}</div></section>
      <section className="card stack"><h2>Кто согласует</h2><strong>Ирина Соколова</strong><small>Владелец бюджета, отдел дизайна</small><p>Обычно отвечает за 3 часа. Если не ответит, бот напомнит сам.</p></section>
      <Notification tone="info" title="Не нашли ответ?" action={<Button tone="ghost" small onClick={() => setSupport(true)}>Поддержка</Button>}>Поддержка и тревел-менеджер отвечают круглосуточно</Notification>
    </aside></div>
    {support && <Modal title="Поддержка" onClose={() => setSupport(false)}><p>Поддержка и тревел-менеджер отвечают круглосуточно</p></Modal>}
  </main>;
}
