import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Breadcrumbs, Banner, Button, Chip, Icon, Progress } from '../components/ui';
import { dateLabel, dateKey, parseDay, shiftDay } from '../data/calendar';
import { catalogForDates, demoCatalog, users } from '../domain/demo-data';
import { calculateLimits } from '../domain/policy';
import type { Trip, TripForm } from '../domain/types';
import { rub } from '../data/trip';
import { useEffect } from 'react';

export type SearchFields = { cityId: string; date: string; time: string; back: string; budget: string; purpose: string };
export const emptySearch: SearchFields = { cityId: '', date: '', time: '', back: '', budget: '', purpose: '' };
const minDate = '2026-11-28';
const times = ['09:00', '10:00', '11:00', '12:00', '14:00'];
const budgets = ['Отдел дизайна', 'Продуктовая команда', 'Маркетинг'];
const purposes = ['Встреча с командой', 'Конференция', 'Встреча с партнёрами', 'Работа в офисе', 'Другое'];
const zoneOffsets: Record<string, string> = { kazan: '+03:00', tobolsk: '+05:00', novosibirsk: '+07:00' };

export function searchForm(fields: SearchFields): TripForm {
  const offset = zoneOffsets[fields.cityId] || '+03:00';
  return {
    cityId: fields.cityId, meetingAt: fields.date + 'T' + fields.time + ':00' + offset,
    backAt: (fields.back || shiftDay(fields.date, 2)) + 'T20:00:00' + offset,
    budget: fields.budget || budgets[0], purpose: fields.purpose || purposes[0],
  };
}

function DayPicker({ value, min, onChange }: { value: string; min: string; onChange: (value: string) => void }) {
  const [month, setMonth] = useState((value || (min > '2026-12-01' ? min : '2026-12-01')).slice(0, 7) + '-01');
  const first = shiftDay(month, -((parseDay(month).getUTCDay() + 6) % 7));
  const last = parseDay(month);
  last.setUTCMonth(last.getUTCMonth() + 1);
  last.setUTCDate(0);
  const weeks = Math.ceil(((parseDay(month).getUTCDay() + 6) % 7 + last.getUTCDate()) / 7);
  function step(delta: number) {
    const next = parseDay(month);
    next.setUTCMonth(next.getUTCMonth() + delta);
    setMonth(dateKey(next));
  }
  return <>
    <div className="calendar-header">
      <button className="calendar-arrow previous" type="button" aria-label="Предыдущий месяц" onClick={() => step(-1)}><Icon name="chevron" /></button>
      <strong>{dateLabel(month, { month: 'long', year: 'numeric' }).replace(/ г\.$/, '')}</strong>
      <button className="calendar-arrow" type="button" aria-label="Следующий месяц" onClick={() => step(1)}><Icon name="chevron" /></button>
    </div>
    <div className="calendar-grid" role="grid" aria-label="Календарь">
      <div role="row">{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((day) => <span role="columnheader" key={day}>{day}</span>)}</div>
      {Array.from({ length: weeks }, (_, week) => <div role="row" key={week}>
        {Array.from({ length: 7 }, (_, index) => {
          const day = shiftDay(first, week * 7 + index);
          if (day.slice(0, 7) !== month.slice(0, 7)) return <div key={day} role="gridcell" aria-disabled="true" />;
          return <div key={day} role="gridcell" aria-selected={day === value}>
            <button type="button" disabled={day < min} className={day === value ? 'calendar-edge' : undefined}
              aria-label={dateLabel(day, { day: 'numeric', month: 'long', year: 'numeric' })} onClick={() => onChange(day)}>{Number(day.slice(-2))}</button>
          </div>;
        })}
      </div>)}
    </div>
  </>;
}

export function SearchHero({ fields, onChange, onSubmit, leaving, error }: {
  fields: SearchFields; onChange: (fields: SearchFields) => void; onSubmit: () => void; leaving: boolean; error?: string;
}) {
  const [open, setOpen] = useState<keyof SearchFields>();
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const cityInput = useRef<HTMLInputElement>(null);
  const timeButtons = useRef<HTMLDivElement>(null);
  const cityList = useId();
  const reduce = useReducedMotion();
  const city = demoCatalog.cities.find((entry) => entry.id === fields.cityId);
  const options = demoCatalog.cities.filter((entry) => entry.name.toLowerCase().includes(query.toLowerCase()));
  const active = !fields.date ? 'date' : !fields.time ? 'time' : undefined;
  const nights = fields.back && fields.date ? Math.max(0, (Date.parse(fields.back) - Date.parse(fields.date)) / 86_400_000) : 2;
  const limits = city && calculateLimits(city, nights, users.anton.grade);
  const short = (day: string) => dateLabel(day, { day: 'numeric', month: 'short' }).replace(/\.$/, '');
  const patch = (change: Partial<SearchFields>) => onChange({ ...fields, ...change });

  function show(field: keyof SearchFields) {
    setOpen(field);
    if (field === 'cityId') {
      setQuery('');
      setHighlight(0);
      cityInput.current?.focus();
    }
    if (field === 'time') requestAnimationFrame(() => timeButtons.current?.querySelector('button')?.focus());
  }

  function selectCity(id: string) { if (id !== 'kazan') return; patch({ cityId: id }); setOpen('date'); }
  function selectTime(time: string) {
    patch({ time, back: fields.back || shiftDay(fields.date, 2), budget: fields.budget || budgets[0], purpose: fields.purpose || purposes[0] });
    setOpen(undefined);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (leaving) return;
    if (!city) return show('cityId');
    if (active) return show(active);
    setOpen(undefined);
    onSubmit();
  }

  function field(key: 'date' | 'back' | 'budget' | 'purpose', title: string, value: string, icon: string, children: ReactNode) {
    const visible = open === key || key === 'date' && open === 'time';
    return <div className="live-search-control">
      <button type="button" className="live-field" aria-expanded={visible} onClick={() => visible ? setOpen(undefined) : show(key)}>
        {icon === 'calendar' && <span className="hero-field-icon hero-calendar-icon" aria-hidden="true" />}
        <span><small>{title}</small><span className="live-field-value"><span className={!value ? 'placeholder' : undefined}>{value || (key === 'date' ? 'Дата и время' : key === 'back' ? 'Дата' : 'Выберите')}</span>
          {icon === 'chevron' && <i className="hero-field-icon hero-chevron-icon" aria-hidden="true" />}</span></span>
      </button>
      {visible && <div className="live-popover">{children}</div>}
    </div>;
  }

  return <main className={'live-hero' + (leaving ? ' live-hero-leaving' : '')} onKeyDown={(event) => {
    if (event.key === 'Escape') setOpen(undefined);
  }}>
    <img className="live-hero-bg" src="/art/hero-workflow.webp" alt="" fetchPriority="high" />
    <div className="live-hero-content">
      <h1 aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {!city ? <motion.span key="question" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>Куда поедем?<i aria-hidden className="live-caret" /></motion.span>
            : <motion.span key="phrase" className="live-phrase" initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }}>
              <button type="button" onClick={() => show('cityId')}>{city.name},</button>
              <button type="button" className={!fields.date ? 'empty' : ''} data-active={active === 'date'} onClick={() => show('date')}>
                {fields.date ? dateLabel(fields.date, { day: 'numeric', month: 'long' }) + ',' : 'когда,'}{active === 'date' && <i aria-hidden className="live-caret" />}
              </button>
              <button type="button" className={!fields.time ? 'empty' : ''} data-active={active === 'time'} onClick={() => show('time')}>
                {fields.time ? 'к ' + fields.time : 'к скольки?'}{active !== 'date' && <i aria-hidden className="live-caret" />}
              </button>
            </motion.span>}
        </AnimatePresence>
      </h1>
      <p>Город, даты и время встречи. Билеты и отель подберём сами, в пределах лимитов компании.</p>
      <form className="live-search" onSubmit={submit}>
        <div className="live-search-control">
          <label className="live-field" data-open={open === 'cityId'}>
            <span className="hero-field-icon hero-pin-icon" aria-hidden="true" /><span><small>Куда</small><input ref={cityInput} value={open === 'cityId' ? query : city?.name ?? ''} placeholder="Город"
              role="combobox" aria-label="Куда" aria-expanded={open === 'cityId'} aria-controls={open === 'cityId' ? cityList : undefined}
              aria-activedescendant={open === 'cityId' && options[highlight] ? cityList + '-' + highlight : undefined}
              onFocus={() => { setOpen('cityId'); setQuery(''); setHighlight(0); }}
              onChange={(event) => { setQuery(event.target.value); setHighlight(0); if (!event.target.value) patch({ cityId: '' }); }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && open === 'cityId' && options[highlight]) { event.preventDefault(); selectCity(options[highlight].id); }
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault(); setHighlight((index) => Math.max(0, Math.min(options.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
                }
              }} /></span>
          </label>
          {open === 'cityId' && <div className="live-popover"><small>Недавние</small><div role="listbox" id={cityList}>
            {options.map((entry, index) => <button type="button" role="option" aria-selected={index === highlight} aria-disabled={entry.id !== 'kazan'} disabled={entry.id !== 'kazan'} id={cityList + '-' + index} key={entry.id} onClick={() => selectCity(entry.id)}>
              <Icon name="pin" /><span>{entry.name}<small>{entry.id === 'kazan' ? entry.region + ' · ездили в октябре' : 'В демо доступна только Казань'}</small></span>
            </button>)}
            {!options.length && <small>Город не найден</small>}
          </div></div>}
        </div>
        {field('date', 'Быть на месте', fields.date ? short(fields.date) + (fields.time ? ', к ' + fields.time : '') : '', 'calendar', <>
          <DayPicker value={fields.date} min={minDate} onChange={(date) => {
            patch({ date, time: '', back: '' }); show('time');
          }} />
          <div ref={timeButtons} className="live-times"><small>Быть на месте к</small><div className="chips">
            {times.map((time) => <Chip key={time} selected={fields.time === time} disabled={!fields.date} onClick={() => selectTime(time)}>{time}</Chip>)}
          </div></div>
        </>)}
        {field('back', 'Обратно', fields.back ? short(fields.back) + ', вечером' : '', 'calendar',
          <DayPicker value={fields.back} min={fields.date || minDate} onChange={(back) => { patch({ back }); setOpen(undefined); }} />)}
        {field('budget', 'Бюджет', fields.budget, 'chevron', <div className="live-options">{budgets.map((budget) => <button type="button" key={budget} onClick={() => { patch({ budget }); setOpen(undefined); }}>{budget}</button>)}</div>)}
        {field('purpose', 'Цель', fields.purpose, 'chevron', <div className="live-options">{purposes.map((purpose) => <button type="button" key={purpose} onClick={() => { patch({ purpose }); setOpen(undefined); }}>{purpose}</button>)}</div>)}
        <Button type="submit" disabled={leaving}>Собрать поездку</Button>
      </form>
      {error && <p role="alert" className="field-error">{error}</p>}
      {limits && <div className="live-limit" data-hidden={Boolean(open)} aria-hidden={Boolean(open)}><Icon name="wallet" />Лимит на поездку до {rub(limits.total)}<span className="live-limit-separator" aria-hidden="true">·</span><small>Согласует Ирина Соколова, обычно за 3 часа</small></div>}
    </div>
  </main>;
}

export function LoadingScreen({ trip, onDone, guided = false }: { trip: Trip; onDone: () => void; guided?: boolean }) {
  const [step, setStep] = useState(0);
  const city = catalogForDates(trip.form).cities.find((entry) => entry.id === trip.form.cityId);
  useEffect(() => {
    const timers = [540, 1150, 1780, 2280].map((delay, index) => window.setTimeout(() => setStep(index + 1), delay));
    const done = guided ? undefined : window.setTimeout(onDone, 2500);
    return () => { timers.forEach(window.clearTimeout); window.clearTimeout(done); };
  }, [onDone, guided]);
  const stages = [
    ['Нашли рейсы на даты поездки', 'Москва ⇄ ' + city?.name + ', прямые'],
    ['Оставили те, что успевают к встрече', trip.form.cityId === 'kazan' ? 'Прилёт до 09:45, вылет после 18:00' : 'С учётом времени дороги от аэропорта'],
    ['Ищем отели рядом с офисом', 'В радиусе 20 минут пешком'],
    ['Сверяем с лимитами', 'Чтобы потом ничего не пришлось объяснять'],
  ];
  return <main className="container loading-screen">
    <div className="screen-title"><Breadcrumbs>Новая поездка</Breadcrumbs><h1>Собираем поездку</h1>
      <p>Ищем рейсы и отели, сверяем с лимитами компании.</p><Progress label="Подборка" step={2} /></div>
    <div className="columns booking-columns">
      <div className="stack">
        <section className="card" aria-live="polite"><ol className="timeline">
          {stages.map(([title, detail], index) => <li key={title} className={index < step ? 'done' : index === step ? 'current' : 'upcoming'}>
            <span className="step-marker" aria-hidden>{index < step && <Icon name="check" />}</span><div><strong>{title}</strong><small>{detail}</small></div>
          </li>)}
        </ol></section>
        {[0, 1].map((index) => <div key={index} className="card skeleton-ticket" aria-hidden><i /><div><i /><i /><i /></div><i /></div>)}
      </div>
      <aside className="stack"><Banner image="search" title="Ищем лучшее" caption="Рейсы к встрече и отели рядом с офисом" light />
        <div className="card skeleton-side" aria-hidden>{[24, 100, 100, 100, 49, 100].map((width, index) => <i key={index} style={{ width: width + '%' }} />)}</div>
      </aside>
    </div>
  </main>;
}
