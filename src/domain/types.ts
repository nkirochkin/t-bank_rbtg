export type Actor = 'anton' | 'irina' | 'bot';
export type Grade = 'specialist' | 'lead' | 'director';
export type Zone = 'in' | 'tolerance' | 'reason' | 'travel_manager';
export type NoHotelReason = 'stay_with_friends' | 'day_trip' | 'company_flat' | 'other';
export type TripStatus = 'draft' | 'pending_approval' | 'returned' | 'approved' | 'purchasing'
  | 'tickets_ready' | 'in_trip' | 'closed' | 'cancelled' | 'travel_manager';

export type City = {
  id: string;
  name: string;
  region: string;
  hotelTier: 'capital' | 'million' | 'other';
  flightTimeMin: number;
  airportToOfficeMin: number;
  officeAddress?: string;
  timeZone: string;
};

export type Flight = {
  id: string;
  dir: 'out' | 'back';
  cityId: string;
  from: string;
  to: string;
  departAt: string;
  arriveAt: string;
  carrier?: string;
  number?: string;
  price: number;
  seatsLeft: number;
};

export type Hotel = {
  id: string;
  cityId: string;
  name: string;
  stars?: number;
  rating?: number;
  address?: string;
  minutesToOffice?: number;
  breakfast: boolean;
  pricePerNight: number;
  photos: string[];
  supplierUrl?: string;
  supplierReviewsUrl?: string;
  available: boolean;
};

export type TripForm = {
  cityId: string;
  meetingAt: string;
  meetingEndAt?: string;
  backAt: string;
  budget: string;
  purpose: string;
};
export type Itinerary = {
  form: TripForm;
  flightOut?: Flight;
  flightBack?: Flight;
  hotel?: Hotel | null;
};
export type Limits = {
  flightOneWay: number;
  hotelPerNight: number;
  nights: number;
  flights: number;
  hotel: number;
  total: number;
  perDiem: number;
};
export type Totals = {
  flights: number;
  hotel: number;
  booking: number;
  perDiem: number;
  total: number;
  overFlights: number;
  overHotel: number;
};
export type Quote = { flightOut?: Flight; flightBack?: Flight; hotel?: Hotel };
export type ChangeRequest = {
  type: 'dates' | 'city' | 'hotel_replace' | 'hotel_remove' | 'hotel_add';
  before: Itinerary;
  after: Itinerary;
  reason?: string;
  diff: number;
};
export type PendingDecision =
  | { kind: 'approve_trip' }
  | { kind: 'approve_price_diff'; diff: number; newTotal: number; quote: Quote }
  | { kind: 'approve_change'; change: ChangeRequest }
  | { kind: 'approve_add_hotel'; hotel: Hotel };

export type Trip = Itinerary & {
  id: string;
  threadId: string;
  employeeId: 'anton';
  approverId: 'irina';
  grade: Grade;
  status: TripStatus;
  limits: Limits;
  totals: Totals;
  zone: Zone;
  fixedPrice?: number;
  previousBooking?: number;
  noHotelReason?: NoHotelReason;
  noHotelOther?: string;
  overLimitReason?: string;
  comment?: string;
  returned?: { requires: 'hotel' | 'any'; text: string; initial: Itinerary; comment?: string };
  pending?: PendingDecision;
  alternatives?: Itinerary[];
  sentAt?: string;
  reminders?: { manager?: boolean; deputy?: boolean };
};

export type HistoryEvent = {
  at: string;
  actor: Actor;
  type: string;
  before?: Trip;
  after: Trip;
  note?: string;
};

export type Message = {
  id: string;
  threadId: string;
  from: Actor;
  kind: 'text' | 'trip_card' | 'system_success' | 'system_warning' | 'system_info' | 'change_card' | 'price_diff_card' | 'return';
  event: string;
  text?: string;
  payload?: unknown;
  at: string;
  readBy: Actor[];
};

export type TripState = { trip: Trip; history: HistoryEvent[]; messages: Message[] };
