import type { RouteWait } from '@akl-delays/shared';
import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { isNoDataYet } from '../../api/index.ts';
import { destination, Help, LoadNotice } from '../../components/index.ts';
import { routePath } from '../route/index.ts';
import { useWaits } from './useWaits.ts';
import { extraText, gapText, longestWaits, waitText } from './wait-text.ts';

function Row({ wait }: { wait: RouteWait }): ReactElement {
  return (
    <li>
      <span className="wait-route">
        <Link to={routePath(wait.routeId)}>{wait.routeName ?? wait.routeId}</Link> to{' '}
        {destination(wait.headsign)}
      </span>
      <span className="detail">
        {waitText(wait)} {gapText(wait)}
      </span>
      <span className="wait-extra">{extraText(wait)}</span>
    </li>
  );
}

export function WaitsSection(): ReactElement | null {
  const waits = useWaits();
  // With no timetable or no feed yet there is nothing to measure. The banner says why.
  if (isNoDataYet(waits.error)) return null;
  const rows = waits.data === undefined ? [] : longestWaits(waits.data.routes);
  return (
    <section className="waits">
      <div className="help-row">
        <h2>Longest waits now</h2>
        <Help label="About these waits">
          The average wait of a rider who turns up at a random moment, worked out from the gaps
          between services if each keeps the delay it has now. It is an average over such riders,
          not the wait of any one rider. Only routes the timetable runs every 15 minutes or more
          often are measured.
        </Help>
      </div>
      {waits.data === undefined ? (
        <LoadNotice loading={waits.loading} error={waits.error} />
      ) : rows.length === 0 ? (
        <p className="notice">
          No frequent route has an average wait a minute longer than its timetable gives.
        </p>
      ) : (
        <ol>
          {rows.map((wait) => (
            <Row key={`${wait.routeId} ${wait.headsign ?? ''}`} wait={wait} />
          ))}
        </ol>
      )}
    </section>
  );
}
