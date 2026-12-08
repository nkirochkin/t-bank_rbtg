import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { dateKey, dateLabel, daysLabel, formatRange, nightCount, parseDay, shiftDay, type DateRange } from '../data/calendar';
import { Button, Icon } from './ui';

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function monthStart(day: string, offset = 0) {
  const date = parseDay(day.slice(0, 7) + '-01');
  date.setUTCMonth(date.getUTCMonth() + offset);
  return dateKey(date);
}

export function DatePicker({ value, onChange, label = 'Даты' }: { value: DateRange; onChange: (range: DateRange) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState({ above: false, height: 400 });
  const [draft, setDraft] = useState(value);
  const [cursor, setCursor] = useState(value.start);
  const [selectingEnd, setSelectingEnd] = useState(false);
  const [month, setMonth] = useState(monthStart(value.start));
  const field = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const id = useId();
  const reduce = useReducedMotion();
  const first = shiftDay(month, -((parseDay(month).getUTCDay() + 6) % 7));
  const nights = nightCount(draft);
  const compact = placement.height < 392;
  const days = Array.from({ length: 42 }, (_, index) => shiftDay(first, index));

  function close() {
    setOpen(false);
    field.current?.focus({ preventScroll: true });
  }

  function show() {
    if (open) { close(); return; }
    const bounds = field.current?.getBoundingClientRect();
    if (bounds) {
      const roomAbove = bounds.top - 16;
      const roomBelow = window.innerHeight - bounds.bottom - 16;
      const above = roomBelow < 392 && roomAbove > roomBelow;
      setPlacement({ above, height: Math.max(180, above ? roomAbove : roomBelow) });
    }
    setDraft(value);
    setCursor(value.start);
    setMonth(monthStart(value.start));
    setSelectingEnd(false);
    setOpen(true);
    requestAnimationFrame(() => picker.current?.querySelector<HTMLButtonElement>('[tabindex="0"][data-day]')?.focus({ preventScroll: true }));
  }

  function focusDay(day: string) {
    setCursor(day);
    setMonth(monthStart(day));
    requestAnimationFrame(() => picker.current?.querySelector<HTMLButtonElement>('[data-day="' + day + '"]')?.focus());
  }

  function select(day: string) {
    setCursor(day);
    if (!selectingEnd || day <= draft.start) {
      setDraft({ start: day, end: day });
      setSelectingEnd(true);
    } else {
      setDraft({ start: draft.start, end: day });
      setSelectingEnd(false);
    }
  }

  function onDayKey(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key in offsets) {
      event.preventDefault();
      focusDay(shiftDay(day, offsets[event.key]));
    }
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      focusDay(monthStart(day, event.key === 'PageUp' ? -1 : 1));
    }
  }

  return <div className="calendar-anchor" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={(event) => {
    if (event.key === 'Escape' && open) { event.stopPropagation(); close(); }
  }}>
    <button ref={field} type="button" className="field field-date" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} onClick={show}>
      <span>{label}</span>{formatRange(value)}, {daysLabel(nightCount(value) + 1)}<Icon name="calendar" />
    </button>
    <AnimatePresence>
      {open && <motion.div ref={picker} role="dialog" aria-label="Даты поездки" id={id} className="calendar-popover"
        style={{
          ...(placement.above ? { top: 'auto', bottom: 'calc(100% + 6px)' } : {}),
          maxHeight: placement.height,
          padding: compact ? 12 : undefined,
          overflowY: 'auto',
        }}
        initial={reduce ? false : { opacity: 0, y: -5, scale: .985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: reduce ? 0 : -4 }}
        transition={{ duration: reduce ? 0 : .17 }}>
        <div className="calendar-header" style={{ marginBottom: compact ? 4 : undefined }}>
          <button type="button" className="calendar-arrow previous" aria-label="Предыдущий месяц" onClick={() => {
            const next = monthStart(month, -1); setMonth(next); setCursor(next);
          }}><Icon name="chevron" /></button>
          <strong aria-live="polite">{dateLabel(month, { month: 'long', year: 'numeric' }).replace(/ г\.$/, '')}</strong>
          <button type="button" className="calendar-arrow next" aria-label="Следующий месяц" onClick={() => {
            const next = monthStart(month, 1); setMonth(next); setCursor(next);
          }}><Icon name="chevron" /></button>
        </div>
        <div role="grid" aria-label="Календарь" className="calendar-grid">
          <div role="row">{weekdays.map((name) => <span role="columnheader" key={name}>{name}</span>)}</div>
          {Array.from({ length: 6 }, (_, week) => <div role="row" key={week}>{days.slice(week * 7, week * 7 + 7).map((day) => {
            const edge = day === draft.start || day === draft.end;
            const inRange = day > draft.start && day < draft.end;
            return <div key={day} role="gridcell" aria-selected={edge || inRange} className={(inRange ? 'calendar-in-range ' : '') + (day.slice(0, 7) !== month.slice(0, 7) ? 'calendar-outside' : '')}>
              <button type="button" data-day={day} tabIndex={day === cursor ? 0 : -1} className={edge ? 'calendar-edge' : undefined}
                style={{ minHeight: compact ? 27 : undefined }} aria-label={dateLabel(day, { day: 'numeric', month: 'long', year: 'numeric' })}
                onKeyDown={(event) => onDayKey(event, day)} onClick={() => select(day)}>{Number(day.slice(-2))}</button>
            </div>;
          })}</div>)}
        </div>
        <p aria-live="polite" className="calendar-caption" style={{ marginBlock: compact ? 6 : undefined }}>
          {selectingEnd ? 'Выберите дату возвращения' : nights > 30 ? 'Выберите поездку до 30 ночей' : formatRange(draft) + ', ' + daysLabel(nights + 1)}
        </p>
        <Button className="block" small={compact} disabled={nights < 1 || nights > 30} onClick={() => { onChange(draft); close(); }}>Подтвердить даты</Button>
      </motion.div>}
    </AnimatePresence>
  </div>;
}
