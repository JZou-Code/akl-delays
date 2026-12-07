import type { Cancellation } from '@akl-delays/shared';
import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { destination, formatTime, Help, LoadNotice } from '../../components/index.ts';
import { routePath } from '../route/index.ts';
import { countText, impactText, nextText, placeText, stopRuns } from './cancel-text.ts';
import { useCancellations } from './useCancellations.ts';

function Row({ cancellation }: { cancellation: Cancellation }): ReactElement {
  return (
    <li>
      <span className="cancel-route">
        The {formatTime(cancellation.startsAt)}{' '}
        <Link to={routePath(cancellation.routeId)}>
          {cancellation.routeName ?? cancellation.routeId}
        </Link>{' '}
        to {destination(cancellation.headsign)}
      </span>
      <span className="cancel-impact">{impactText(cancellation)}</span>
      <ul>
        {stopRuns(cancellation.stops).map((run) => (
          <li key={`${run.from} ${run.to}`}>
            <span className="cancel-place">{placeText(run)}</span>
            <span className="detail">{nextText(run)}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}

export function CancellationsPage(): ReactElement {
  const { data, error, loading } = useCancellations();
  return (
    <section className="cancellations">
      <div className="help-row">
        <h2>Who a cancellation leaves waiting</h2>
        <Help label="About this list">
          For each stop a cancelled service was still due at, this gives the next service of the
          same route going the same way, and how long after the cancelled one it comes. A late
          service counts with the delay it has now. Another route that calls at the same stops is
          not counted, so a rider may have a quicker way. A cancelled service is left out once the
          next one has been at all its stops, and when it starts more than three hours from now.
        </Help>
      </div>
      {data === undefined ? (
        <LoadNotice loading={loading} error={error} />
      ) : (
        <>
          {error !== undefined && <LoadNotice loading={false} error={error} />}
          <p className="notice" role="status">
            {data.total === 0
              ? 'No service is cancelled right now.'
              : countText(data.cancellations.length, data.total)}
          </p>
          <ol>
            {data.cancellations.map((cancellation) => (
              <Row key={cancellation.tripId} cancellation={cancellation} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
