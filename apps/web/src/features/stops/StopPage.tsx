import type { StopDepartures } from '@akl-delays/shared';
import { useCallback, type ReactElement } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { isNotFound } from '../../api/index.ts';
import { LoadNotice, SearchBox } from '../../components/index.ts';
import { useNow, type Polling } from '../../hooks/index.ts';
import { ChangeSection } from './ChangeSection.tsx';
import { DepartureTable } from './DepartureTable.tsx';
import { STOPS_PATH } from './paths.ts';
import { useDepartures } from './useDepartures.ts';

const NOW_INTERVAL_MS = 15_000;

function emptyText(route: string): string {
  return route === ''
    ? 'No services are due at this stop in the next three hours.'
    : `No services on a route starting with ${route} are due at this stop in the next three hours.`;
}

function Body({ polling, route }: { polling: Polling<StopDepartures>; route: string }) {
  const now = useNow(NOW_INTERVAL_MS);
  const { data, error, loading } = polling;
  if (data === undefined) return <LoadNotice loading={loading} error={error} />;
  return (
    <>
      {error !== undefined && <LoadNotice loading={false} error={error} />}
      {data.departures.length === 0 ? (
        <p className="notice">{emptyText(route)}</p>
      ) : (
        <DepartureTable departures={data.departures} now={now} />
      )}
      <p className="stop-note">
        Scheduled is the timetable's time. Expected is that time moved by how late or early the
        service is running now. A service that has not reported yet has no expected time. The list
        covers the next three hours.
      </p>
    </>
  );
}

export function StopPage(): ReactElement {
  const { stopId = '' } = useParams();
  const [search, setSearch] = useSearchParams();
  const route = search.get('route') ?? '';
  const from = search.get('from') ?? '';
  const to = search.get('to') ?? '';
  const polling = useDepartures(stopId, route);
  // Each box writes its own part of the URL and leaves the others as they are.
  const setPart = useCallback(
    (key: string, text: string) => {
      setSearch(
        (current) => {
          const next = new URLSearchParams(current);
          if (text === '') next.delete(key);
          else next.set(key, text);
          return next;
        },
        { replace: true },
      );
    },
    [setSearch],
  );
  const onRoute = useCallback((text: string) => setPart('route', text), [setPart]);
  const onFrom = useCallback((text: string) => setPart('from', text), [setPart]);
  const onTo = useCallback((text: string) => setPart('to', text), [setPart]);
  const stop = polling.data?.stop;

  if (isNotFound(polling.error)) {
    return (
      <section className="stop-page">
        <h2>Stop not found</h2>
        <p className="notice">No stop has this id.</p>
        <p>
          <Link to={STOPS_PATH}>Find a stop</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="stop-page">
      <h2>{stop?.name ?? 'Stop'}</h2>
      {stop !== undefined && stop.code !== null && <p className="stop-code">Stop {stop.code}</p>}
      <form
        className="filters"
        aria-label="Filter the services"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <SearchBox label="Route" name="route" value={route} onChange={onRoute} />
      </form>
      <Body polling={polling} route={route} />
      {stop !== undefined && (
        <ChangeSection stopId={stopId} from={from} to={to} onFrom={onFrom} onTo={onTo} />
      )}
      <p>
        <Link to={STOPS_PATH}>Find another stop</Link>
      </p>
    </section>
  );
}
