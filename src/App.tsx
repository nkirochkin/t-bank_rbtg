import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { Header } from './components/ui';
import { autoApprovalDelayMs, catalogForDates, createDemoTrip, dateChangeSurcharge, demoNow, morningFlightAlternatives, scenarioSeeds, users } from './domain/demo-data';
import { calculateCosts } from './domain/policy';
import { loadVersioned, storeVersioned } from './domain/store';
import { applyAction, buildTrip, type Action, type Result } from './domain/trip';
import type { Actor, Hotel, Itinerary, TripState } from './domain/types';
import { Journey, MyTrips } from './screens/journey';
import { RulesScreen } from './screens/rules';
import { emptySearch, LoadingScreen, SearchHero, searchForm, type SearchFields } from './screens/search';
import { Thread } from './screens/thread';
import { cityOf, HotelsScreen, ReviewScreen, Selection, tripRange } from './screens/trips-ui';

import { DemoBar } from './demo/DemoBar';
import { demoManagerDecision, mainScenario, managerDecisionHint, manualMainStep, readScenario, replay, runStep, scenarios, scenarioEventTime, stepUrl } from './demo/scenarios';

type PriceStage = 'checking' | 'updated' | 'replacement' | 'resolved';
type Demo = { fields: SearchFields; trips: TripState[]; id: string | null; fixture: string; priceStage?: PriceStage };
const storage = {
  getItem: (key: string) => window.sessionStorage.getItem(key),
  setItem: (key: string, value: string) => window.sessionStorage.setItem(key, value),
};
const key = 't-chemodany-demo';
const version = 5;
const demoEntry = { ...emptySearch, cityId: 'kazan', date: '2026-12-02', time: '11:00', back: '2026-12-04', budget: 'Отдел дизайна', purpose: 'Встреча с командой' };
const prices = scenarioSeeds['check-prices'];
const fallbackAlternatives = scenarioSeeds['approve-price-diff'].alternatives;

function isDemo(value: unknown): value is Demo {
  const demo = value as Partial<Demo> | null;
  return Boolean(demo?.fields && Array.isArray(demo.trips) && typeof demo.fixture === 'string');
}

type Guide = NonNullable<ReturnType<typeof readScenario>>;
const demoProgressKey = 't-chemodany-guide-completed';
const defaultGuideSearch = '?scenario=check-prices&step=1';

function routeGuide(path: string, search: string) {
  return readScenario(path === '/' && !search ? defaultGuideSearch : search);
}

function guideState({ scenario, index, step }: Guide, saved?: Demo): Demo {
  const state = replay(scenario, index);
  return { fields: demoEntry, trips: state ? [...(saved?.trips ?? []).filter(({ trip }) => trip.id !== state.trip.id), state] : saved?.trips ?? [], id: state?.trip.id ?? null, fixture: scenario.id, priceStage: step.priceStage };
}

function readCompleted(): string[] {
  return loadVersioned(storage, demoProgressKey, 1, (value): value is string[] =>
    Array.isArray(value) && value.every((item) => typeof item === 'string')) ?? [];
}

function initialState(): Demo {
  const guide = routeGuide(location.pathname, location.search);
  if (guide) return guideState(guide, loadVersioned(storage, key, version, isDemo));
  const scenario = new URLSearchParams(location.search).get('scenario');
  const fixture = scenario && Object.hasOwn(scenarioSeeds, scenario) ? scenario : '';
  const saved = loadVersioned(storage, key, version, isDemo);
  if (saved && (!fixture || fixture === saved.fixture)) {
    return saved.priceStage === 'checking' ? { ...saved, priceStage: undefined } : saved;
  }
  return { fields: fixture ? demoEntry : emptySearch, trips: [], id: null, fixture };
}

export function App() {
  const [storedDemo, setDemo] = useState(initialState);
  const ref = useRef(storedDemo);
  const timers = useRef<number[]>([]);
  const guidedTimer = useRef<number | undefined>(undefined);
  const reduce = useReducedMotion();
  const router = useLocation();
  const navigate = useNavigate();
  const guide = routeGuide(router.pathname, router.search);
  const canonical = guide ? stepUrl(guide.scenario, guide.index) : undefined;
  const guideKey = guide ? guide.scenario.id + ':' + guide.index : '';
  const activeGuide = useRef(guideKey);
  const guided = useRef(guide);
  guided.current = guide;
  const lastGuide = useRef(guideKey);
  const guideOverride = useRef<{ key: string; state: Demo } | undefined>(undefined);
  const transitionByAction = useRef(false);
  const [completed, setCompleted] = useState(readCompleted);
  const [supportMessages, setSupportMessages] = useState<{ text: string; at: string }[]>([]);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string>();
  const pendingOverride = guideOverride.current;
  const demo = guide && lastGuide.current !== guideKey
    ? pendingOverride?.key === guideKey ? pendingOverride.state : guideState(guide, storedDemo)
    : storedDemo;
  const selected = demo.trips.find((state) => state.trip.id === demo.id);
  const trip = selected?.trip;
  const manualDecision = guideKey ? undefined : demoManagerDecision(trip, demo.fixture === 'returned'
    && !selected?.history.some((event) => event.type === 'return'));
  const path = canonical ? canonical.split('?')[0] : router.pathname;
  const navigationType = useNavigationType();
  const params = new URLSearchParams(canonical ? canonical.split('?')[1] : router.search);
  const manager = path === '/manager' || path === '/approvals';
  const chat = manager || path === '/thread';

  const commit = useCallback((update: (before: Demo) => Demo) => {
    const next = update(ref.current);
    ref.current = next;
    setDemo(next);
    if (!activeGuide.current || next.id) storeVersioned(storage, key, version, next);
  }, []);

  useLayoutEffect(() => {
    const target = guided.current;
    if (!target) {
      if (lastGuide.current) {
        activeGuide.current = '';
        lastGuide.current = '';
        const old = loadVersioned(storage, key, version, isDemo);
        commit((current) => ({ ...current, trips: [
          ...current.trips, ...(old?.trips ?? []).filter((item) => current.trips.every(({ trip }) => trip.id !== item.trip.id)),
        ] }));
      }
      return;
    }
    if (lastGuide.current === guideKey) return;
    activeGuide.current = guideKey;
    lastGuide.current = guideKey;
    const override = guideOverride.current;
    guideOverride.current = undefined;
    commit(() => override?.key === guideKey ? override.state : guideState(target, ref.current));
    setLeaving(false);
    setError(undefined);
    window.scrollTo(0, 0);
  }, [guideKey, router.pathname, router.search, navigate, commit]);

  useEffect(() => {
    const target = guided.current;
    if (!target) return;
    const canonical = stepUrl(target.scenario, target.index);
    if (router.pathname + router.search !== canonical) navigate(canonical, { replace: true });
  }, [router.pathname, router.search, navigate]);

  useEffect(() => {
    if (guideKey && demo.id) storeVersioned(storage, key, version, demo);
  }, [demo, guideKey]);

  useEffect(() => {
    const target = guided.current;
    if (!target || target.index !== target.scenario.steps.length - 1) return;
    setCompleted((done) => {
      if (done.includes(target.scenario.id)) return done;
      const updated = [...done, target.scenario.id];
      storeVersioned(storage, demoProgressKey, 1, updated);
      return updated;
    });
  }, [guideKey]);

  const jump = useCallback((scenario: Guide['scenario'], index: number, current?: Demo) => {
    if (index < 0 || index >= scenario.steps.length) return;
    window.clearTimeout(guidedTimer.current);
    guideOverride.current = current ? {
      key: scenario.id + ':' + index,
      state: { ...current, priceStage: scenario.steps[index].priceStage },
    } : undefined;
    navigate(stepUrl(scenario, index));
  }, [navigate]);

  const advance = useCallback((built?: TripState, elapsed = false) => {
    const target = guided.current;
    if (!target) { jump(scenarios[0], 0); return; }
    const current = ref.current;
    const trip = current.trips.find((item) => item.trip.id === current.id);
    try {
      const autoAnswer = elapsed && target.step.waitForManager;
      const decisionStep = autoAnswer ? target.scenario.steps[target.index + 1] : target.step;
      const updated = runStep(decisionStep, trip, built);
      const next = updated ? { ...current, id: updated.trip.id, trips: current.trips.some(({ trip }) => trip.id === updated.trip.id) ? current.trips.map((item) => item.trip.id === updated.trip.id ? updated : item) : [...current.trips, updated] } : current;
      const skipReplacement = target.step.priceStage === 'updated' && !updated?.trip.alternatives?.length;
      jump(target.scenario, target.index + (autoAnswer || skipReplacement ? 2 : 1), next);
    } catch {
      jump(target.scenario, target.index + 1);
    }
  }, [jump]);

  useEffect(() => {
    const target = guided.current;
    if (!target?.step.ms || router.pathname + router.search !== canonical) return;
    const timer = window.setTimeout(() => advance(undefined, true), target.step.ms);
    guidedTimer.current = timer;
    return () => window.clearTimeout(timer);
  }, [guideKey, canonical, router.pathname, router.search, advance]);

  const dispatch = useCallback((action: Action, actor: Actor = 'anton', tripId = ref.current.id): Result => {
    const before = ref.current;
    const state = before.trips.find((item) => item.trip.id === tripId) ?? createDemoTrip();
    const catalog = catalogForDates(state.trip.form);
    const at = scenarioEventTime(action.type, state.history.at(-1)?.at);
    const result = applyAction(state, action, { actor, at, catalog });
    if (result.state !== state) commit((value) => ({
      ...value, trips: value.trips.map((item) => item.trip.id === tripId ? result.state : item),
    }));
    const target = guided.current;
    const command = target?.step.commands?.length === 1 ? target.step.commands[0] : undefined;
    if (target && tripId === before.id && command?.[0].type === action.type && (command[1] ?? 'anton') === actor && (result.ok || result.code === 'OPTION_GONE')) {
      transitionByAction.current = true;
      jump(target.scenario, target.index + 1, ref.current);
      queueMicrotask(() => { transitionByAction.current = false; });
    } else if (target?.step.ms && result.ok && tripId === before.id && state.trip.pending && !result.state.trip.pending) {
      // A manual answer different from the scenario resolves the request and hands off to the live state.
      window.clearTimeout(guidedTimer.current);
      navigate(result.state.trip.status === 'returned' ? '/returned' : '/status');
    }
    return result;
  }, [commit, jump, navigate]);

  function go(to: string, replace = false) {
    if (transitionByAction.current) return;
    const target = guided.current;
    if (target) {
      const next = target.scenario.steps[target.index + 1];
      if (!target.step.commands?.length && next?.path === to) {
        jump(target.scenario, target.index + 1, ref.current);
        return;
      }
    }
    navigate(to, { replace });
  }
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
    if (!chat || new URLSearchParams(router.search).get('dialog') === 'support') return;
    const actor = manager ? 'irina' : 'anton';
    const unread = demo.trips.filter((item) => item.messages.some((message) => message.from !== actor && !message.readBy.includes(actor)));
    if (!unread.length) return;
    const timer = window.setTimeout(() => {
      for (const item of unread) dispatch({ type: 'markRead' }, actor, item.trip.id);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [chat, manager, router.search, demo.trips, dispatch]);

  useEffect(() => {
    if (!manualDecision || !trip?.id) return;
    const timer = window.setTimeout(() => dispatch(manualDecision, 'irina', trip.id), autoApprovalDelayMs);
    return () => window.clearTimeout(timer);
  }, [manualDecision, trip?.id, trip?.pending, dispatch]);

  useEffect(() => {
    if (guideKey || !trip || !['/status', '/in-trip'].includes(path) || trip.pending) return;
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
  }, [guideKey, trip, path, demo.fixture, selected, dispatch, navigate]);

  function start() {
    if (leaving) return;
    if (guide?.step.build && guide.scenario.id !== 'check-prices') {
      setLeaving(true);
      delay(() => advance(), reduce ? 200 : 640);
      return;
    }
    const current = ref.current;
    const form = searchForm(current.fields);
    const result = buildTrip(form, { id: crypto.randomUUID(), grade: users.anton.grade, at: demoNow, catalog: catalogForDates(form) });
    if (!result.ok) {
      setError(form.cityId !== 'kazan' ? 'В демо доступна поездка в Казань' : result.code === 'NO_FLIGHTS' ? 'На это время нет подходящих рейсов. Выберите другое время встречи.' : 'Проверьте даты поездки.');
      return;
    }
    if (guide?.step.build) {
      setLeaving(true);
      delay(() => advance(result.state), reduce ? 200 : 640);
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
    if (guide?.scenario.id === 'check-prices' && !guide.step.commands?.length) { advance(); return; }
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
    if (guide) { advance(); return; }
    if (!trip) return;
    const alternatives = morningFlightAlternatives(trip);
    if (!alternatives.length) { go('/review'); return; }
    dispatch({ type: 'submit', alternatives });
    commit((before) => ({ ...before, priceStage: 'replacement' }));
  }

  function choose(hotel: Hotel, reason?: string) {
    if (!trip) return;
    if (params.get('add') === '1') {
      if (dispatch({ type: 'addHotelAfterApproval', hotelId: hotel.id, reason }).ok) go('/status');
      return;
    }
    if (params.get('change') === '1') {
      const result = dispatch({ type: 'requestChange', changeType: 'hotel_replace', after: { ...trip, hotel }, reason });
      if (result.ok) go('/status');
      else setError(result.code === 'NEEDS_TRAVEL_MANAGER'
        ? 'Такую замену согласует тревел-менеджер'
        : 'Не удалось отправить заявку на замену отеля');
      return;
    }
    if (dispatch({ type: 'selectHotel', hotelId: hotel.id }).ok) {
      if (reason) dispatch({ type: 'setOverLimitReason', text: reason });
      go(params.get('return') === '1' ? '/returned' : '/trip');
    }
  }

  function quoteDates(start: string, end: string) {
    if (!trip) return;
    const city = cityOf(trip);
    const time = new Intl.DateTimeFormat('sv-SE', { hour: '2-digit', minute: '2-digit', timeZone: city.timeZone }).format(new Date(trip.form.meetingAt));
    const form = searchForm({ ...demoEntry, cityId: city.id, date: start, back: end, time, budget: trip.form.budget, purpose: trip.form.purpose });
    const result = buildTrip(form, { id: trip.id, grade: trip.grade, at: demoNow, catalog: catalogForDates(form) });
    if (!result.ok) return;
    const { flightOut, flightBack, limits } = result.state.trip;
    const after: Itinerary = { form, flightOut, flightBack: flightBack && { ...flightBack, price: flightBack.price + dateChangeSurcharge }, hotel: trip.hotel };
    return { after, limits, totals: calculateCosts(after, limits).totals };
  }

  function requestDates(start: string, end: string, reason: string) {
    if (!trip) return;
    if (tripRange(trip).start === start && tripRange(trip).end === end) { setError('Выберите новые даты'); return; }
    const quote = quoteDates(start, end);
    if (!quote) { setError('На эти даты нет подходящих рейсов'); return; }
    if (dispatch({ type: 'requestChange', changeType: 'dates', after: quote.after, reason }).ok) go('/status');
  }

  function openSaved(id: string) {
    const state = ref.current.trips.find((item) => item.trip.id === id);
    if (!state) return;
    commit((value) => ({ ...value, id }));
    if (chat) return;
    go(state.trip.status === 'draft' ? '/trip' : state.trip.status === 'returned' ? '/returned' : state.trip.status === 'in_trip' ? '/in-trip' : '/status');
  }
  function newTrip() { commit((value) => ({ ...value, fields: emptySearch, id: null, fixture: '', priceStage: undefined })); go('/?manual=1'); }
  function withdraw() { if (dispatch({ type: 'withdraw' }).ok) go('/trip'); }
  function startTrip() { if (dispatch({ type: 'startTrip' }, 'bot').ok) go('/in-trip'); }

  function resetGuide() {
    activeGuide.current = '';
    lastGuide.current = '';
    guideOverride.current = undefined;
    setCompleted([]);
    setSupportMessages([]);
    storeVersioned(storage, demoProgressKey, 1, []);
    commit(() => ({ fields: emptySearch, trips: [], id: null, fixture: '' }));
    navigate('/', { replace: true });
  }

  const guarded = <Navigate to="/" replace />;
  const tripGuard = trip ? null : guarded;
  const inactive = trip?.status === 'returned' || trip?.status === 'draft';
  const review = selected && <ReviewScreen state={selected} dispatch={dispatch} error={error} send={send} />;
  const guidedDateChange = guide?.step.commands?.[0]?.[0];
  const dateDraft = guidedDateChange?.type === 'requestChange' && guidedDateChange.changeType === 'dates'
    ? guidedDateChange : undefined;
  const journey = selected && <Journey state={selected} dateDraft={dateDraft} dispatch={dispatch} openChange={() => go('/change-dates')}
    openReview={() => go('/returned')} startTrip={startTrip} withdraw={withdraw}
    editingDates={path === '/change-dates'} dateError={error} requestDates={requestDates} previewDates={quoteDates} />;
  function thread(managerRole: boolean, cabinet = false) {
    return <Thread key={String(managerRole)} inbox={demo.trips.filter((item) => item.messages.length > 0)}
      manager={managerRole} cabinet={cabinet} dialog={params.get('dialog') === 'support' ? 'support' : 'irina'}
      supportMessages={supportMessages} onSupportMessage={(text) => setSupportMessages((messages) => [...messages, { text, at: new Date().toISOString() }])}
      dispatch={(action, id) => dispatch(action, managerRole ? 'irina' : 'anton', id)}
      onDeclinePrice={(base) => dispatch({ type: 'declinePriceDiff', alternatives: fallbackAlternatives.map((option) => ({ ...option, form: base.form })) }, 'irina', base.id)} />;
  }

  function switchRole() {
    go(manager ? '/status' : '/approvals');
  }

  const roleAvailable = Boolean(trip && (manager || path === '/status' || path === '/in-trip' || path === '/returned'));
  const manualIndex = guide ? undefined : manualMainStep(path, trip, Boolean(demo.fields.cityId));
  const manualBack = !guide && manualIndex === 3 ? () => go('/trip') : undefined;
  const readyToReview = trip && !trip.alternatives && (trip.hotel || trip.noHotelReason || !trip.limits.nights);
  const manualAction = manualIndex === 0 && demo.fields.date && demo.fields.time && !leaving ? start
    : manualIndex === 1 ? doneLoading
    : manualIndex === 2 && readyToReview ? openReview
    : manualIndex === 3 ? send
    : manualDecision ? () => dispatch(manualDecision, 'irina')
    : roleAvailable && (manager || manualIndex === 4) ? switchRole
    : manualIndex === 5 && trip?.status === 'tickets_ready' ? startTrip : undefined;
  const step = guide?.step ?? {
    path,
    label: manualIndex === 0 ? 'Собрать поездку' : manualIndex === 2 ? 'Проверить'
      : manualIndex === 3 ? 'Отправить' : manager && trip?.pending?.kind === 'approve_trip' ? 'Согласовать'
      : manualIndex === 5 && trip?.status === 'tickets_ready' && !manager ? 'К поездке'
      : manager ? 'К поездке Антона' : 'Ответить за Ирину',
    hint: manualDecision ? managerDecisionHint(manualDecision) : undefined,
    showHintWhenCollapsed: Boolean(manualDecision),
    ms: manualDecision ? autoApprovalDelayMs : manualIndex === 1 ? 2500 : undefined,
  };
  return <MotionConfig reducedMotion="user">
    <Header tripSection={Boolean(trip && trip.status !== 'draft' && ['/status', '/in-trip', '/returned', '/change-dates', '/thread', '/hotels', '/booking-options'].includes(path))}
      hero={path === '/'} dissolving={leaving} manager={manager} onReset={() => { if (path === '/') setLeaving(false); }} />
    <AnimatePresence initial={false} mode="wait">
    <motion.div key={path} className="route-arrive"
      initial={{ opacity: 0, y: reduce || navigationType === 'POP' ? 0 : 8 }}
      animate={{ opacity: 1, y: 0, transition: { duration: reduce ? .15 : .32, ease: [.22, 1, .36, 1] } }}
      exit={{ opacity: 0, transition: { duration: .16 } }}>
    <Routes location={canonical ?? router}>
      <Route path="/" element={<SearchHero fields={demo.fields} onChange={(fields: SearchFields) => commit((value) => ({ ...value, fields }))} error={error} leaving={leaving} onSubmit={start} />} />
      <Route path="/loading" element={trip ? <LoadingScreen trip={trip} onDone={doneLoading} guided={Boolean(guide)} /> : guarded} />
      <Route path="/trip" element={selected ? inactive ? <Selection key={guideKey || selected.trip.id} state={selected} guided={guide?.step} onGuideAdvance={() => advance()} dispatch={dispatch} openReview={openReview} checkPrice={refreshOptions} phase={demo.priceStage} /> : <Navigate to="/status" replace /> : guarded} />
      <Route path="/hotels" element={trip ? <HotelsScreen trip={trip} choose={choose} changeError={error} over={params.has('over')} mapOpen={params.has('map')} mapOnly={params.has('map') && !inactive} mode={params.has('change') ? 'change' : params.has('add') ? 'add' : 'select'}
        remove={() => { if (dispatch({ type: 'requestChange', changeType: 'hotel_remove', after: { ...trip, hotel: null } }).ok) go('/status'); }} /> : guarded} />
      <Route path="/review" element={trip ? inactive ? review : <Navigate to="/status" replace /> : guarded} />
      <Route path="/returned" element={trip?.status === 'returned' ? review : tripGuard || <Navigate to="/status" replace />} />
      <Route path="/status" element={trip ? trip.status === 'returned' ? <Navigate to="/returned" replace /> : trip.status === 'draft' ? <Navigate to="/trip" replace /> : journey : guarded} />
      <Route path="/in-trip" element={trip?.status === 'in_trip' ? journey : tripGuard || <Navigate to="/status" replace />} />
      <Route path="/change-dates" element={journey || guarded} />
      <Route path="/change-hotel" element={<Navigate to="/hotels?change=1" replace />} />
      <Route path="/booking-options" element={trip?.alternatives ? <HotelsScreen trip={trip} choose={choose} mapOpen={false} mode="availability"
        reserve={(index) => { dispatch({ type: 'pickAlternative', index }); }} /> : trip ? <Navigate to="/status" replace /> : guarded} />
      <Route path="/manager" element={thread(true)} />
      <Route path="/approvals" element={thread(true, true)} />
      <Route path="/thread" element={thread(false)} />
      <Route path="/trips" element={<MyTrips states={demo.trips} onOpen={openSaved} onNew={newTrip} />} />
      <Route path="/rules" element={<RulesScreen />} />
      <Route path="*" element={guarded} />
    </Routes>
    </motion.div>
    </AnimatePresence>
    <DemoBar initiallyExpanded={!!guide} scenario={guide?.scenario ?? mainScenario} step={step} free={!guide && manualIndex === undefined}
      switchRole={roleAvailable ? switchRole : undefined} index={guide?.index ?? manualIndex ?? 0}
      irina={manager} completed={completed} onGo={jump} onAction={guide?.step.priceStage === 'replacement' ? undefined : guide ? () => { if (guide.step.build && guide.scenario.id === 'check-prices') start(); else advance(); } : manualAction}
      onPrevious={guide && guide.index > 0 ? () => jump(guide.scenario, guide.index - 1) : manualBack} onReset={resetGuide} />
  </MotionConfig>;
}
