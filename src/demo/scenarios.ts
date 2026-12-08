import { azimut, catalogForDates, createDemoTrip, demoCatalog, demoNow, morningFlightAlternatives, scenarioSeeds } from '../domain/demo-data.ts';
import { applyAction, type Action } from '../domain/trip.ts';
import type { Actor, TripState } from '../domain/types.ts';

type Command = readonly [Action, Actor?];
export type Step = {
  path: string;
  label?: string;
  hint?: string;
  showHintWhenCollapsed?: boolean;
  ms?: number;
  commands?: readonly Command[];
  build?: boolean;
  priceStage?: 'checking' | 'updated' | 'replacement' | 'resolved';
  error?: 'no-hotel';
  edit?: 'other';
};
type Scenario = { id: string; group: string; title: string; steps: readonly Step[] };

const hero: Step = { path: '/', label: 'Собрать поездку', hint: 'Оформите командировку в Казань', build: true };
const loading: Step = { path: '/loading', ms: 2500, hint: 'Подбираем рейсы и отель' };
const ready: Step = { path: '/trip', label: 'Проверить' };
const review: Step = { path: '/review', label: 'Отправить', hint: 'Отправьте заявку, её получит Ирина', commands: [[{ type: 'submit' }]] };
const waiting: Step = { path: '/status', label: 'Ответить' };
const waitingAuto: Step = {
  path: '/status', ms: 12000, hint: 'Через 12 секунд Ирина согласует заявку', showHintWhenCollapsed: true, commands: [[{ type: 'approve' }, 'irina']],
};
const approve: Command = [{ type: 'approve' }, 'irina'];
const begin: Command = [{ type: 'beginPurchase' }, 'bot'];
const book: Command = [{ type: 'completePurchase' }, 'bot'];
const travel: Command = [{ type: 'startTrip' }, 'bot'];
const manager: Step = { path: '/approvals', label: 'Согласовать', commands: [approve] };
const done: Step = { path: '/status' };
const noHotel: Command = [{ type: 'removeHotel' }];
const other: Command = [{ type: 'setNoHotelReason', reason: 'other', text: 'Остановлюсь у коллеги' }];
const friend: Command = [{ type: 'setNoHotelReason', reason: 'stay_with_friends' }];
const expensive: Command = [{ type: 'selectHotel', hotelId: 'suleiman' }];
const reason: Command = [{ type: 'setOverLimitReason', text: 'Встречи каждое утро, такси не нужно' }];
const substitute: Command = [{ type: 'pickAlternative', index: 0 }];
const replacementHotel = demoCatalog.hotels.find((hotel) => hotel.id === 'tatarstan')!;
const editor = createDemoTrip().trip;
const priceCheck = scenarioSeeds['check-prices'];

const scenarioList: readonly Scenario[] = [
  { id: 'in-limit', group: 'Бриф', title: 'Основной путь', steps: [
    hero, loading, ready, review, waitingAuto,
    { path: '/approvals', label: 'К поездке', hint: 'Ирина согласовала поездку', commands: [begin, book, travel] },
    { path: '/in-trip' },
  ] },
  { id: 'over-limit', group: 'Бриф', title: 'Отель дороже лимита', steps: [
    { ...hero, commands: [expensive] }, { path: '/hotels?over=1', label: 'Оставить с причиной', commands: [reason] },
    review, waiting, manager, done,
  ] },
  { id: 'returned', group: 'Юрист', title: 'Ирина вернула заявку', steps: [
    { ...hero, commands: [expensive, reason] }, review,
    { ...manager, label: 'Вернуть с комментарием', commands: [[{ type: 'return', text: 'Отель дороговат. Возьми Azimut Бауман, он тоже рядом с офисом. Остальное ок', requires: 'hotel' }, 'irina']] },
    { path: '/returned', label: 'Заменить отель', commands: [[{ type: 'selectHotel', hotelId: azimut.id }]] },
    { path: '/returned', label: 'Отправить снова', commands: [[{ type: 'resubmit' }]] }, done,
  ] },
  { id: 'change-dates', group: 'Юрист', title: 'Перенос дат', steps: [
    { ...hero, commands: [[{ type: 'submit' }], approve, begin] },
    { path: '/status', label: 'Изменить даты' },
    { path: '/change-dates', label: 'Отправить заявку', hint: 'Пока Ирина не ответила, поездка остаётся прежней', commands: [[{ type: 'requestChange', changeType: 'dates', after: scenarioSeeds['change-dates'].after, reason: 'Встречу перенесли на четверг' }]] },
    { path: '/approvals', label: 'Согласовать перенос', commands: [[{ type: 'approveChange' }, 'irina']] }, done,
  ] },
  { id: 'replace-hotel', group: 'Юрист', title: 'Замена отеля', steps: [
    { ...hero, commands: [[{ type: 'submit' }], approve] },
    { path: '/status', label: 'Изменить отель' },
    { path: '/hotels?change=1', label: 'Предложить замену', commands: [[{ type: 'requestChange', changeType: 'hotel_replace', after: { ...editor, hotel: replacementHotel } }]] },
    { path: '/approvals', label: 'Согласовать замену', commands: [[{ type: 'approveChange' }, 'irina']] }, done,
  ] },
  { id: 'flight-cancelled', group: 'Юрист', title: 'Рейс отменили', steps: [
    { ...hero, commands: [[{ type: 'submit' }], approve, begin, book] },
    { path: '/status', ms: 1600, hint: 'Проверяем статус рейса', commands: [[{ type: 'flightCancelled', alternatives: [...scenarioSeeds['flight-cancelled'].alternatives] }, 'bot']] },
    { path: '/status', label: 'Взять новый рейс', commands: [substitute] }, done,
  ] },
  { id: 'price-increased', group: 'Юрист', title: 'Цена выросла до выкупа', steps: [
    { ...hero, commands: [[{ type: 'submit' }], approve] },
    { path: '/status', ms: 2200, hint: 'Проверяем цену перед выкупом', commands: [begin] },
    { path: '/status', ms: 2400, commands: [[{ type: 'completePurchase', quote: scenarioSeeds['price-increased'].quoteAtPurchase }, 'bot']] },
    done,
  ] },
  { id: 'no-hotel', group: 'Продакт', title: 'Поездка без отеля', steps: [
    hero, { path: '/trip', label: 'Отель не нужен', commands: [noHotel] },
    { path: '/trip', label: 'Отправить', hint: 'Попробуйте отправить заявку без причины' },
    { path: '/trip', error: 'no-hotel', label: 'Другое' },
    { path: '/trip', label: 'Сохранить причину', edit: 'other', commands: [other] },
    review, waiting, manager, done,
  ] },
  { id: 'add-hotel', group: 'Продакт', title: 'Добавить отель', steps: [
    { ...hero, commands: [noHotel, friend, [{ type: 'submit' }], approve] },
    { path: '/status', label: 'Добавить отель' },
    { path: '/hotels?add=1', label: 'Отправить заявку Ирине', commands: [[{ type: 'addHotelAfterApproval', hotelId: azimut.id }]] },
    { path: '/approvals', label: 'Согласовать отель', commands: [[{ type: 'approveAddHotel' }, 'irina']] }, done,
  ] },
  { id: 'check-prices', group: 'Разработчик', title: 'Проверка цен', steps: [
    hero, { path: '/trip', label: 'Проверить цены' },
    { path: '/trip', ms: 850, priceStage: 'checking', hint: 'Проверяем цены и места…', commands: [[{ type: 'recheckQuote', quote: priceCheck.quoteAtSubmit }]] },
    { path: '/trip', label: 'Проверить наличие', priceStage: 'updated', commands: [[{ type: 'submit', alternatives: [...priceCheck.alternatives] }]] },
    { path: '/trip', label: 'Взять другой рейс', priceStage: 'replacement', commands: [substitute] },
    review, done,
  ] },
  { id: 'approve-price-diff', group: 'Разработчик', title: 'Ирина согласует доплату', steps: [
    { ...hero, commands: [[{ type: 'submit' }], approve, begin] },
    { path: '/status', ms: 2400, hint: 'Цена изменилась при бронировании', commands: [[{ type: 'completePurchase', quote: scenarioSeeds['approve-price-diff'].quoteAtPurchase }, 'bot']] },
    { path: '/approvals', label: 'Согласовать доплату', commands: [[{ type: 'approvePriceDiff' }, 'irina']] }, done,
  ] },
  { id: 'booking-changed', group: 'Разработчик', title: 'Отель закончился при бронировании', steps: [
    { ...hero, commands: [[{ type: 'submit' }], approve, begin] },
    { path: '/status', ms: 2400, hint: 'Проверяем места в отеле', commands: [[{ type: 'completePurchase', alternatives: [...scenarioSeeds['booking-changed'].alternatives] }, 'bot']] },
    { path: '/booking-options', label: 'Забронировать', commands: [substitute] }, done,
  ] },
];

const groupOrder = ['Разработчик', 'Продакт', 'Юрист', 'Бриф'];
export const scenarios = groupOrder.flatMap((group) => scenarioList.filter((scenario) => scenario.group === group));
export const mainScenario = scenarios.find(({ id }) => id === 'in-limit')!;

export function scenarioEventTime(type: Action['type'], previousAt = demoNow) {
  const planned = type === 'submit' ? '2026-11-28T14:32:00+03:00'
    : type === 'approve' ? '2026-11-28T14:40:00+03:00' : demoNow;
  return new Date(Math.max(Date.parse(planned), Date.parse(previousAt) + 60_000)).toISOString();
}

export function runStep(step: Step, state?: TripState, built?: TripState): TripState | undefined {
  let next = step.build ? built ?? createDemoTrip() : state;
  if (!next) return next;
  for (const [command, actor = 'anton'] of step.commands ?? []) {
    let action = command;
    if (step.priceStage === 'updated' && command.type === 'submit') {
      const alternatives = morningFlightAlternatives(next.trip);
      if (!alternatives.length) continue;
      action = { ...command, alternatives };
    }
    const result = applyAction(next, action, { actor, at: scenarioEventTime(action.type, next.history.at(-1)?.at), catalog: catalogForDates(next.trip.form) });
    if (!result.ok && result.code !== 'OPTION_GONE') {
      throw new Error(action.type + ': ' + result.code);
    }
    next = result.state;
  }
  return next;
}

export function replay(scenario: Scenario, index: number): TripState | undefined {
  return scenario.steps.slice(0, index).reduce<TripState | undefined>((state, step) => runStep(step, state), undefined);
}

export function readScenario(search: string) {
  const params = new URLSearchParams(search);
  const scenario = scenarios.find(({ id }) => id === params.get('scenario'));
  const step = params.get('step');
  if (!scenario || step === null || !/^\d{1,8}$/.test(step)) return undefined;
  const index = Math.max(0, Math.min(Number(step) - 1, scenario.steps.length - 1));
  return { scenario, index, step: scenario.steps[index] };
}

export function stepUrl(scenario: Scenario, index: number) {
  const [path, search] = scenario.steps[index].path.split('?');
  const params = new URLSearchParams(search);
  params.set('scenario', scenario.id);
  params.set('step', String(index + 1));
  return path + '?' + params.toString();
}

export function manualMainStep(path: string, trip: TripState['trip'] | undefined, hasDestination: boolean) {
  if (path === '/' && hasDestination) return 0;
  if (!trip) return undefined;
  if (path === '/loading') return 1;
  if (path === '/trip' && trip.status === 'draft') return 2;
  if (path === '/review' && trip.status === 'draft') return 3;
  if (path === '/status' && trip.status === 'pending_approval') return 4;
  if (path === '/approvals' || path === '/manager') return 5;
  if (path === '/status' && ['approved', 'purchasing', 'tickets_ready'].includes(trip.status)) return 5;
  if (path === '/in-trip' && trip.status === 'in_trip') return 6;
}
