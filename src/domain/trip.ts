import { calculateCosts, calculateLimits, nightsBetween, pickFlights, pickHotel, priceNeedsApproval } from './policy.ts';
import type { Actor, City, Flight, Grade, Hotel, Itinerary, Message, NoHotelReason, Quote, Trip, TripForm, TripState } from './types.ts';

export type Catalog = { cities: readonly City[]; flights: readonly Flight[]; hotels: readonly Hotel[] };
type ChangeType = 'dates' | 'city' | 'hotel_replace' | 'hotel_remove';
type Availability = { quote?: Quote; alternatives?: readonly Itinerary[] };

export type Action =
  | { type: 'selectHotel'; hotelId: string }
  | { type: 'selectFlight'; flightId: string }
  | { type: 'removeHotel' }
  | { type: 'setNoHotelReason'; reason: NoHotelReason; text?: string }
  | { type: 'setOverLimitReason' | 'setComment' | 'sendMessage'; text: string }
  | ({ type: 'submit' | 'resubmit' | 'completePurchase' } & Availability)
  | { type: 'withdraw' | 'approve' | 'beginPurchase' | 'approvePriceDiff' | 'approveChange' | 'approveAddHotel' | 'cancel' | 'startTrip' | 'closeTrip' | 'markRead' | 'remind' }
  | { type: 'return'; text: string; requires: 'hotel' | 'any' }
  | { type: 'declinePriceDiff'; text?: string; alternatives: readonly Itinerary[] }
  | { type: 'declineChange'; text: string }
  | { type: 'pickAlternative'; index: number }
  | { type: 'flightCancelled'; alternatives: readonly Itinerary[] }
  | { type: 'updateBookingPrice' | 'recheckQuote'; quote: Quote }
  | { type: 'requestChange'; changeType: ChangeType; after: Itinerary; reason?: string }
  | { type: 'addHotelAfterApproval'; hotelId: string; reason?: string };

type ErrorCode = 'FORBIDDEN' | 'INVALID_ACTION' | 'INVALID_FORM' | 'NO_FLIGHTS' | 'INVALID_OPTION'
  | 'NO_HOTEL_REASON' | 'HOTEL_NOT_SELECTED' | 'OTHER_REASON_EMPTY' | 'OTHER_REASON_TOO_LONG'
  | 'OVER_LIMIT_REASON' | 'NEEDS_TRAVEL_MANAGER' | 'PRICE_CHANGED' | 'OPTION_GONE'
  | 'RETURN_NOT_FIXED' | 'TEXT_REQUIRED' | 'TEXT_TOO_LONG';
export type Result = { ok: true; state: TripState } | { ok: false; code: ErrorCode; state: TripState };
type Context = { actor: Actor; at: string; catalog: Catalog };

const preDeparture = ['draft', 'pending_approval', 'returned', 'approved', 'purchasing', 'tickets_ready', 'travel_manager'];
const changeable = ['approved', 'purchasing', 'tickets_ready'];

const itineraryOf = ({ form, flightOut, flightBack, hotel }: Itinerary): Itinerary => ({ form, flightOut, flightBack, hotel });
const editable = (trip: Trip) => trip.status === 'draft' || trip.status === 'returned';
const activeChange = (trip: Trip) => changeable.includes(trip.status) && !trip.pending && !trip.alternatives?.length;
const hasFlights = (itinerary: Pick<Itinerary, 'flightOut' | 'flightBack'>) => Boolean(itinerary.flightOut && itinerary.flightBack);
const failed = (state: TripState, code: ErrorCode): Result => ({ ok: false, code, state });

function equivalentHotel(current: Hotel, replacement: Hotel) {
  return replacement.pricePerNight <= current.pricePerNight
    && (replacement.stars ?? 0) >= (current.stars ?? 0)
    && (!current.breakfast || replacement.breakfast)
    && (replacement.minutesToOffice ?? Infinity) <= (current.minutesToOffice ?? Infinity);
}

function sameFlightTimes(a?: Flight, b?: Flight) {
  return Boolean(a && b && Date.parse(a.departAt) === Date.parse(b.departAt) && Date.parse(a.arriveAt) === Date.parse(b.arriveAt));
}

function withQuote(trip: Trip, quote?: Quote): Itinerary {
  return {
    form: trip.form,
    flightOut: quote?.flightOut && trip.flightOut ? { ...trip.flightOut, price: quote.flightOut.price } : trip.flightOut,
    flightBack: quote?.flightBack && trip.flightBack ? { ...trip.flightBack, price: quote.flightBack.price } : trip.flightBack,
    hotel: quote?.hotel && trip.hotel ? { ...trip.hotel, pricePerNight: quote.hotel.pricePerNight } : trip.hotel,
  };
}

function priceTrip(trip: Trip, options: Itinerary, catalog: Catalog): Trip {
  const city = catalog.cities.find((entry) => entry.id === options.form.cityId);
  if (!city) return trip;
  const limits = calculateLimits(city, nightsBetween(options.form, city, options.flightOut?.arriveAt), trip.grade);
  return { ...trip, ...itineraryOf(options), limits, ...calculateCosts(options, limits) };
}

function event(
  state: TripState, trip: Trip, context: Context, type: string, message?: Pick<Message, 'kind' | 'text' | 'payload' | 'from'>,
) {
  const history = [...state.history, { at: context.at, actor: context.actor, type, before: state.trip, after: trip, note: message?.text }];
  const messages = message ? [...state.messages, {
    ...message, id: `${trip.id}-${history.length}`, event: type, threadId: trip.threadId,
    at: context.at, readBy: [message.from],
  }] : state.messages;
  return { trip, history, messages };
}

export function buildTrip(
  form: TripForm, { id, grade, at, catalog, allowNight = false, previousEvening = false }: {
    id: string; grade: Grade; at: string; catalog: Catalog; allowNight?: boolean; previousEvening?: boolean;
  },
): { ok: true; state: TripState } | { ok: false; code: ErrorCode } {
  const city = catalog.cities.find((entry) => entry.id === form.cityId);
  const meeting = Date.parse(form.meetingAt);
  const back = Date.parse(form.backAt);
  const end = form.meetingEndAt ? Date.parse(form.meetingEndAt) : meeting;
  if (!city || !Number.isFinite(meeting) || !Number.isFinite(back) || !Number.isFinite(end)
    || end < meeting || back < end || meeting < Date.parse(at)) return { ok: false, code: 'INVALID_FORM' };
  const flights = pickFlights(catalog.flights, form, city, allowNight, previousEvening);
  if (!flights.flightOut || !flights.flightBack || Date.parse(flights.flightOut.departAt) < Date.parse(at)) {
    return { ok: false, code: 'NO_FLIGHTS' };
  }
  const limits = calculateLimits(city, nightsBetween(form, city, flights.flightOut.arriveAt), grade);
  const itinerary = { form, ...flights, hotel: limits.nights ? pickHotel(catalog.hotels, city, limits) : undefined };
  const trip: Trip = {
    ...itinerary, id, threadId: tripThreadId('anton', 'irina'), employeeId: 'anton', approverId: 'irina',
    grade, limits, ...calculateCosts(itinerary, limits), status: 'draft',
  };
  return { ok: true, state: { trip, history: [{ at, actor: 'anton', type: 'buildTrip', after: trip }], messages: [] } };
}

export function canResubmit(trip: Trip) {
  const returned = trip.returned;
  if (trip.status !== 'returned' || !returned) return false;
  const hotelChanged = trip.hotel?.id !== returned.initial.hotel?.id || trip.hotel === null && returned.initial.hotel !== null;
  if (returned.requires === 'hotel') return hotelChanged;
  return hotelChanged || trip.comment !== returned.comment || trip.form !== returned.initial.form
    && JSON.stringify(trip.form) !== JSON.stringify(returned.initial.form)
    || trip.flightOut?.id !== returned.initial.flightOut?.id || trip.flightBack?.id !== returned.initial.flightBack?.id;
}

export function submissionError(trip: Trip): ErrorCode | undefined {
  if (trip.alternatives) return 'OPTION_GONE';
  if (!hasFlights(trip)) return 'NO_FLIGHTS';
  if (trip.hotel === undefined && trip.limits.nights) return 'HOTEL_NOT_SELECTED';
  if (trip.hotel === null && !trip.noHotelReason) return 'NO_HOTEL_REASON';
  if (trip.zone === 'travel_manager') return 'NEEDS_TRAVEL_MANAGER';
  if (trip.zone === 'reason' && !trip.overLimitReason) return 'OVER_LIMIT_REASON';
}

export function applyAction(state: TripState, action: Action, context: Context): Result {
  const { trip } = state;
  const { actor, at, catalog } = context;
  const ok = (next: Trip, message?: Parameters<typeof event>[4]): Result =>
    ({ ok: true, state: event(state, next, context, action.type, message) });
  const fail = (code: ErrorCode) => failed(state, code);
  const manager = actor === 'irina';
  const owner = actor === 'anton';
  const service = actor === 'bot';
  const update = (itinerary: Itinerary) => priceTrip(trip, itinerary, catalog);
  const notice = (kind: 'system_success' | 'system_warning' | 'system_info' = 'system_info') => ({ from: 'bot' as const, kind });
  const clearReason = { noHotelReason: undefined, noHotelOther: undefined, overLimitReason: undefined };
  const selectHotel = (id: string) => catalog.hotels.find((hotel) => hotel.id === id && hotel.available && hotel.cityId === trip.form.cityId);
  const availableAlternatives = (choices?: readonly Itinerary[]) => (choices ?? []).filter((entry) => {
    const option = update(entry);
    return entry.flightOut?.seatsLeft && entry.flightBack?.seatsLeft && entry.hotel?.available !== false
      && entry.form.cityId === trip.form.cityId && entry.form.meetingAt === trip.form.meetingAt
      && entry.form.backAt === trip.form.backAt && hasFlights(entry) && option.zone === 'in';
  });

  switch (action.type) {
    case 'selectFlight': {
      if (!owner || !editable(trip)) return fail('FORBIDDEN');
      const flight = catalog.flights.find((option) => option.id === action.flightId && option.cityId === trip.form.cityId);
      if (!flight || !flight.seatsLeft) return fail('INVALID_OPTION');
      const city = catalog.cities.find((entry) => entry.id === trip.form.cityId);
      if (!city) return fail('INVALID_OPTION');
      const key = flight.dir === 'out' ? 'flightOut' : 'flightBack';
      if (pickFlights([flight], trip.form, city, true)[key] !== flight) return fail('INVALID_OPTION');
      return ok({ ...update({ ...trip, [key]: flight }), overLimitReason: undefined, alternatives: undefined });
    }
    case 'selectHotel':
    case 'removeHotel': {
      if (!owner || !editable(trip)) return fail('FORBIDDEN');
      const hotel = action.type === 'removeHotel' ? null : selectHotel(action.hotelId);
      if (hotel === undefined || hotel && !trip.limits.nights) return fail('INVALID_OPTION');
      return ok({ ...update({ ...trip, hotel }), ...clearReason, alternatives: undefined });
    }
    case 'setNoHotelReason': {
      if (!owner || !editable(trip) || trip.hotel !== null) return fail('FORBIDDEN');
      const text = action.text?.trim() ?? '';
      if (action.reason === 'other' && text.length < 3) return fail('OTHER_REASON_EMPTY');
      if (action.reason === 'other' && text.length > 300) return fail('OTHER_REASON_TOO_LONG');
      return ok({ ...trip, noHotelReason: action.reason, noHotelOther: action.reason === 'other' ? text : undefined });
    }
    case 'setOverLimitReason':
    case 'setComment': {
      if (!owner || !editable(trip)) return fail('FORBIDDEN');
      const text = action.text.trim();
      if (text.length > 500) return fail('TEXT_TOO_LONG');
      return action.type === 'setComment' ? ok({ ...trip, comment: text }) : ok({ ...trip, overLimitReason: text });
    }
    case 'recheckQuote': {
      if (!owner || !editable(trip)) return fail('FORBIDDEN');
      const updated = update(withQuote(trip, action.quote));
      return ok({ ...updated, previousBooking: trip.totals.booking });
    }
    case 'submit':
    case 'resubmit': {
      if (!owner || !editable(trip)) return fail('FORBIDDEN');
      if (trip.status === 'returned' && (action.type !== 'resubmit' || !canResubmit(trip))) return fail('RETURN_NOT_FIXED');
      if (trip.status !== 'returned' && action.type === 'resubmit') return fail('INVALID_ACTION');
      const error = submissionError(trip);
      if (error) return fail(error);
      if (action.alternatives) {
        const next = ok({ ...trip, alternatives: availableAlternatives(action.alternatives) }, notice('system_warning'));
        return { ok: false, state: next.state, code: 'OPTION_GONE' };
      }
      const updated = update(withQuote(trip, action.quote));
      const newError = submissionError(updated);
      const changed = updated.totals.booking !== trip.totals.booking;
      const priced = changed ? { ...updated, previousBooking: trip.totals.booking } : updated;
      if (newError || priceNeedsApproval(priced.totals.booking, trip.totals.booking)) {
        const next = ok(priced);
        return { ok: false, state: next.state, code: newError ?? 'PRICE_CHANGED' };
      }
      const next: Trip = {
        ...priced, fixedPrice: priced.totals.booking, status: 'pending_approval', pending: { kind: 'approve_trip' },
        returned: undefined, sentAt: at, reminders: undefined, alternatives: undefined,
      };
      return ok(next, { from: actor, kind: 'trip_card', payload: { trip: next, corrected: trip.status === 'returned' } });
    }
    case 'withdraw':
      if (!owner || trip.status !== 'pending_approval') return fail('FORBIDDEN');
      return ok({ ...trip, status: 'draft', pending: undefined, fixedPrice: undefined }, notice());
    case 'approve':
      if (!manager || trip.pending?.kind !== 'approve_trip') return fail('FORBIDDEN');
      return ok({ ...trip, status: 'approved', pending: undefined }, notice('system_success'));
    case 'return':
      if (!manager || trip.pending?.kind !== 'approve_trip') return fail('FORBIDDEN');
      if (!action.text.trim()) return fail('TEXT_REQUIRED');
      return ok({
        ...trip, status: 'returned', pending: undefined,
        returned: { requires: action.requires, initial: itineraryOf(trip), text: action.text.trim(), comment: trip.comment },
      }, { from: actor, kind: 'return', text: action.text.trim() });
    case 'beginPurchase':
      if (!service || trip.status !== 'approved' || trip.pending) return fail('FORBIDDEN');
      return ok({ ...trip, status: 'purchasing' });
    case 'completePurchase': {
      if (!service || trip.status !== 'purchasing' || trip.pending || trip.alternatives || trip.fixedPrice === undefined) return fail('FORBIDDEN');
      if (action.alternatives) {
        const options = availableAlternatives(action.alternatives);
        const equivalent = options.find((option) => update(option).totals.booking <= trip.totals.booking
          && sameFlightTimes(option.flightOut, trip.flightOut) && sameFlightTimes(option.flightBack, trip.flightBack)
          && (trip.hotel && option.hotel ? equivalentHotel(trip.hotel, option.hotel) : trip.hotel === option.hotel));
        if (!equivalent) return ok({ ...trip, alternatives: options }, notice('system_warning'));
        return ok({ ...update(equivalent), status: 'tickets_ready', alternatives: undefined }, notice());
      }
      const updated = update(withQuote(trip, action.quote));
      const total = updated.totals.booking;
      if (priceNeedsApproval(total, trip.fixedPrice) && action.quote) {
        const pending = { kind: 'approve_price_diff' as const, diff: total - trip.fixedPrice, newTotal: total, quote: action.quote };
        return ok({ ...trip, pending }, { from: 'bot', kind: 'price_diff_card', payload: pending });
      }
      return ok({
        ...updated, status: 'tickets_ready', alternatives: undefined,
        previousBooking: total === trip.totals.booking ? trip.previousBooking : trip.totals.booking,
      }, notice());
    }
    case 'approvePriceDiff':
    case 'declinePriceDiff':
      if (!manager || trip.pending?.kind !== 'approve_price_diff') return fail('FORBIDDEN');
      if (action.type === 'declinePriceDiff') {
        return ok({ ...trip, pending: undefined, alternatives: availableAlternatives(action.alternatives) },
          { from: actor, kind: 'system_warning', text: action.text?.trim() });
      }
      return ok({
        ...update(withQuote(trip, trip.pending.quote)), pending: undefined, fixedPrice: trip.pending.newTotal,
        previousBooking: trip.totals.booking, status: trip.status === 'purchasing' ? 'tickets_ready' : trip.status,
      }, notice('system_success'));
    case 'flightCancelled':
      if (!service || !activeChange(trip)) return fail('FORBIDDEN');
      return ok({ ...trip, alternatives: availableAlternatives(action.alternatives) }, notice('system_warning'));
    case 'updateBookingPrice': {
      if (!service || !activeChange(trip) || trip.fixedPrice === undefined) return fail('FORBIDDEN');
      const updated = update(withQuote(trip, action.quote));
      const total = updated.totals.booking;
      if (priceNeedsApproval(total, trip.fixedPrice)) {
        const pending = { kind: 'approve_price_diff' as const, diff: total - trip.fixedPrice, newTotal: total, quote: action.quote };
        return ok({ ...trip, pending }, { from: 'bot', kind: 'price_diff_card', payload: pending });
      }
      return ok({ ...updated, previousBooking: trip.totals.booking }, notice());
    }
    case 'pickAlternative': {
      if (!owner || !trip.alternatives || trip.pending) return fail('FORBIDDEN');
      const option = trip.alternatives[action.index];
      if (!option) return fail('INVALID_OPTION');
      return ok({
        ...update(option), status: trip.status === 'purchasing' ? 'tickets_ready' : trip.status,
        alternatives: undefined, previousBooking: trip.totals.booking,
      }, notice());
    }
    case 'requestChange': {
      const changingHotelDuringTrip = trip.status === 'in_trip' && action.changeType === 'hotel_replace';
      const beforeDeparture = activeChange(trip) && Date.parse(at) < Date.parse(trip.flightOut?.departAt ?? trip.form.meetingAt);
      if (!owner || trip.pending || trip.alternatives?.length || (!beforeDeparture && !changingHotelDuringTrip)) return fail('FORBIDDEN');
      let after = action.after;
      if (changingHotelDuringTrip) {
        const hotel = after.hotel && selectHotel(after.hotel.id);
        if (!trip.hotel || !hotel || hotel.id === trip.hotel.id) return fail('INVALID_OPTION');
        after = { ...itineraryOf(trip), hotel };
      }
      if (!catalog.cities.some((city) => city.id === after.form.cityId) || !hasFlights(after)
        || ![after.form.meetingAt, after.form.backAt].every((date) => Number.isFinite(Date.parse(date)))
        || Date.parse(after.form.backAt) < Date.parse(after.form.meetingAt)) return fail('INVALID_OPTION');
      const next = update(after);
      if (next.zone === 'travel_manager') return fail('NEEDS_TRAVEL_MANAGER');
      if (!changingHotelDuringTrip && action.changeType === 'hotel_replace' && trip.hotel && next.hotel
        && equivalentHotel(trip.hotel, next.hotel) && next.zone === 'in') return ok(next, notice());
      const change = {
        type: action.changeType, before: itineraryOf(trip), after: itineraryOf(next),
        reason: action.reason?.trim(), diff: next.totals.booking - trip.totals.booking,
      };
      return ok({ ...trip, pending: { kind: 'approve_change', change } }, { from: actor, kind: 'change_card', payload: change });
    }
    case 'addHotelAfterApproval': {
      if (!owner || !activeChange(trip) || trip.hotel !== null
        || Date.parse(at) >= Date.parse(trip.flightOut?.departAt ?? trip.form.meetingAt)) return fail('FORBIDDEN');
      const hotel = selectHotel(action.hotelId);
      if (!hotel || !trip.limits.nights || hotel.pricePerNight > trip.limits.hotelPerNight) return fail('INVALID_OPTION');
      return ok({ ...trip, pending: { kind: 'approve_add_hotel', hotel } },
        { from: actor, kind: 'change_card', text: action.reason?.trim(), payload: hotel });
    }
    case 'approveChange':
    case 'declineChange': {
      if (!manager || trip.pending?.kind !== 'approve_change') return fail('FORBIDDEN');
      if (action.type === 'declineChange') {
        if (!action.text.trim()) return fail('TEXT_REQUIRED');
        return ok({ ...trip, pending: undefined }, { from: actor, kind: 'system_info', text: action.text.trim() });
      }
      const updated = update(trip.pending.change.after);
      return ok({ ...updated, pending: undefined, fixedPrice: updated.totals.booking }, notice('system_success'));
    }
    case 'approveAddHotel': {
      if (!manager || trip.pending?.kind !== 'approve_add_hotel') return fail('FORBIDDEN');
      const updated = update({ ...trip, hotel: trip.pending.hotel });
      return ok({ ...updated, ...clearReason, pending: undefined, fixedPrice: updated.totals.booking }, notice('system_success'));
    }
    case 'cancel':
      if (!owner || !preDeparture.includes(trip.status)
        || Date.parse(at) >= Date.parse(trip.flightOut?.departAt ?? trip.form.meetingAt)) return fail('FORBIDDEN');
      return ok({ ...trip, status: 'cancelled', pending: undefined, alternatives: undefined }, notice());
    case 'startTrip':
      if (!service || trip.status !== 'tickets_ready' || trip.pending) return fail('FORBIDDEN');
      return ok({ ...trip, status: 'in_trip' }, notice());
    case 'closeTrip':
      if (!service || trip.status !== 'in_trip') return fail('FORBIDDEN');
      return ok({ ...trip, status: 'closed' });
    case 'sendMessage':
      if (!action.text.trim()) return fail('TEXT_REQUIRED');
      return ok(trip, { from: actor, kind: 'text', text: action.text.trim() });
    case 'markRead': {
      const messages = state.messages.map((message) => message.readBy.includes(actor)
        ? message : { ...message, readBy: [...message.readBy, actor] });
      const next = event(state, trip, context, action.type);
      return { ok: true, state: { ...next, messages } };
    }
    case 'remind': {
      if (!service || !trip.sentAt || trip.status !== 'pending_approval') return fail('FORBIDDEN');
      const hours = (Date.parse(at) - Date.parse(trip.sentAt)) / 3_600_000;
      if (hours >= 24 && !trip.reminders?.deputy) {
        return ok({ ...trip, reminders: { manager: true, deputy: true } },
          { ...notice(), payload: { to: ['irina', 'sergey'] } });
      }
      if (hours >= 3 && !trip.reminders?.manager) {
        return ok({ ...trip, reminders: { manager: true } }, { ...notice(), payload: { to: ['irina'] } });
      }
      return fail('INVALID_ACTION');
    }
  }
}

export function tripThreadId(employeeId: string, approverId: string) {
  return `${employeeId}-${approverId}`;
}
