import type { Waits } from '@akl-delays/shared';
import { useCallback } from 'react';
import { getWaits, useFetch } from '../../api/index.ts';
import { usePolling, type Polling } from '../../hooks/index.ts';

export function useWaits(): Polling<Waits> {
  const fetch = useFetch();
  const load = useCallback((signal: AbortSignal) => getWaits({ fetch, signal }), [fetch]);
  return usePolling(load);
}
