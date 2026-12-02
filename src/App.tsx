import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Header } from './components/ui';
import { loadDemo, storeDemo } from './data/ledger';
import { initialTrip, type Trip } from './data/trip';
import { Hero, Loading, Review, TripReady } from './screens/booking';
import { HotelPicker, Rules, Trips } from './screens/extras';
import { Manager, StatusScreen } from './screens/status';

export function App() {
  const [demo, setDemo] = useState(loadDemo);
  const reduce = useReducedMotion();
  const location = useLocation();
  const navigate = useNavigate();
  const selected = demo.saved.find((item) => item.id === demo.selectedId);
  const trip = selected?.trip ?? demo.draft;
  const mayViewStatus = trip.status !== 'draft';
  const mayTravel = trip.status === 'approved' || trip.status === 'changed';

  useEffect(() => { storeDemo(demo); }, [demo]);

  useEffect(() => {
    if (location.pathname !== '/status' || !selected?.autoTravelAt || selected.trip.status !== 'sent') return;
    const id = selected.id;
    const timer = window.setTimeout(() => {
      setDemo((current) => ({
        ...current,
        saved: current.saved.map((item) => item.id === id
          ? { ...item, inTrip: true, autoTravelAt: undefined, trip: { ...item.trip, status: 'approved' } }
          : item),
      }));
      navigate('/in-trip', { replace: true });
    }, Math.max(0, selected.autoTravelAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [location.pathname, navigate, selected?.id, selected?.autoTravelAt, selected?.trip.status]);

  function update(patch: Partial<Trip>) {
    setDemo((current) => current.selectedId
      ? { ...current, saved: current.saved.map((item) => item.id === current.selectedId ? { ...item, trip: { ...item.trip, ...patch } } : item) }
      : { ...current, draft: { ...current.draft, ...patch } });
  }

  function reset() {
    setDemo((current) => ({ ...current, selectedId: null, draft: initialTrip }));
  }

  const finishLoading = useCallback(() => navigate('/trip', { replace: true }), [navigate]);

  function send() {
    const autoTravelAt = Date.now() + 5000;
    if (selected) {
      setDemo((current) => ({
        ...current,
        saved: current.saved.map((item) => item.id === selected.id
          ? { ...item, autoTravelAt, inTrip: false, trip: { ...item.trip, status: 'sent', managerComment: '' } }
          : item),
      }));
    } else {
      const id = crypto.randomUUID();
      setDemo((current) => ({
        ...current,
        selectedId: id,
        draft: initialTrip,
        saved: [{ id, trip: { ...current.draft, status: 'sent' }, changeReason: '', autoTravelAt }, ...current.saved],
      }));
    }
    navigate('/status');
  }

  function chooseHotel(hotelId: string, hotelReason: string) {
    update({ hotelId, hotelReason, note: '' });
    navigate('/trip');
  }

  function requestChange(reason: string) {
    setDemo((current) => ({
      ...current,
      saved: current.saved.map((item) => item.id === current.selectedId
        ? { ...item, changeReason: reason, trip: { ...item.trip, status: 'change-pending' } }
        : item),
    }));
  }

  function withdraw() {
    setDemo((current) => ({ ...current, selectedId: null, saved: current.saved.filter((item) => item.id !== current.selectedId) }));
    navigate('/trips');
  }

  function openTrip(id: string) {
    setDemo((current) => ({ ...current, selectedId: id }));
    navigate(demo.saved.find((item) => item.id === id)?.inTrip ? '/in-trip' : '/status');
  }

  return <MotionConfig reducedMotion="user" transition={{ duration: reduce ? 0 : .22, ease: [0.2, 0.7, 0.25, 1] }}>
    <AnimatePresence initial={false} mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
      <motion.div key={location.pathname} initial={{ opacity: reduce ? 1 : 0 }} animate={{ opacity: 1 }}
        exit={{ opacity: reduce ? 1 : 0, transition: { duration: reduce ? 0 : .12 } }}>
        {location.pathname !== '/manager' && <Header hero={location.pathname === '/'} onReset={reset} />}
        <Routes location={location}>
          <Route path="/" element={<Hero trip={trip} update={update} onSubmit={() => navigate('/loading')} />} />
          <Route path="/loading" element={<Loading trip={trip} onDone={finishLoading} />} />
          <Route path="/trip" element={<TripReady trip={trip} update={update} onReview={() => navigate('/review')} />} />
          <Route path="/hotels" element={<HotelPicker trip={trip} onChoose={chooseHotel} />} />
          <Route path="/review" element={<Review trip={trip} update={update} onSend={send} />} />
          <Route path="/status" element={mayViewStatus ? <StatusScreen trip={trip} autoTravel={Boolean(selected?.autoTravelAt)} onChange={requestChange} onWithdraw={withdraw} /> : <Navigate to="/" replace />} />
          <Route path="/manager" element={mayViewStatus ? <Manager trip={trip} changeReason={selected?.changeReason ?? ''} onApprove={() => update({ status: 'approved' })} onReturn={(managerComment) => update({ status: 'returned', managerComment })} onChangeDecision={(approved) => update({ status: approved ? 'changed' : 'approved' })} /> : <Navigate to="/" replace />} />
          <Route path="/in-trip" element={mayTravel ? <StatusScreen trip={trip} onChange={requestChange} onWithdraw={withdraw} inTrip /> : <Navigate to="/status" replace />} />
          <Route path="/trips" element={<Trips saved={demo.saved} onOpen={openTrip} onNew={reset} />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  </MotionConfig>;
}
