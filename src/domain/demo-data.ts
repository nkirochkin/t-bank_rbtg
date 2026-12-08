import { flightWindows, localDateTime } from './policy.ts';
import { buildTrip, type Catalog } from './trip.ts';
import type { Flight, Grade, Hotel, Itinerary, NoHotelReason, TripForm } from './types.ts';

export const autoApprovalDelayMs = 12_000;
export const airline = 'Аэрофлот';
export const dateChangeFee = 900;
// The demo quote includes both the fare difference and the exchange fee.
export const dateChangeSurcharge = 900 + dateChangeFee;
export const demoNow = '2026-11-28T10:00:00+03:00';
export const users = {
  anton: { role: 'employee', name: 'Антон Мекрюгоров', grade: 'specialist' as Grade, homeCity: 'Москва', managerId: 'irina' },
  irina: { role: 'manager', name: 'Ирина Соколова', deputyId: 'sergey' },
  sergey: { role: 'manager', name: 'Сергей Чернюков' },
} as const;

export const noHotelLabels: Partial<Record<NoHotelReason, string>> = {
  stay_with_friends: 'Живу у знакомых или родных',
  company_flat: 'Жильё даёт принимающая сторона',
  other: 'Другое',
};

export const defaultForm: TripForm = {
  cityId: 'kazan', meetingAt: '2026-12-02T11:00:00+03:00', backAt: '2026-12-04T20:00:00+03:00',
  budget: '', purpose: 'Встреча с командой',
};

const moscow = 'Шереметьево';
const kazan = 'Казань им. Тукая';
function flight(id: string, flightNumber: number, dir: Flight['dir'], airport: string, departAt: string, arriveAt: string, price: number): Flight {
  const [from, to] = dir === 'out' ? [moscow, airport] : [airport, moscow];
  const cityId = airport === kazan ? 'kazan' : id.split('-')[0];
  return { id, cityId, dir, from, to, departAt, arriveAt, price, seatsLeft: 4, carrier: airline, number: 'SU ' + flightNumber };
}

const kazanFlights = [
  flight('SU1190', 1190, 'out', kazan, '2026-12-02T07:40:00+03:00', '2026-12-02T09:15:00+03:00', 6400),
  flight('kazan-out-alternative', 1194, 'out', kazan, '2026-12-02T08:05:00+03:00', '2026-12-02T09:40:00+03:00', 6500),
  flight('kazan-back', 1191, 'back', kazan, '2026-12-04T19:20:00+03:00', '2026-12-04T20:55:00+03:00', 7100),
  flight('kazan-back-alternative', 1193, 'back', kazan, '2026-12-04T19:40:00+03:00', '2026-12-04T21:15:00+03:00', 7300),
];

function hotel(cityId: string, id: string, name: string, pricePerNight: number, details: Partial<Hotel> = {}): Hotel {
  return { cityId, id, name, pricePerNight, breakfast: false, available: true, photos: [], ...details };
}

export const azimut = hotel('kazan', 'azimut', 'Azimut Бауман', 4800, {
  stars: 4, rating: 4.7, breakfast: true, address: 'Казань, ул. Право-Булачная, 43/1',
  minutesToOffice: 16, photos: ['/art/azimut.jpg'],
  supplierUrl: 'https://travel.yandex.ru/hotels/kazan/gostinitsa-ibis-kazan-hotel-ibis-kazan/',
  supplierReviewsUrl: 'https://travel.yandex.ru/hotels/~permalink/34617159860/reviews/',
});

export const demoCatalog: Catalog = {
  cities: [
    { id: 'kazan', name: 'Казань', region: 'Татарстан', hotelTier: 'million', flightTimeMin: 95, airportToOfficeMin: 30, timeZone: 'Europe/Moscow' },
    { id: 'tobolsk', name: 'Тобольск', region: 'Тюменская область', hotelTier: 'other', flightTimeMin: 165, airportToOfficeMin: 30, timeZone: 'Asia/Yekaterinburg' },
    { id: 'novosibirsk', name: 'Новосибирск', region: 'Новосибирская область', hotelTier: 'million', flightTimeMin: 250, airportToOfficeMin: 30, timeZone: 'Asia/Novosibirsk' },
  ],
  flights: [
    ...kazanFlights,
    flight('tobolsk-out-1', 1500, 'out', 'Рощино', '2026-12-02T06:00:00+03:00', '2026-12-02T10:45:00+05:00', 11600),
    flight('tobolsk-out-2', 1502, 'out', 'Рощино', '2026-12-02T07:00:00+03:00', '2026-12-02T11:45:00+05:00', 12600),
    flight('tobolsk-back-1', 1501, 'back', 'Рощино', '2026-12-04T18:20:00+05:00', '2026-12-04T19:05:00+03:00', 12200),
    flight('tobolsk-back-2', 1503, 'back', 'Рощино', '2026-12-04T20:20:00+05:00', '2026-12-04T21:05:00+03:00', 13000),
    flight('novosibirsk-out-1', 1540, 'out', 'Толмачёво', '2026-12-02T06:00:00+03:00', '2026-12-02T14:10:00+07:00', 16200),
    flight('novosibirsk-out-2', 1542, 'out', 'Толмачёво', '2026-12-02T07:10:00+03:00', '2026-12-02T15:20:00+07:00', 17200),
    flight('novosibirsk-back-1', 1541, 'back', 'Толмачёво', '2026-12-04T18:20:00+07:00', '2026-12-04T18:30:00+03:00', 16900),
    flight('novosibirsk-back-2', 1543, 'back', 'Толмачёво', '2026-12-04T20:20:00+07:00', '2026-12-04T20:30:00+03:00', 17900),
  ],
  hotels: [
    azimut,
    hotel('kazan', 'suvar', 'Suvar Studio', 4900, { rating: 4.6, address: 'Салимжанова, 12', minutesToOffice: 11, photos: ['/art/suvar.jpg'],
      supplierUrl: 'https://ostrovok.ru/hotel/russia/kazan/mid9994980/suvar_kazan_studio_center/',
      supplierReviewsUrl: 'https://ostrovok.ru/hotel/russia/kazan/mid9994980/suvar_kazan_studio_center/#hotel-reviews-select' }),
    hotel('kazan', 'tatarstan', 'Татарстан', 3900, { stars: 3, rating: 4.2, address: 'Пушкина, 4', minutesToOffice: 18, photos: ['/art/tatarstan.jpg'],
      supplierUrl: 'https://travel.yandex.ru/hotels/kazan/gostinitsa-tatarstan/',
      supplierReviewsUrl: 'https://travel.yandex.ru/hotels/~permalink/1348187339/reviews/' }),
    hotel('kazan', 'suleiman', 'Сулейман Палас', 6000, { stars: 4, rating: 4.8, breakfast: true, address: 'Казань, ул. Петербургская, 55', minutesToOffice: 5, photos: ['/art/suleiman.jpg'],
      supplierUrl: 'https://ostrovok.ru/hotel/russia/kazan/mid7467363/suleiman_palace_hotel/',
      supplierReviewsUrl: 'https://ostrovok.ru/hotel/russia/kazan/mid7467363/suleiman_palace_hotel/#hotel-reviews-select' }),
    hotel('tobolsk', 'tobolsk-1', 'Отель в Тобольске', 3700, { breakfast: true }),
    hotel('tobolsk', 'tobolsk-2', 'Гостиница в Тобольске', 3200),
    hotel('novosibirsk', 'novosibirsk-1', 'Отель в Новосибирске', 4800, { breakfast: true }),
    hotel('novosibirsk', 'novosibirsk-2', 'Гостиница в Новосибирске', 4300),
  ],
};

// The demo repeats the seed timetable on the chosen dates. Prices remain deterministic.
export function catalogForDates(form: TripForm): Catalog {
  const city = demoCatalog.cities.find((entry) => entry.id === form.cityId);
  if (!city || ![form.meetingAt, form.backAt].every((date) => Number.isFinite(Date.parse(date)))) return demoCatalog;
  const meetingDay = localDateTime(form.meetingAt, city.timeZone).slice(0, 10);
  const returnDay = localDateTime(form.backAt, city.timeZone).slice(0, 10);
  const flights = demoCatalog.flights.filter((entry) => entry.cityId === city.id).flatMap((entry) => {
    const outbound = entry.dir === 'out';
    const day = outbound ? meetingDay : returnDay;
    const timeZone = outbound ? 'Europe/Moscow' : city.timeZone;
    const original = localDateTime(entry.departAt, timeZone).slice(0, 10);
    const offset = Date.parse(day) - Date.parse(original);
    const shift = (date: string, delta: number) => new Date(Date.parse(date) + delta).toISOString();
    const sameDay = { ...entry, id: entry.id + '-' + day, departAt: shift(entry.departAt, offset), arriveAt: shift(entry.arriveAt, offset) };
    // Every outbound flight also has an evening-before copy, used when nothing on the day arrives in time.
    if (!outbound) return [sameDay];
    const previousEvening = offset - 12 * 3_600_000;
    return [sameDay, { ...entry, id: sameDay.id + '-eve', departAt: shift(entry.departAt, previousEvening), arriveAt: shift(entry.arriveAt, previousEvening) }];
  });
  return { ...demoCatalog, flights };
}

export const pastTrips = [
  { id: 'minsk', city: 'Минск', details: '12–14 ноября, встреча с командой', total: 21900, report: 'pending' },
  { id: 'novosibirsk', city: 'Новосибирск', details: '20–22 октября, конференция', total: 31200, report: 'accepted' },
  { id: 'yekaterinburg', city: 'Екатеринбург', details: '8–9 сентября, конференция', total: 22400, report: 'accepted' },
  { id: 'nizhny-novgorod', city: 'Нижний Новгород', details: '14–15 августа, встреча с партнёрами', total: 23200, report: 'accepted' },
] as const;

const quoteAtSubmit = { hotel: { ...azimut, pricePerNight: 5000 } };
const quoteUnderTenPercent = { flightOut: { ...kazanFlights[0], price: 7000 } };
const quoteAboveTenPercent = { hotel: { ...azimut, pricePerNight: 6300 } };
const [out, alternativeOut, back] = kazanFlights;
const replacementHotel = demoCatalog.hotels[2];
const suvar = demoCatalog.hotels[1];
const original = { form: defaultForm, flightOut: out, flightBack: back, hotel: azimut };

const nextDay = (value: string) => new Date(Date.parse(value) + 86_400_000).toISOString();
const shiftFlight = (entry: Flight, surcharge = 0): Flight => ({
  ...entry, id: entry.id + '-shifted', departAt: nextDay(entry.departAt), arriveAt: nextDay(entry.arriveAt),
  price: entry.price + surcharge,
});
const movedTrip = {
  ...original, form: { ...defaultForm, meetingAt: nextDay(defaultForm.meetingAt), backAt: nextDay(defaultForm.backAt) },
  flightOut: shiftFlight(out), flightBack: shiftFlight(back, dateChangeSurcharge),
};

const morningReplacements = [
  flight('kazan-out-0755', 1192, 'out', kazan, '2026-12-02T07:55:00+03:00', '2026-12-02T09:30:00+03:00', 6500),
  alternativeOut,
  flight('kazan-out-0810', 1196, 'out', kazan, '2026-12-02T08:10:00+03:00', '2026-12-02T09:45:00+03:00', 6700),
];

const flightNumbers = new Map([...demoCatalog.flights, ...morningReplacements].map(({ id, number }) => [id, number]));

export function displayFlightNumber(flight: Flight) {
  // Existing sessions may contain flights saved before numbers were stored separately.
  const scheduleId = flight.id.replace(/(?:-\d{4}-\d{2}-\d{2})?(?:-eve|-shifted)?$/, '');
  return flight.number ?? flightNumbers.get(scheduleId) ?? 'SU 1190';
}

export function morningFlightAlternatives({ form, flightOut, flightBack, hotel }: Itinerary): Itinerary[] {
  const city = demoCatalog.cities.find(({ id }) => id === form.cityId);
  if (!city || city.id !== 'kazan' || !flightOut || !flightBack) return [];
  const departure = localDateTime(flightOut.departAt, 'Europe/Moscow');
  const { day, latestArrival } = flightWindows(form, city);
  if (departure.slice(0, 10) !== day || departure.slice(11) >= '12:00') return [];
  const offset = Date.parse(day) - Date.parse(defaultForm.meetingAt.slice(0, 10));
  const shift = (date: string) => new Date(Date.parse(date) + offset).toISOString();
  return morningReplacements
    .map((option) => ({ ...option, id: option.id + '-' + day, departAt: shift(option.departAt), arriveAt: shift(option.arriveAt) }))
    .filter((option) => Date.parse(option.departAt) !== Date.parse(flightOut.departAt) && Date.parse(option.arriveAt) <= latestArrival)
    .map((option) => ({
      form, flightBack, hotel,
      flightOut: option.number === alternativeOut.number ? { ...option, price: flightOut.price } : option,
    }));
}

export const scenarioSeeds = {
  'in-limit': {},
  'over-limit': { hotelId: 'suleiman' },
  returned: { requires: 'hotel' },
  'change-dates': { after: movedTrip },
  'replace-hotel': { hotelId: 'tatarstan' },
  'flight-cancelled': { alternatives: [{ ...original, flightOut: { ...alternativeOut, price: out.price } }] },
  'price-increased': { quoteAtPurchase: quoteUnderTenPercent },
  'no-hotel': { removeHotel: true },
  'add-hotel': { removeHotel: true, hotelId: 'azimut' },
  'check-prices': { quoteAtSubmit, alternatives: morningFlightAlternatives(original) },
  'approve-price-diff': { quoteAtPurchase: quoteAboveTenPercent, alternatives: [{ ...original, hotel: replacementHotel }] },
  'booking-changed': { alternatives: [{ ...original, hotel: suvar }, { ...original, hotel: replacementHotel }] },
} as const;

export function createDemoTrip() {
  const result = buildTrip(defaultForm, { id: 'kazan', grade: users.anton.grade, at: demoNow, catalog: demoCatalog });
  if (!result.ok) throw new Error('Invalid demo trip: ' + result.code);
  return result.state;
}
