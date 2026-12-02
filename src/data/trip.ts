import { defaultRange, nightCount, type DateRange } from './calendar.ts';
import { hotelWalks } from './kazan-walk';

export const goals = [
  'Встреча с командой',
  'Конференция',
  'Встреча с партнёрами',
  'Работа в офисе',
  'Другое',
];

export const hotels = [
  { id: 'suvar', name: 'Suvar Studio', price: 4900, rating: '4,6', location: 'Салимжанова, 12', tags: ['Кухня', 'Wi-Fi', 'Стирка'] },
  { id: 'azimut', name: 'Azimut Бауман', stars: 4, price: 4800, rating: '4,7', location: 'Право-Булачная, 43/1', tags: ['Завтрак', 'Фитнес', 'Поздний выезд'] },
  { id: 'tatarstan', name: 'Татарстан', stars: 3, price: 3900, rating: '4,2', location: 'Пушкина, 4', tags: ['Без завтрака', 'Wi-Fi'] },
  { id: 'suleiman', name: 'Сулейман Палас', stars: 4, price: 6000, rating: '4,8', location: 'Петербургская, 55', tags: ['Завтрак', 'Спа', 'Тихие номера'] },
].map((hotel) => {
  const walk = hotelWalks[hotel.id];
  return { ...hotel, walk, location: hotel.location + ' · ' + Math.ceil(walk.seconds / 60) + ' мин пешком до офиса' };
});

export const flights = [
  { day: 'Ср', date: '2 дек', time: '07:40 → 09:15', route: 'Шереметьево → Казань им. Тукая', price: 6400, title: 'Туда: Шереметьево 07:40 → Казань им. Тукая 09:15', caption: 'Среда, 2 декабря, эконом с багажом' },
  { day: 'Пт', date: '4 дек', time: '19:20 → 20:55', route: 'Казань им. Тукая → Шереметьево', price: 7100, title: 'Обратно: Казань им. Тукая 19:20 → Шереметьево 20:55', caption: 'Пятница, 4 декабря, эконом с багажом' },
];

export const flightTotal = flights.reduce((sum, flight) => sum + flight.price, 0);
export const flightLimit = 18000;
export const hotelNightLimit = 5000;
export const perDiem = 700;
export const dateChangeFee = 1800;

export type RequestStatus = 'draft' | 'sent' | 'approved' | 'returned' | 'change-pending' | 'changed';
export interface Trip {
  range: DateRange;
  goal: string;
  budget: string;
  hotelId: string | null;
  hotelReason: string;
  note: string;
  status: RequestStatus;
  managerComment: string;
}

export const initialTrip: Trip = {
  range: defaultRange,
  goal: goals[0],
  budget: 'Отдел дизайна',
  hotelId: 'azimut',
  hotelReason: '',
  note: '',
  status: 'draft',
  managerComment: '',
};

export const booking = (trip: Trip) => {
  const hotel = hotels.find((item) => item.id === trip.hotelId);
  const nights = nightCount(trip.range);
  const days = nights + 1;
  const lodging = (hotel?.price ?? 0) * nights;
  const allowance = perDiem * days;
  const total = flightTotal + lodging + allowance;
  return { hotel, lodging, allowance, total, nights, days, over: Math.max(lodging - hotelNightLimit * nights, 0) };
};

const money = new Intl.NumberFormat('ru-RU');
export const rub = (amount: number) => money.format(amount) + ' ₽';
