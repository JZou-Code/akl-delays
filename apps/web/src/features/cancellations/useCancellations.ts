import type { Cancellations } from '@akl-delays/shared';
import { useCallback } from 'react';
import { getCancellations, useFetch } from '../../api/index.ts';
import { usePolling, type Polling } from '../../hooks/index.ts';

export function useCancellations(): Polling<Cancellations> {
  const fetch = useFetch();
  const load = useCallback((signal: AbortSignal) => getCancellations({ fetch, signal }), [fetch]);
  return usePolling(load);
}
