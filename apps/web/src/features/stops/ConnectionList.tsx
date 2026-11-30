import type { Connection, Departure, OnwardService } from '@akl-delays/shared';
import type { ReactElement } from 'react';
import { destination, formatDelay, formatTime, StatusBadge } from '../../components/index.ts';
import { hasWalk, missedText, spareNote, whereText } from './change-text.ts';

export interface ConnectionListProps {
  connections: readonly Connection[];
  from: string;
  to: string;
}

function name(service: { routeName: string | null; routeId: string }): string {
  return service.routeName ?? service.routeId;
}

function Arrival({ arrival }: { arrival: Departure }): ReactElement {
  return (
    <h4>
      {name(arrival)} to {destination(arrival.headsign)} arrives{' '}
      {formatTime(arrival.expectedAt ?? arrival.scheduledAt)}
      {arrival.live ? (
        <>
          <StatusBadge status={arrival.status} />
          <span className="detail">{formatDelay(arrival.delaySeconds, arrival.status)}</span>
        </>
      ) : (
        <span className="detail">timetable time, not reported yet</span>
      )}
    </h4>
  );
}

function Onward({ onward }: { onward: OnwardService }): ReactElement {
  const { next, missed } = onward;
  const spare = next === null ? null : spareNote(next.spareSeconds);
  return (
    <li>
      <span className="change-service">
        {name(onward)} to {destination(onward.headsign)}
      </span>
      {next === null ? (
        <span className="detail">Nothing to change to in the next three hours.</span>
      ) : (
        <span className="detail">
          Leaves {formatTime(next.expectedAt ?? next.scheduledAt)} {whereText(onward)}
          {next.live ? '.' : ', by the timetable.'}
        </span>
      )}
      {spare !== null && (
        <span className={spare.tight ? 'change-spare change-tight' : 'change-spare'}>
          {spare.text}
        </span>
      )}
      {missed !== null && <span className="detail change-missed">{missedText(missed)}</span>}
    </li>
  );
}

export function ConnectionList({ connections, from, to }: ConnectionListProps): ReactElement {
  if (connections.length === 0) {
    return (
      <p className="notice">
        No service on a route starting with {from} is due to arrive here in the next hour and a
        half.
      </p>
    );
  }
  return (
    <>
      <ol className="changes">
        {connections.map(({ arrival, onward }) => (
          <li key={`${arrival.tripId} ${arrival.scheduledAt}`}>
            <Arrival arrival={arrival} />
            {onward.length === 0 ? (
              <p className="detail">
                No service on a route starting with {to} leaves from here or from a stop nearby.
              </p>
            ) : (
              <ul>
                {onward.map((each) => (
                  <Onward key={`${each.routeId} ${each.headsign ?? ''}`} onward={each} />
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      {hasWalk(connections) && (
        <p className="detail">
          Walks are estimated from the straight line between stops. Allow longer for a road crossing
          or stairs.
        </p>
      )}
    </>
  );
}
