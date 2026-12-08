import type { City, Flight, Grade, Hotel, Itinerary, Limits, TripForm, Zone } from './types.ts';

const gradeFactor: Record<Grade, number> = { specialist: 100, lead: 115, director: 130 };
const hotelRate = { capital: 7000, million: 5000, other: 4000 };
const dayMs = 86_400_000;
const minuteMs = 60_000;

export function localDateTime(value: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone, dateStyle: 'short', timeStyle: 'short',
  }).formatToParts(new Date(value));
  return parts.map((part) => part.value).join('').replace(/\s+/g, 'T');
}

export function nightsBetween(form: TripForm, city: City, arrivalAt = form.meetingAt) {
  const start = localDateTime(arrivalAt, city.timeZone).slice(0, 10);
  const end = localDateTime(form.backAt, city.timeZone).slice(0, 10);
  return Math.max(0, (Date.parse(end) - Date.parse(start)) / dayMs);
}

export function calculateLimits(city: City, nights: number, grade: Grade): Limits {
  const flightRate = city.flightTimeMin <= 120 ? 9000 : city.flightTimeMin <= 240 ? 14000 : 20000;
  const adjust = (rate: number) => Math.ceil(rate * gradeFactor[grade] / 10_000) * 100;
  const flightOneWay = adjust(flightRate);
  const hotelPerNight = adjust(hotelRate[city.hotelTier]);
  const flights = flightOneWay * 2;
  const hotel = hotelPerNight * nights;
  return { flightOneWay, hotelPerNight, flights, hotel, nights, total: flights + hotel, perDiem: 700 };
}

export function classify(amount: number, limit: number): Zone {
  if (amount <= limit) return 'in';
  if (amount * 100 <= limit * 110) return 'tolerance';
  if (amount * 100 <= limit * 130) return 'reason';
  return 'travel_manager';
}

export function calculateCosts(itinerary: Itinerary, limits: Limits) {
  const flights = (itinerary.flightOut?.price ?? 0) + (itinerary.flightBack?.price ?? 0);
  const hotel = (itinerary.hotel?.pricePerNight ?? 0) * limits.nights;
  const booking = flights + hotel;
  const perDiem = limits.perDiem * (limits.nights + 1);
  const zones: Zone[] = ['in', 'tolerance', 'reason', 'travel_manager'];
  const zone = zones[Math.max(zones.indexOf(classify(flights, limits.flights)), zones.indexOf(classify(hotel, limits.hotel)))];
  return { zone, totals: {
    flights, hotel, booking, perDiem, total: booking + perDiem,
    overFlights: Math.max(0, flights - limits.flights), overHotel: Math.max(0, hotel - limits.hotel),
  } };
}

export function flightWindows(form: TripForm, city: City) {
  const meeting = new Date(form.meetingAt);
  const localMeeting = localDateTime(form.meetingAt, city.timeZone);
  const [hours, minutes] = localMeeting.slice(11).split(':').map(Number);
  const startOfDay = meeting.getTime() - (hours * 60 + minutes) * minuteMs;
  const defaultEnd = startOfDay + 16 * 60 * minuteMs;
  const meetingEnd = form.meetingEndAt ? Date.parse(form.meetingEndAt) : Math.max(defaultEnd, meeting.getTime());
  return {
    latestArrival: meeting.getTime() - (city.airportToOfficeMin + 45) * minuteMs,
    earliestReturn: meetingEnd + 120 * minuteMs,
    day: localMeeting.slice(0, 10),
    returnDay: localDateTime(form.backAt, city.timeZone).slice(0, 10),
  };
}

export function pickFlights(flights: readonly Flight[], form: TripForm, city: City, allowNight = false, previousEvening = false) {
  const window = flightWindows(form, city);
  const previousDate = new Date(Date.parse(window.day) - dayMs);
  const allowPrevious = previousEvening && previousDate.getUTCDay() === 0;
  const departureDay = allowPrevious ? previousDate.toISOString().slice(0, 10) : window.day;
  const available = flights.filter((flight) => flight.cityId === city.id && flight.seatsLeft > 0).sort((a, b) => a.price - b.price);
  const outbound = (day: string, evening: boolean) => available.find((flight) => {
    if (flight.dir !== 'out' || Date.parse(flight.arriveAt) > window.latestArrival) return false;
    const departure = localDateTime(flight.departAt, 'Europe/Moscow');
    return departure.slice(0, 10) === day && (evening ? departure.slice(11) >= '17:00' : allowNight || departure.slice(11) >= '06:00');
  });
  // An early meeting falls back to an evening flight the day before instead of failing.
  return {
    flightOut: outbound(departureDay, allowPrevious) ?? (allowPrevious ? undefined : outbound(previousDate.toISOString().slice(0, 10), true)),
    flightBack: available.find((flight) => flight.dir === 'back'
      && Date.parse(flight.departAt) >= window.earliestReturn
      && localDateTime(flight.departAt, city.timeZone).slice(0, 10) === window.returnDay),
  };
}

export function pickHotel(hotels: readonly Hotel[], city: City, limits: Limits) {
  return hotels.filter((hotel) => hotel.cityId === city.id && hotel.available).sort((a, b) => {
    const aIn = a.pricePerNight <= limits.hotelPerNight;
    const bIn = b.pricePerNight <= limits.hotelPerNight;
    if (aIn !== bIn) return Number(bIn) - Number(aIn);
    if (!aIn) return a.pricePerNight - b.pricePerNight;
    return Number(b.breakfast) - Number(a.breakfast)
      || (a.minutesToOffice ?? Infinity) - (b.minutesToOffice ?? Infinity)
      || a.pricePerNight - b.pricePerNight;
  })[0];
}

export const priceNeedsApproval = (current: number, fixed: number) => current * 100 > fixed * 110;
