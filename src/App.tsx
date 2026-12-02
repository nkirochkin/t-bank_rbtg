import { useCallback, useEffect, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Header } from './components/ui';
import { initialTrip, type Trip } from './data/trip';
import { Hero, Loading, Review, TripReady } from './screens/booking';
import { HotelPicker, Rules, Trips } from './screens/extras';
import { Manager, StatusScreen } from './screens/status';

export function App() {
  const [trip, setTrip] = useState<Trip>(initialTrip);
  const [changeReason, setChangeReason] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const mayViewStatus = trip.status !== 'draft';
  const mayTravel = trip.status === 'approved' || trip.status === 'changed';

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  function update(update: Partial<Trip>) {
    setTrip((current) => ({ ...current, ...update }));
  }

  function reset() {
    setTrip(initialTrip);
    setChangeReason('');
  }

  const finishLoading = useCallback(() => navigate('/trip', { replace: true }), [navigate]);

  function send() {
    update({ status: 'sent', managerComment: '' });
    navigate('/status');
  }

  function chooseHotel(hotelId: string, hotelReason: string) {
    update({ hotelId, hotelReason, note: '' });
    navigate('/trip');
  }

  function requestChange(reason: string) {
    setChangeReason(reason);
    update({ status: 'change-pending' });
  }

  function withdraw() {
    reset();
    navigate('/trips');
  }

  return <MotionConfig reducedMotion="user" transition={{ duration: 0.2 }}>
    {location.pathname !== '/manager' && <Header hero={location.pathname === '/'} onReset={reset} />}
    <motion.div key={location.pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <Routes location={location}>
        <Route path="/" element={<Hero trip={trip} update={update} onSubmit={() => navigate('/loading')} />} />
        <Route path="/loading" element={<Loading onDone={finishLoading} />} />
        <Route path="/trip" element={<TripReady trip={trip} update={update} onReview={() => navigate('/review')} />} />
        <Route path="/hotels" element={<HotelPicker trip={trip} onChoose={chooseHotel} />} />
        <Route path="/review" element={<Review trip={trip} update={update} onSend={send} />} />
        <Route path="/status" element={mayViewStatus ? <StatusScreen trip={trip} onChange={requestChange} onWithdraw={withdraw} /> : <Navigate to="/" replace />} />
        <Route path="/manager" element={mayViewStatus ? <Manager trip={trip} changeReason={changeReason} onApprove={() => update({ status: 'approved' })} onReturn={(managerComment) => update({ status: 'returned', managerComment })} onChangeDecision={(approved) => update({ status: approved ? 'changed' : 'approved' })} /> : <Navigate to="/" replace />} />
        <Route path="/in-trip" element={mayTravel ? <StatusScreen trip={trip} onChange={requestChange} onWithdraw={withdraw} inTrip /> : <Navigate to="/status" replace />} />
        <Route path="/trips" element={<Trips trip={trip} />} />
        <Route path="/rules" element={<Rules />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </motion.div>
  </MotionConfig>;
}
