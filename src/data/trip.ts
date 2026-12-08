import { demoCatalog, users } from '../domain/demo-data';
import { calculateLimits } from '../domain/policy';
import { hotelWalks } from './kazan-walk';

const kazan = demoCatalog.cities.find((city) => city.id === 'kazan')!;
export const hotelNightLimit = calculateLimits(kazan, 1, users.anton.grade).hotelPerNight;
export const hotels = demoCatalog.hotels
  .filter((hotel) => hotel.cityId === kazan.id && hotelWalks[hotel.id])
  .map((hotel) => ({ id: hotel.id, name: hotel.name, price: hotel.pricePerNight, walk: hotelWalks[hotel.id] }));

const money = new Intl.NumberFormat('ru-RU');
export const rub = (amount: number) => money.format(amount) + ' ₽';
