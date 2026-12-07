type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;

export function loadVersioned<T>(
  storage: StorageAccess, key: string, version: number, isState: (value: unknown) => value is T,
): T | undefined {
  try {
    const raw = storage.getItem(key);
    if (!raw) return undefined;
    const envelope = JSON.parse(raw);
    if (envelope?.version === version && isState(envelope.state)) return envelope.state;
  } catch {
    // Unavailable storage and invalid JSON have the same default state.
  }
}

export function storeVersioned<T>(storage: StorageAccess, key: string, version: number, state: T) {
  try {
    storage.setItem(key, JSON.stringify({ version, state }));
  } catch {
    // Keep the current trip in memory if persistence is unavailable.
  }
}
