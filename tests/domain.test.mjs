import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateCosts, calculateLimits, classify, flightWindows, priceNeedsApproval } from '../src/domain/policy.ts';
import { azimut, catalogForDates, createDemoTrip, defaultForm, demoCatalog, demoNow, pastTrips, scenarioSeeds } from '../src/domain/demo-data.ts';
import { applyAction, buildTrip, canResubmit } from '../src/domain/trip.ts';
import { loadVersioned, storeVersioned } from '../src/domain/store.ts';

const [kazan, tobolsk, novosibirsk] = demoCatalog.cities;
const context = (actor = 'anton', at = demoNow) => ({ actor, at, catalog: demoCatalog });
function act(state, action, actor, at) {
  const result = applyAction(state, action, context(actor, at));
  assert.equal(result.ok, true, JSON.stringify(action) + ': ' + result.code);
  assert.equal(result.state.history.length, state.history.length + 1);
  assert.equal(result.state.history.at(-1).before, state.trip);
  return result.state;
}
const submit = (state = createDemoTrip()) => act(state, { type: 'submit' });
const approve = (state = submit()) => act(state, { type: 'approve' }, 'irina');
const purchase = () => act(approve(), { type: 'beginPurchase' }, 'bot');

test('policy rates apply to city, nights and grade with rounding up', () => {
  assert.equal(calculateLimits(kazan, 2, 'specialist').total, 28000);
  assert.equal(calculateLimits(tobolsk, 2, 'specialist').total, 36000);
  const lead = calculateLimits(kazan, 2, 'lead');
  assert.equal(lead.flightOneWay, 10400);
  assert.equal(lead.hotelPerNight, 5800);
  assert.equal(calculateLimits(novosibirsk, 2, 'director').flights, 52000);
});

test('policy uses category limits with inclusive 10% and 30% boundaries', () => {
  assert.deepEqual([5000, 5400, 5500, 6000, 6500, 6600].map((rate) => classify(rate, 5000)),
    ['in', 'tolerance', 'tolerance', 'reason', 'reason', 'travel_manager']);
  const { trip } = createDemoTrip();
  assert.equal(calculateCosts({ ...trip, hotel: { ...azimut, pricePerNight: 6000 } }, trip.limits).zone, 'reason');
});

test('selection respects destination, meeting windows and default hotel', () => {
  const windows = flightWindows(defaultForm, kazan);
  assert.equal(windows.latestArrival, Date.parse('2026-12-02T09:45:00+03:00'));
  assert.equal(windows.earliestReturn, Date.parse('2026-12-02T18:00:00+03:00'));
  assert.equal(createDemoTrip().trip.hotel.id, 'azimut');
  for (const [city, meetingAt, backAt] of [
    [tobolsk, '2026-12-02T13:00:00+05:00', '2026-12-04T20:00:00+05:00'],
    [novosibirsk, '2026-12-02T16:30:00+07:00', '2026-12-04T20:00:00+07:00'],
  ]) {
    const result = buildTrip({ ...defaultForm, cityId: city.id, meetingAt, backAt },
      { id: city.id, grade: 'specialist', at: demoNow, catalog: demoCatalog });
    assert.equal(result.ok, true);
    assert.equal(result.state.trip.flightOut.cityId, city.id);
    assert.equal(result.state.trip.flightBack.cityId, city.id);
    assert.equal(result.state.trip.hotel.cityId, city.id);
    assert.equal(submit(result.state).trip.status, 'pending_approval');
  }
});

test('both roles share booking, daily allowance, total and fixed booking price', () => {
  const state = submit();
  assert.deepEqual(state.trip.totals, {
    flights: 13500, hotel: 9600, booking: 23100, perDiem: 2100, total: 25200, overFlights: 0, overHotel: 0,
  });
  assert.equal(state.trip.fixedPrice, 23100);
  assert.equal(state.messages.at(-1).payload.trip.totals, state.trip.totals);
  assert.equal(pastTrips.reduce((sum, trip) => sum + trip.total, 0) + state.trip.totals.total, 123900);
});

test('no-hotel reason and Other length are checked before submit', () => {
  const draft = act(createDemoTrip(), { type: 'removeHotel' });
  assert.equal(applyAction(draft, { type: 'submit' }, context()).code, 'NO_HOTEL_REASON');
  assert.equal(applyAction(draft, { type: 'setNoHotelReason', reason: 'other', text: 'a ' }, context()).code, 'OTHER_REASON_EMPTY');
  assert.equal(applyAction(draft, { type: 'setNoHotelReason', reason: 'other', text: 'a'.repeat(301) }, context()).code, 'OTHER_REASON_TOO_LONG');
  const next = submit(act(draft, { type: 'setNoHotelReason', reason: 'other', text: 'Есть жильё' }));
  assert.equal(next.trip.totals.total, 15600);
});

test('return preserves selections and requires a changed hotel', () => {
  const sent = submit();
  const returned = act(sent, { type: 'return', text: 'Замените отель', requires: 'hotel' }, 'irina');
  assert.equal(returned.trip.hotel, sent.trip.hotel);
  assert.equal(canResubmit(returned.trip), false);
  assert.equal(applyAction(returned, { type: 'resubmit' }, context()).code, 'RETURN_NOT_FIXED');
  const revised = act(returned, { type: 'selectHotel', hotelId: 'tatarstan' });
  assert.equal(canResubmit(revised.trip), true);
  assert.ok(act(revised, { type: 'resubmit' }).messages.at(-1).payload.corrected);
});

test('purchase +9% proceeds and +12% waits for approval without reopening draft', () => {
  const buying = purchase();
  const withIncrease = (percent) => {
    const original = buying.trip.flightOut;
    return { type: 'completePurchase', quote: { flightOut: { ...original, price: original.price + 23100 * percent / 100 } } };
  };
  assert.equal(act(buying, withIncrease(9), 'bot').trip.status, 'tickets_ready');
  assert.equal(priceNeedsApproval(25410, 23100), false);
  const waiting = act(buying, withIncrease(12), 'bot');
  assert.equal(waiting.trip.status, 'purchasing');
  assert.equal(waiting.trip.totals.booking, 23100);
  assert.equal(waiting.trip.pending.kind, 'approve_price_diff');
  assert.equal(waiting.trip.pending.diff, 2772);
  assert.equal(act(waiting, { type: 'approvePriceDiff' }, 'irina').trip.status, 'tickets_ready');
});

test('availability checks and replacements are deterministic at submission and purchase', () => {
  const seed = scenarioSeeds['check-prices'];
  const draft = createDemoTrip();
  const sent = act(draft, { type: 'submit', quote: seed.quoteAtSubmit });
  assert.equal(sent.trip.previousBooking, 23100);
  assert.equal(sent.trip.fixedPrice, 23500);
  const blocked = applyAction(draft, { type: 'submit', alternatives: seed.alternatives }, context());
  assert.equal(blocked.code, 'OPTION_GONE');
  assert.equal(applyAction(blocked.state, { type: 'submit' }, context()).code, 'OPTION_GONE');
  const selected = act(blocked.state, { type: 'pickAlternative', index: 0 });
  assert.equal(selected.trip.flightOut.id, seed.alternatives[0].flightOut.id);
  const buying = purchase();
  const unavailable = act(buying, { type: 'completePurchase', alternatives: seed.alternatives }, 'bot');
  assert.equal(unavailable.trip.status, 'purchasing');
  assert.equal(act(unavailable, { type: 'pickAlternative', index: 0 }).trip.status, 'tickets_ready');
});

test('an approved trip stays as booked while a date change awaits a decision', () => {
  const booked = approve();
  const action = { type: 'requestChange', changeType: 'dates', after: scenarioSeeds['change-dates'].after };
  const waiting = act(booked, action);
  assert.equal(waiting.trip.form, booked.trip.form);
  assert.equal(waiting.trip.pending.change.diff, 1800);
  assert.equal(applyAction(waiting, { type: 'approveChange' }, context()).code, 'FORBIDDEN');
  const rejected = act(waiting, { type: 'declineChange', text: 'Оставим прежние даты' }, 'irina');
  assert.equal(rejected.trip.form, booked.trip.form);
  assert.equal(act(waiting, { type: 'approveChange' }, 'irina').trip.form, action.after.form);
});

test('Irina approves adding a hotel without touching flights', () => {
  let state = act(createDemoTrip(), { type: 'removeHotel' });
  state = act(state, { type: 'setNoHotelReason', reason: 'company_flat' });
  const booked = approve(submit(state));
  const waiting = act(booked, { type: 'addHotelAfterApproval', hotelId: 'azimut' });
  assert.equal(waiting.trip.hotel, null);
  const done = act(waiting, { type: 'approveAddHotel' }, 'irina');
  assert.equal(done.trip.hotel, azimut);
  assert.equal(done.trip.flightOut, booked.trip.flightOut);
});

test('messages share a thread and manager decisions cannot race', () => {
  const sent = submit();
  const message = act(sent, { type: 'sendMessage', text: 'Подскажите, когда будет решение?' });
  const read = act(message, { type: 'markRead' }, 'irina');
  assert.equal(read.messages.at(-1).threadId, sent.trip.threadId);
  assert.deepEqual(read.messages.at(-1).readBy, ['anton', 'irina']);
  const decided = approve(read);
  assert.equal(applyAction(decided, { type: 'return', text: 'Поменять отель', requires: 'hotel' }, context('irina')).code, 'FORBIDDEN');
});

test('unversioned, malformed and stale stores resolve to an empty demo', () => {
  const data = new Map([['demo', '{"saved":[]}']]);
  const storage = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) };
  const isState = (state) => Boolean(state && Array.isArray(state.saved));
  assert.equal(loadVersioned(storage, 'demo', 3, isState), undefined);
  storeVersioned(storage, 'demo', 3, { saved: [] });
  assert.deepEqual(loadVersioned(storage, 'demo', 3, isState), { saved: [] });
  assert.equal(loadVersioned(storage, 'demo', 4, isState), undefined);
  data.set('demo', '{');
  assert.equal(loadVersioned(storage, 'demo', 3, isState), undefined);
});

test('Monday search also offers a Sunday departure with an extra hotel night', () => {
  const form = {
    ...defaultForm, meetingAt: '2026-12-07T11:00:00+03:00', backAt: '2026-12-09T20:00:00+03:00',
  };
  const options = { id: 'monday', at: demoNow, grade: 'specialist', catalog: catalogForDates(form) };
  const monday = buildTrip(form, options);
  const sunday = buildTrip(form, { ...options, previousEvening: true });
  assert.equal(monday.ok, true);
  assert.equal(sunday.ok, true);
  assert.equal(sunday.state.trip.limits.nights, 3);
  assert.equal(sunday.state.trip.totals.booking - monday.state.trip.totals.booking, 4800);
});

test('flight selection checks route and refreshes the booking total', () => {
  const draft = createDemoTrip();
  assert.equal(applyAction(draft, { type: 'selectFlight', flightId: 'tobolsk-back-1' }, context()).code, 'INVALID_OPTION');
  const next = act(draft, { type: 'selectFlight', flightId: 'kazan-out-alternative' });
  assert.equal(next.trip.totals.booking, 23200);
  assert.equal(next.trip.totals.total, 25300);
});

test('a cheaper hotel that loses breakfast still requires a decision', () => {
  const booked = approve();
  const hotel = demoCatalog.hotels.find((entry) => entry.id === 'tatarstan');
  const waiting = act(booked, { type: 'requestChange', changeType: 'hotel_replace', after: { ...booked.trip, hotel } });
  assert.equal(waiting.trip.hotel.id, 'azimut');
  assert.equal(waiting.trip.pending.kind, 'approve_change');
  const decided = act(waiting, { type: 'approveChange' }, 'irina');
  assert.equal(decided.trip.hotel.id, 'tatarstan');
});

test('hotel replacement during a trip keeps the current booking until the manager approves', () => {
  const at = '2026-12-02T18:00:00+03:00';
  const booked = act(purchase(), { type: 'completePurchase', quote: {} }, 'bot');
  const travelling = act(booked, { type: 'startTrip' }, 'bot', at);
  const hotel = demoCatalog.hotels.find((entry) => entry.id === 'tatarstan');
  const replacement = { type: 'requestChange', changeType: 'hotel_replace', after: { ...travelling.trip, hotel } };
  const waiting = act(travelling, replacement, 'anton', at);

  assert.equal(waiting.trip.status, 'in_trip');
  assert.equal(waiting.trip.hotel.id, 'azimut');
  assert.equal(waiting.trip.pending.kind, 'approve_change');
  assert.equal(waiting.messages.at(-1).kind, 'change_card');
  assert.equal(applyAction(waiting, replacement, context('anton', at)).code, 'FORBIDDEN');
  assert.equal(applyAction(travelling, { ...replacement, changeType: 'dates' }, context('anton', at)).code, 'FORBIDDEN');

  const approved = act(waiting, { type: 'approveChange' }, 'irina', at).trip;
  assert.equal(approved.status, 'in_trip');
  assert.equal(approved.hotel.id, 'tatarstan');
  assert.equal(approved.pending, undefined);
  assert.equal(approved.flightOut, travelling.trip.flightOut);
  const declined = act(waiting, { type: 'declineChange', text: 'Оставим как было' }, 'irina', at).trip;
  assert.equal(declined.hotel.id, 'azimut');
  assert.equal(declined.pending, undefined);
});

test('approving a supplier quote changes only prices on the selected itinerary', () => {
  const form = { ...defaultForm, meetingAt: '2026-12-03T11:00:00+03:00', backAt: '2026-12-05T20:00:00+03:00' };
  const built = buildTrip(form, { id: 'later', grade: 'specialist', at: demoNow, catalog: catalogForDates(form) });
  assert.equal(built.ok, true);
  const selected = built.state.trip.flightOut;
  const purchase = act(approve(submit(built.state)), { type: 'beginPurchase' }, 'bot');
  const representativeFlight = demoCatalog.flights.find((flight) => flight.dir === 'out');
  const pending = act(purchase, { type: 'completePurchase', quote: { flightOut: { ...representativeFlight, price: 9999 } } }, 'bot');
  const final = act(pending, { type: 'approvePriceDiff' }, 'irina');
  assert.equal(final.trip.flightOut.id, selected.id);
  assert.equal(final.trip.flightOut.departAt, selected.departAt);
  assert.equal(final.trip.flightOut.price, 9999);
});
