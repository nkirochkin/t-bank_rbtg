import { loadVersioned, storeVersioned } from '../domain/store';
import { initialTrip, type Trip } from './trip';

export type SavedTrip = { id: string; trip: Trip; changeReason: string; autoTravelAt?: number; inTrip?: boolean };
export type DemoState = {
  draft: Trip;
  selectedId: string | null;
  saved: SavedTrip[];
};

const storageKey = 't-chemodany-demo-v2';
const storageVersion = 3;
const sessionStore = {
  getItem: (key: string) => window.sessionStorage.getItem(key),
  setItem: (key: string, value: string) => window.sessionStorage.setItem(key, value),
};

function isDemoState(value: unknown): value is DemoState {
  const state = value as Partial<DemoState> | null;
  return Array.isArray(state?.saved) && Boolean(state.draft?.range);
}

export function loadDemo(): DemoState {
  return loadVersioned(sessionStore, storageKey, storageVersion, isDemoState)
    ?? { draft: initialTrip, selectedId: null, saved: [] };
}

export function storeDemo(state: DemoState) {
  storeVersioned(sessionStore, storageKey, storageVersion, state);
}
