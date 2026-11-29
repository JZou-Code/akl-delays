import type { StopConnections } from '@akl-delays/shared';
import { useCallback } from 'react';
import { getConnections, useFetch } from '../../api/index.ts';
import { usePolling, type Polling } from '../../hooks/index.ts';

export function useConnections(stopId: string, from: string, to: string): Polling<StopConnections> {
  const fetch = useFetch();
  const load = useCallback(
    (signal: AbortSignal) => getConnections(stopId, from, to, { fetch, signal }),
    [fetch, stopId, from, to],
  );
  return usePolling(load, { keepLastData: true });
}
