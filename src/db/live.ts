/**
 * Minimal reactivity for DB reads. Every write goes through a repo function that calls
 * `notifyDataChanged()`, and `useDbQuery` re-runs its (synchronous) query when that happens.
 * Simpler and more predictable than per-table change listeners, and the data set is small.
 */
import { useMemo } from 'react';
import { create } from 'zustand';

const useDataVersion = create<{ version: number }>(() => ({ version: 0 }));

const listeners = new Set<() => void>();

/**
 * Call after every committed write. `kind: 'settings'` refreshes the UI without counting as a
 * change to the user's data (so the backup reminder isn't triggered by, say, recording a backup).
 */
export function notifyDataChanged(kind: 'data' | 'settings' = 'data') {
  useDataVersion.setState((s) => ({ version: s.version + 1 }));
  if (kind === 'data') for (const l of listeners) l();
}

/** Called after every committed change to user data (used by the backup reminder). */
export function onDataChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Re-runs `query` whenever data changes or `key` changes (typically the profile id the query
 * reads). The query must only depend on `key` and the database.
 */
export function useDbQuery<T>(query: () => T, key?: string | number | null): T {
  const version = useDataVersion((s) => s.version);
  // `query` is a new closure every render; `version` and `key` are what it actually depends on.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => query(), [version, key]);
}
