import { useState } from 'react';
import { Button, Icon, IconTile, IrinaAvatar, Modal } from '../components/ui';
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
  return <main className="container rules-screen"><div className="screen-title"><h1>Правила поездок</h1><p>Коротко, что учитывает сервис. Всё это уже встроено в подбор, считать ничего не нужно</p></div>
    <div className="columns status-columns"><div className="stack">
      {tables.map((table) => <section key={table.title} className="card stack"><div className="card-heading"><IconTile name={table.icon} />
        <div><h2>{table.title}</h2><small>{table.intro}</small></div></div>
        <table className="workflow-rules-table"><thead><tr>{table.headers.map((value) => <th key={value} scope="col">{value}</th>)}</tr></thead>
          <tbody>{table.rows.map(([label, amount]) => <tr key={label}><td>{label}</td><td>{rub(Number(amount))}</td></tr>)}</tbody></table>
      </section>)}
      <section className="card stack"><div className="card-heading"><IconTile name="info" /><div><h2>Если дороже лимита</h2><small>Процент считается от того лимита, который превышен: на билеты или на отель</small></div></div><div className="workflow-rule-list">
        {([
          ['В лимите', 'Причина не нужна, руководитель согласует в один клик', 'success'],
          ['До +10%', 'Допуск на колебания цен. Причина не нужна, руководитель видит превышение в карточке', 'tolerance'],
          ['От 10 до 30%', 'Нужна причина в один клик. Руководитель видит её и согласует за один заход', 'warning'],
          ['Больше 30%', 'Сотрудник сам не отправит. Заявку подхватывает тревел-менеджер и ищет вариант дешевле', 'negative'],
        ] as const).map(([label, detail, tone]) => <div key={label} className="workflow-rule"><i className={tone} aria-hidden="true" /><div><strong>{label}</strong><small>{detail}</small></div></div>)}</div>
      </section>
      {[
        ['Если цена изменилась или вариант закончился', 'Поставщик не гарантирует цену и наличие, поэтому проверяем их перед отправкой и перед бронью. Рост до 10% доплачиваем сами, если больше, руководителю придёт только разница. Закончившийся вариант заменим таким же в лимите', 'wallet'],
        ['Суточные', '700 ₽ в день по России. Начислим на карту сразу после согласования', 'wallet'],
        ['Отчёт', 'Соберём из броней сами. Останется подтвердить в течение 3 дней после поездки', 'doc'],
        ['Экономия', 'Если поездка вышла дешевле лимитов, 30% экономии остаётся у вас. Ею можно закрыть небольшое превышение в следующий раз', 'wallet'],
      ].map(([title, detail, icon]) => <section key={title} className="card card-heading"><IconTile name={icon} />
        <div><h2>{title}</h2><small>{detail}</small></div>
      </section>)}
    </div><aside className="stack">
      <section className="card stack"><small>Ваш уровень</small><h2>{grades[grade]}</h2><div className="workflow-grade-options">
        {Object.entries(grades).map(([key, name], index) => <button key={key} type="button" aria-pressed={grade === key}
          onClick={() => setGrade(key as Grade)}><span>{name}</span><span>{['×1', '×1,15', '×1,3'][index]}</span></button>)}</div></section>
      <section className="card stack"><small>Кто согласует</small><div className="card-heading"><IrinaAvatar /><div><strong>Ирина Соколова</strong>
        <small>Владелец бюджета, отдел дизайна</small></div></div><small>Обычно отвечает за 3 часа. Если не ответит, бот напомнит сам.</small></section>
      <section className="card stack"><strong>Не нашли ответ?</strong><small>Поддержка и тревел-менеджер отвечают круглосуточно</small>
        <Button tone="secondary" small onClick={() => setSupport(true)}><Icon name="support" />Поддержка</Button></section>
    </aside></div>
    {support && <Modal title="Поддержка" onClose={() => setSupport(false)}><p>Поддержка и тревел-менеджер отвечают круглосуточно</p></Modal>}
  </main>;
}
