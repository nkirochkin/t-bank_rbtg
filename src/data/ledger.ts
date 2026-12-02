import { initialTrip, type Trip } from './trip';

export type SavedTrip = { id: string; trip: Trip; changeReason: string; autoTravelAt?: number; inTrip?: boolean };
export type DemoState = {
  draft: Trip;
  selectedId: string | null;
  saved: SavedTrip[];
};

const storageKey = 't-chemodany-demo-v2';

export function loadDemo(): DemoState {
  const initial = { draft: initialTrip, selectedId: null, saved: [] };
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return initial;
    const state = JSON.parse(raw) as DemoState;
    if (Array.isArray(state.saved) && state.draft?.range) return state;
  } catch {
    // The demo remains usable when browser storage is unavailable.
  }
  return initial;
}

export function storeDemo(state: DemoState) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Continue in memory when the browser restricts storage.
  }
}
