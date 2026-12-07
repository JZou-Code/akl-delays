import type { Departure } from '@akl-delays/shared';
import type { ReactElement } from 'react';
import { Link } from 'react-router';
import {
  destination,
  formatDelay,
  formatTime,
  formatWait,
  Help,
  StatusBadge,
} from '../../components/index.ts';
import { routePath } from '../route/index.ts';
import { gapNote } from './gap.ts';

export interface DepartureTableProps {
  departures: readonly Departure[];
  now: Date;
}

// The time the service is expected when it has reported, the timetable's time when it has not.
function Expected({ departure, now }: { departure: Departure; now: Date }): ReactElement {
  if (departure.status === 'cancelled') return <span className="detail">Not running</span>;
  if (departure.expectedAt === null) {
    return (
      <>
        <span className="detail">No live time</span>
        <span className="detail">{formatWait(departure.scheduledAt, now)}</span>
      </>
    );
  }
  return (
    <>
      {formatTime(departure.expectedAt)}
      <span className="detail">{formatWait(departure.expectedAt, now)}</span>
    </>
  );
}

function Running({ departure }: { departure: Departure }): ReactElement {
  if (!departure.live) return <span className="detail">Not reported yet</span>;
  return (
    <>
      <StatusBadge status={departure.status} />
      {departure.status !== 'cancelled' && (
        <span className="detail">{formatDelay(departure.delaySeconds, departure.status)}</span>
      )}
    </>
  );
}

function Gap({ departure }: { departure: Departure }): ReactElement | null {
  const note = gapNote(departure);
  if (note === null) return null;
  return <span className={`detail gap gap-${note.kind}`}>{note.text}</span>;
}

export function DepartureTable({ departures, now }: DepartureTableProps): ReactElement {
  return (
    <table className="services departures">
      <caption>
        Services due at this stop, soonest first
        <Help label="About the times">
          Scheduled is the timetable's time. Expected is that time moved by how late or early the
          service is running now. A service that has not reported yet has no expected time. The list
          covers the next three hours.
        </Help>
      </caption>
      <thead>
        <tr>
          <th scope="col">Route</th>
          <th scope="col">To</th>
          <th scope="col" className="wide-only">
            Scheduled
          </th>
          <th scope="col">Expected</th>
          <th scope="col">Running</th>
        </tr>
      </thead>
      <tbody>
        {departures.map((departure) => (
          <tr key={`${departure.tripId} ${departure.scheduledAt}`}>
            <th scope="row">
              <Link to={routePath(departure.routeId)}>
                {departure.routeName ?? departure.routeId}
              </Link>
            </th>
            <td className="stop">
              {destination(departure.headsign)}
              <Gap departure={departure} />
            </td>
            <td className="time wide-only">{formatTime(departure.scheduledAt)}</td>
            <td className="time">
              <Expected departure={departure} now={now} />
              {/* A narrow screen has no Scheduled column, so the time goes here. */}
              <span className="detail narrow-only">
                Scheduled {formatTime(departure.scheduledAt)}
              </span>
            </td>
            <td className="running">
              <Running departure={departure} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
