import { useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig, useReducedMotion } from 'motion/react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Header } from './components/ui';
import { autoApprovalDelayMs, catalogForDates, createDemoTrip, demoNow, scenarioSeeds, users } from './domain/demo-data';
import { loadVersioned, storeVersioned } from './domain/store';
import { applyAction, buildTrip, type Action, type Result } from './domain/trip';
import type { Actor, Hotel, Itinerary, TripState } from './domain/types';
import { Journey, MyTrips } from './screens/journey';
import { RulesScreen } from './screens/rules';
import { emptySearch, LoadingScreen, SearchHero, searchForm, type SearchFields } from './screens/search';
import { Thread } from './screens/thread';
import { cityOf, HotelsScreen, ReviewScreen, Selection, tripRange } from './screens/trips-ui';

type PriceStage = 'checking' | 'updated' | 'replacement' | 'resolved';
type Demo = { fields: SearchFields; trips: TripState[]; id: string | null; fixture: string; priceStage?: PriceStage };
const storage = {
  getItem: (key: string) => window.sessionStorage.getItem(key),
  setItem: (key: string, value: string) => window.sessionStorage.setItem(key, value),
};
const key = 't-chemodany-demo';
const version = 4;
const demoEntry = { ...emptySearch, cityId: 'kazan', date: '2026-12-02', time: '11:00', back: '2026-12-04', budget: 'Отдел дизайна', purpose: 'Встреча с командой' };
const prices = scenarioSeeds['check-prices'];
const fallbackAlternatives = scenarioSeeds['approve-price-diff'].alternatives;

function isDemo(value: unknown): value is Demo {
  const demo = value as Partial<Demo> | null;
  return Boolean(demo?.fields && Array.isArray(demo.trips) && typeof demo.fixture === 'string');
}

function initialState(): Demo {
  const scenario = new URLSearchParams(location.search).get('scenario');
  const fixture = scenario && Object.hasOwn(scenarioSeeds, scenario) ? scenario : '';
  const saved = loadVersioned(storage, key, version, isDemo);
  if (saved && (!fixture || fixture === saved.fixture)) {
    return saved.priceStage === 'checking' ? { ...saved, priceStage: undefined } : saved;
  }
  return { fields: fixture ? demoEntry : emptySearch, trips: [], id: null, fixture };
}

export function App() {
  const [demo, setDemo] = useState(initialState);
  const ref = useRef(demo);
  const timers = useRef<number[]>([]);
  const reduce = useReducedMotion();
  const router = useLocation();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string>();
  const selected = demo.trips.find((state) => state.trip.id === demo.id);
  const trip = selected?.trip;
  const path = router.pathname;
  const params = new URLSearchParams(router.search);
  const manager = path === '/manager' || path === '/approvals';
  const chat = manager || path === '/thread';

  const commit = useCallback((update: (before: Demo) => Demo) => {
    const next = update(ref.current);
    ref.current = next;
    setDemo(next);
    storeVersioned(storage, key, version, next);
  }, []);

  const dispatch = useCallback((action: Action, actor: Actor = 'anton'): Result => {
    const before = ref.current;
    const state = before.trips.find((item) => item.trip.id === before.id) ?? createDemoTrip();
    const catalog = catalogForDates(state.trip.form);
    const result = applyAction(state, action, { actor, at: demoNow, catalog });
    if (result.state !== state) commit((value) => ({
      ...value, trips: value.trips.map((item) => item.trip.id === before.id ? result.state : item),
    }));
    return result;
  }, [commit]);

  function go(to: string, replace = false) { navigate(to, { replace }); }
  const doneLoading = useCallback(() => navigate('/trip', { replace: true }), [navigate]);
  const delay = (run: () => void, ms: number) => timers.current.push(window.setTimeout(run, ms));

  useEffect(() => {
    timers.current.forEach(window.clearTimeout);
    timers.current = [];
    setLeaving(false);
    setError(undefined);
    window.scrollTo(0, 0);
    return () => { timers.current.forEach(window.clearTimeout); timers.current = []; };
  }, [path]);

  useEffect(() => {
    if (!leaving) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = old; };
  }, [leaving]);

  useEffect(() => {
    if (!selected || !chat) return;
    const actor = manager ? 'irina' : 'anton';
    const unread = selected.messages.some((message) => message.from !== actor && !message.readBy.includes(actor));
    if (!unread) return;
    const timer = window.setTimeout(() => dispatch({ type: 'markRead' }, actor), 600);
    return () => window.clearTimeout(timer);
  }, [chat, manager, selected, dispatch]);

  useEffect(() => {
    if (trip?.status !== 'pending_approval' || demo.fixture === 'returned') return;
    const timer = window.setTimeout(() => dispatch({ type: 'approve' }, 'irina'), autoApprovalDelayMs);
    return () => window.clearTimeout(timer);
  }, [trip?.id, trip?.status, demo.fixture, dispatch]);

  useEffect(() => {
    if (!trip || !['/status', '/in-trip'].includes(path) || trip.pending) return;
    if (trip.alternatives) {
      if (trip.status === 'purchasing' && demo.fixture === 'booking-changed') navigate('/booking-options');
      return;
    }
    if (trip.status === 'approved') {
      const timer = window.setTimeout(() => dispatch({ type: 'beginPurchase' }, 'bot'), 2200);
      return () => window.clearTimeout(timer);
    }
    if (trip.status === 'purchasing') {
      const fixture = demo.fixture;
      const timer = window.setTimeout(() => {
        if (trip.form.cityId !== 'kazan') { dispatch({ type: 'completePurchase' }, 'bot'); return; }
        if (fixture === 'approve-price-diff') dispatch({ type: 'completePurchase', quote: scenarioSeeds['approve-price-diff'].quoteAtPurchase }, 'bot');
        else if (fixture === 'booking-changed') dispatch({ type: 'completePurchase', alternatives: scenarioSeeds['booking-changed'].alternatives }, 'bot');
        else if (fixture === 'price-increased') dispatch({ type: 'completePurchase', quote: scenarioSeeds['price-increased'].quoteAtPurchase }, 'bot');
        else dispatch({ type: 'completePurchase' }, 'bot');
      }, 2400);
      return () => window.clearTimeout(timer);
    }
    if (trip.status === 'tickets_ready' && demo.fixture === 'flight-cancelled' && trip.form.cityId === 'kazan' &&
      !selected?.history.some((event) => event.type === 'flightCancelled')) {
      const timer = window.setTimeout(() => dispatch({ type: 'flightCancelled', alternatives: scenarioSeeds['flight-cancelled'].alternatives }, 'bot'), 1600);
      return () => window.clearTimeout(timer);
    }
  }, [trip, path, demo.fixture, selected, dispatch, navigate]);

  function start() {
    const current = ref.current;
    const form = searchForm(current.fields);
    const result = buildTrip(form, { id: crypto.randomUUID(), grade: users.anton.grade, at: demoNow, catalog: catalogForDates(form) });
    if (!result.ok) {
      setError(result.code === 'NO_FLIGHTS' ? 'На это время нет подходящих рейсов. Выберите другое время встречи.' : 'Проверьте даты поездки.');
      return;
    }
    let state = result.state;
    const fixture = current.fixture;
    if (form.cityId === 'kazan' && (fixture === 'over-limit' || fixture === 'returned')) {
      state = applyAction(state, { type: 'selectHotel', hotelId: 'suleiman' }, { actor: 'anton', at: demoNow, catalog: catalogForDates(form) }).state;
      state = applyAction(state, { type: 'setOverLimitReason', text: 'Встречи каждое утро, такси не нужно' }, { actor: 'anton', at: demoNow, catalog: catalogForDates(form) }).state;
    }
    commit((value) => ({ ...value, id: state.trip.id, trips: [...value.trips, state], priceStage: undefined }));
    setError(undefined);
    setLeaving(true);
    delay(() => go('/loading'), reduce ? 200 : 640);
  }

  function send() {
    if (!trip) return;
    if (demo.priceStage === 'checking') {
      commit((before) => ({ ...before, priceStage: 'resolved' }));
    }
    const result = dispatch({ type: trip.status === 'returned' ? 'resubmit' : 'submit' });
    if (result.ok) { go('/status'); return; }
    const messages = {
      NO_HOTEL_REASON: 'Выберите причину, чтобы отправить заявку',
      HOTEL_NOT_SELECTED: 'Выберите отель или укажите, почему он не нужен',
      OVER_LIMIT_REASON: 'Укажите причину превышения лимита',
      NEEDS_TRAVEL_MANAGER: 'Такую поездку согласует тревел-менеджер',
      RETURN_NOT_FIXED: 'Сначала замените отель',
    } as Record<string, string>;
    setError(messages[result.code] ?? 'Проверьте варианты и попробуйте снова');
  }

  function openReview() {
    if (!trip) return;
    if (demo.fixture === 'check-prices' && !demo.priceStage && trip.form.cityId === 'kazan') {
      commit((before) => ({ ...before, priceStage: 'checking' }));
      delay(() => {
        dispatch({ type: 'recheckQuote', quote: prices.quoteAtSubmit });
        commit((before) => ({ ...before, priceStage: 'updated' }));
      }, 850);
      return;
    }
    go('/review');
  }

  function refreshOptions() {
    const alt = prices.alternatives.map((option) => ({ ...option, form: trip!.form }));
    dispatch({ type: 'submit', alternatives: alt });
    commit((before) => ({ ...before, priceStage: 'replacement' }));
  }

  function choose(hotel: Hotel, reason?: string) {
    if (!trip) return;
    if (params.get('add') === '1') {
      if (dispatch({ type: 'addHotelAfterApproval', hotelId: hotel.id, reason }).ok) go('/status');
      return;
    }
    if (params.get('change') === '1') {
      if (dispatch({ type: 'requestChange', changeType: 'hotel_replace', after: { ...trip, hotel }, reason }).ok) go('/status');
      return;
    }
    if (dispatch({ type: 'selectHotel', hotelId: hotel.id }).ok) {
      if (reason) dispatch({ type: 'setOverLimitReason', text: reason });
      go(params.get('return') === '1' ? '/returned' : '/trip');
    }
  }

  function requestDates(start: string, end: string, reason: string) {
    if (!trip) return;
    const city = cityOf(trip);
    const time = new Intl.DateTimeFormat('sv-SE', { hour: '2-digit', minute: '2-digit', timeZone: city.timeZone }).format(new Date(trip.form.meetingAt));
    const form = searchForm({ ...demoEntry, cityId: city.id, date: start, back: end, time, budget: trip.form.budget, purpose: trip.form.purpose });
    const result = buildTrip(form, { id: trip.id, grade: trip.grade, at: demoNow, catalog: catalogForDates(form) });
    if (!result.ok) { setError('На эти даты нет подходящих рейсов'); return; }
    const { flightOut, flightBack } = result.state.trip;
    const after: Itinerary = { form, flightOut, flightBack: flightBack && { ...flightBack, price: flightBack.price + 1800 }, hotel: trip.hotel };
    if (tripRange(trip).start === start && tripRange(trip).end === end) { setError('Выберите новые даты'); return; }
    if (dispatch({ type: 'requestChange', changeType: 'dates', after, reason }).ok) go('/status');
  }

  function openSaved(id: string) {
    const state = ref.current.trips.find((item) => item.trip.id === id);
    if (!state) return;
    commit((value) => ({ ...value, id }));
    if (chat) return;
    go(state.trip.status === 'draft' ? '/trip' : state.trip.status === 'returned' ? '/returned' : state.trip.status === 'in_trip' ? '/in-trip' : '/status');
  }
  function newTrip() { commit((value) => ({ ...value, fields: emptySearch, id: null, priceStage: undefined })); go('/'); }
  function withdraw() { if (dispatch({ type: 'withdraw' }).ok) go('/trip'); }
  function startTrip() { if (dispatch({ type: 'startTrip' }, 'bot').ok) go('/in-trip'); }

  const guarded = <Navigate to="/" replace />;
  const tripGuard = trip ? null : guarded;
  const inactive = trip?.status === 'returned' || trip?.status === 'draft';
  const review = selected && <ReviewScreen state={selected} dispatch={dispatch} error={error} send={send} />;
  const journey = selected && <Journey state={selected} dispatch={dispatch} openManager={() => go('/approvals')} openChange={() => go('/change-dates')}
    openReview={() => go('/returned')} startTrip={startTrip} withdraw={withdraw} auto={demo.fixture !== 'returned'}
    editingDates={path === '/change-dates'} requestDates={requestDates} />;
  function thread(managerRole: boolean, cabinet = false) {
    return selected && <Thread key={selected.trip.id + '-' + managerRole} state={selected}
      inbox={demo.trips.filter((item) => item.trip.status !== 'draft')} dispatch={(action) => dispatch(action, managerRole ? 'irina' : 'anton')}
      openTrip={openSaved} manager={managerRole} cabinet={cabinet} onApprove={() => dispatch({ type: 'approve' }, 'irina')}
      onDeclinePrice={() => dispatch({ type: 'declinePriceDiff', alternatives: fallbackAlternatives.map((option) => ({ ...option, form: selected.trip.form })) }, 'irina')} />;
  }

  return <MotionConfig reducedMotion="user">
    <Header hero={path === '/'} dissolving={leaving} manager={manager} onReset={() => { if (path === '/') setLeaving(false); }} />
    {error && path === '/change-dates' && <p className="container field-error" role="alert">{error}</p>}
    <Routes>
      <Route path="/" element={<SearchHero fields={demo.fields} onChange={(fields: SearchFields) => commit((value) => ({ ...value, fields }))} error={error} leaving={leaving} onSubmit={start} />} />
      <Route path="/loading" element={trip ? <LoadingScreen trip={trip} onDone={doneLoading} /> : guarded} />
      <Route path="/trip" element={trip ? inactive ? <Selection trip={trip} dispatch={dispatch} openReview={openReview} checkPrice={refreshOptions} phase={demo.priceStage} /> : <Navigate to="/status" replace /> : guarded} />
      <Route path="/hotels" element={trip ? <HotelsScreen trip={trip} choose={choose} mapOpen={params.has('map')} mapOnly={params.has('map') && !inactive} mode={params.has('change') ? 'change' : params.has('add') ? 'add' : 'select'}
        remove={() => { if (dispatch({ type: 'requestChange', changeType: 'hotel_remove', after: { ...trip, hotel: null } }).ok) go('/status'); }} /> : guarded} />
      <Route path="/review" element={trip ? inactive ? review : <Navigate to="/status" replace /> : guarded} />
      <Route path="/returned" element={trip?.status === 'returned' ? review : tripGuard || <Navigate to="/status" replace />} />
      <Route path="/status" element={trip ? trip.status === 'returned' ? <Navigate to="/returned" replace /> : trip.status === 'draft' ? <Navigate to="/trip" replace /> : journey : guarded} />
      <Route path="/in-trip" element={trip?.status === 'in_trip' ? journey : tripGuard || <Navigate to="/status" replace />} />
      <Route path="/change-dates" element={journey || guarded} />
      <Route path="/change-hotel" element={<Navigate to="/hotels?change=1" replace />} />
      <Route path="/booking-options" element={trip?.alternatives ? <HotelsScreen trip={trip} choose={choose} mapOpen={false} mode="availability"
        reserve={(index) => { dispatch({ type: 'pickAlternative', index }); }} /> : trip ? <Navigate to="/status" replace /> : guarded} />
      <Route path="/manager" element={thread(true) || guarded} />
      <Route path="/approvals" element={thread(true, true) || guarded} />
      <Route path="/thread" element={thread(false) || guarded} />
      <Route path="/trips" element={<MyTrips states={demo.trips} onOpen={openSaved} onNew={newTrip} />} />
      <Route path="/rules" element={<RulesScreen />} />
      <Route path="*" element={guarded} />
    </Routes>
  </MotionConfig>;
}
