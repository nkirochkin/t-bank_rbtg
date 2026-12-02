export type DateRange = { start: string; end: string };

export const defaultRange: DateRange = { start: '2026-12-02', end: '2026-12-04' };
export const dayMs = 86_400_000;

export function parseDay(day: string) {
  return new Date(day + 'T12:00:00Z');
}

export function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function shiftDay(day: string, offset: number) {
  return dateKey(new Date(parseDay(day).getTime() + offset * dayMs));
}

export function nightCount(range: DateRange) {
  return Math.round((parseDay(range.end).getTime() - parseDay(range.start).getTime()) / dayMs);
}

export function dateLabel(day: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...options }).format(parseDay(day));
}

export function formatRange({ start, end }: DateRange) {
  const endLabel = dateLabel(end, { day: 'numeric', month: 'long' });
  return start.slice(0, 7) === end.slice(0, 7)
    ? Number(start.slice(-2)) + '–' + endLabel
    : dateLabel(start, { day: 'numeric', month: 'long' }) + ' – ' + endLabel;
}

export function countLabel(count: number, forms: [string, string, string]) {
  const last = count % 10;
  const form = count % 100 >= 11 && count % 100 <= 14 ? 2 : last === 1 ? 0 : last >= 2 && last <= 4 ? 1 : 2;
  return count + ' ' + forms[form];
}

export const daysLabel = (days: number) => countLabel(days, ['день', 'дня', 'дней']);
export const nightsLabel = (nights: number) => countLabel(nights, ['ночь', 'ночи', 'ночей']);
export const shiftRange = (range: DateRange) => ({ start: shiftDay(range.start, 1), end: shiftDay(range.end, 1) });
