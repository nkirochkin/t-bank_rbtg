import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Hotel } from '../domain/types';

const photoCounts: Record<string, number> = { azimut: 5, suvar: 1, tatarstan: 1, suleiman: 1 };

export function hotelPhotos(hotel: Hotel) {
  const count = photoCounts[hotel.id];
  if (!count) return hotel.photos.map((path) => ({ preview: path, full: path }));
  return Array.from({ length: count }, (_, index) => {
    const path = '/hotels/' + hotel.id + '/' + (index + 1);
    return { preview: path + '-400.webp', full: path + '-1600.webp' };
  });
}

export function HotelGallery({ hotel, start, onClose, reviews }: {
  hotel: Hotel; start: number; onClose: () => void; reviews?: string;
}) {
  const photos = hotelPhotos(hotel);
  const [index, setIndex] = useState(start);
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const thumb = useRef<HTMLButtonElement>(null);
  const startX = useRef<number | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const item = thumb.current;
    const strip = item?.parentElement;
    if (item && strip && strip.scrollWidth > strip.clientWidth) {
      strip.scrollTo({ left: item.offsetLeft - strip.clientWidth / 2 + item.offsetWidth / 2, behavior: reduce ? 'instant' : 'smooth' });
    }
  }, [index, reduce]);

  function move(delta: number) {
    setIndex((previous) => (previous + delta + photos.length) % photos.length);
  }

  return <dialog ref={dialog} className="hotel-gallery-dialog" aria-labelledby={title}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === dialog.current) onClose(); }}
    onKeyDown={(event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }}>
    <div className="hotel-gallery-window">
      <header className="hotel-gallery-header">
        <div><h2 id={title}>{hotel.name}</h2><p>{[hotel.address, hotel.rating?.toLocaleString('ru-RU'), reviews].filter(Boolean).join(' · ')}</p></div>
        <span className="hotel-gallery-counter" aria-live="polite">{index + 1} / {photos.length}</span>
        <button type="button" className="hotel-gallery-close" aria-label="Закрыть" onClick={onClose}>×</button>
      </header>
      <div className="hotel-gallery-stage"
        onTouchStart={(event) => { startX.current = event.touches[0]?.clientX ?? null; }}
        onTouchEnd={(event) => {
          const begin = startX.current;
          startX.current = null;
          if (begin === null || !event.changedTouches[0]) return;
          const distance = event.changedTouches[0].clientX - begin;
          if (Math.abs(distance) >= 40) move(distance > 0 ? -1 : 1);
        }}>
        <AnimatePresence initial={false}>
          <motion.img key={index} src={photos[index].full} alt={hotel.name + ', фото ' + (index + 1)} draggable={false}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : .24 }} />
        </AnimatePresence>
        {photos.length > 1 && <>
          <button type="button" className="hotel-gallery-arrow previous" aria-label="Предыдущее фото" onClick={() => move(-1)}>‹</button>
          <button type="button" className="hotel-gallery-arrow next" aria-label="Следующее фото" onClick={() => move(1)}>›</button>
        </>}
      </div>
      {photos.length > 1 && <div className="hotel-gallery-strip" aria-label="Все фотографии">
        {photos.map((photo, photoIndex) => <button key={photo.preview} ref={photoIndex === index ? thumb : undefined} type="button"
          className="hotel-gallery-thumb" aria-label={'Фото ' + (photoIndex + 1)} aria-pressed={photoIndex === index} onClick={() => setIndex(photoIndex)}>
          <img src={photo.preview} alt="" draggable={false} />
        </button>)}
      </div>}
    </div>
  </dialog>;
}
