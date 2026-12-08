import { useEffect, useRef } from 'react';

export function useDialog(onClose: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    node?.showModal();
    return () => {
      window.clearTimeout(closeTimer.current);
      node?.close();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, []);

  function close() {
    if (!dialog.current || closeTimer.current !== undefined) return;
    dialog.current.dataset.closing = '';
    closeTimer.current = window.setTimeout(onClose, 200);
  }

  return { dialog, close };
}
