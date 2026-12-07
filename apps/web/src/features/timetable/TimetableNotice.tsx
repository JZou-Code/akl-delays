import type { ReactElement } from 'react';
import { useCallback } from 'react';
import { getHealth, useFetch } from '../../api/index.ts';
import { usePolling } from '../../hooks/index.ts';
import { isOutOfDate, outOfDateText } from './timetable-text.ts';

// Says so on every page when the feed has moved on to a timetable the server does not have.
export function TimetableNotice(): ReactElement | null {
  const fetch = useFetch();
  const load = useCallback((signal: AbortSignal) => getHealth({ fetch, signal }), [fetch]);
  const coverage = usePolling(load).data?.timetableCoverage;
  if (coverage === null || coverage === undefined || !isOutOfDate(coverage)) return null;
  return (
    <div className="banner" role="status">
      <p>{outOfDateText(coverage)}</p>
    </div>
  );
}
