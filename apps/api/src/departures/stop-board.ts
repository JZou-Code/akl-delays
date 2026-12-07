import type {
  Cancellation,
  Connection,
  Departure,
  RouteLine,
  RouteWait,
  StopSummary,
  TimetableCoverage,
} from '@akl-delays/shared';
import { schoolRoute, type Gtfs } from '../gtfs/index.ts';
import type { Snapshot } from '../store/index.ts';
import { cancellationsNow } from './cancellations.ts';
import { connectionsFor } from './connections.ts';
import { timetableCoverage } from './coverage.ts';
import { departuresAt, type DeparturesInput } from './departures.ts';
import { nearbyStops } from './nearby.ts';
import { routeLines } from './route-lines.ts';
import { searchStops } from './stops.ts';
import { routeWaits } from './waits.ts';

export interface StopBoardOptions {
  gtfs: Gtfs;
  now: () => Date;
  // False for a recording: its clock is moved to now, so the timetable's own times do not fit it.
  includeScheduled: boolean;
}

// A change is looked for among the services arriving in the next hour and a half.
const ARRIVAL_WINDOW_MINUTES = 90;
const ONWARD_LIMIT = 60;

export interface ConnectionsQuery {
  // The start of the name of the route the rider arrives on, and of the one they change to.
  from: string;
  to: string;
}

export interface DeparturesQuery {
  routePrefix?: string | undefined;
  limit?: number | undefined;
}

// Stop search, departures, connections and route lines over one loaded timetable.
export interface StopBoard {
  search(text: string, limit?: number): StopSummary[];
  // undefined for a stop that no trip in the timetable calls at.
  stop(stopId: string): StopSummary | undefined;
  departures(stopId: string, snapshot: Snapshot, query?: DeparturesQuery): Departure[];
  connections(stopId: string, snapshot: Snapshot, query: ConnectionsQuery): Connection[];
  lines(routeId: string, snapshot: Snapshot): RouteLine[];
  // Empty for a recording: its trips do not sit in today's timetable.
  waits(snapshot: Snapshot): RouteWait[];
  // Empty for a recording, for the same reason.
  cancellations(snapshot: Snapshot): Cancellation[];
  // null for a recording: it is not checked against today's timetable.
  coverage(snapshot: Snapshot): TimetableCoverage | null;
}

// null when the GTFS folder has no timetable.
export function createStopBoard({
  gtfs,
  now,
  includeScheduled,
}: StopBoardOptions): StopBoard | null {
  const { timetable } = gtfs;
  if (timetable === null) return null;
  const hasTrips = (stopId: string) => timetable.tripsAt(stopId).length > 0;
  const stops: StopSummary[] = gtfs
    .stops()
    .map(({ stopId, code, name }) => ({ stopId, code, name }));
  const served = gtfs.stops().filter((stop) => hasTrips(stop.stopId));
  const summary = (stopId: string): StopSummary => {
    const stop = gtfs.stop(stopId);
    return { stopId, code: stop?.code ?? null, name: stop?.name ?? null };
  };
  const due = (snapshot: Snapshot, rest: Partial<DeparturesInput> & { stopId: string }) =>
    departuresAt({
      timetable,
      services: snapshot.services,
      positions: snapshot.positions,
      finishedTripIds: snapshot.finishedTripIds,
      route: (routeId) => gtfs.route(routeId),
      now: now(),
      includeScheduled,
      ...rest,
    });
  return {
    search: (text, limit) => searchStops({ stops, hasTrips, text, limit }),
    stop: (stopId) => {
      const stop = gtfs.stop(stopId);
      if (stop === undefined || !hasTrips(stopId)) return undefined;
      return { stopId, code: stop.code, name: stop.name };
    },
    departures: (stopId, snapshot, query = {}) =>
      due(snapshot, {
        stopId,
        routePrefix: query.routePrefix,
        ...(query.limit === undefined ? {} : { limit: query.limit }),
      }),
    connections: (stopId, snapshot, { from, to }) => {
      const here = gtfs.stop(stopId);
      if (here === undefined) return [];
      return connectionsFor({
        arrivals: due(snapshot, {
          stopId,
          routePrefix: from,
          arriving: true,
          windowMinutes: ARRIVAL_WINDOW_MINUTES,
        }),
        boarding: nearbyStops(here, served).map((near) => ({
          stop: summary(near.stopId),
          walkSeconds: near.walkSeconds,
          sameStation: near.sameStation,
          departures: due(snapshot, { stopId: near.stopId, routePrefix: to, limit: ONWARD_LIMIT }),
        })),
        usePlanned: includeScheduled,
      });
    },
    lines: (routeId, snapshot) =>
      routeLines({
        routeId,
        timetable,
        services: snapshot.services,
        positions: snapshot.positions,
        stopName: (stopId) => gtfs.stop(stopId)?.name ?? null,
      }),
    waits: (snapshot) =>
      includeScheduled
        ? routeWaits({
            timetable,
            services: snapshot.services,
            positions: snapshot.positions,
            route: (routeId) => gtfs.route(routeId),
            now: now(),
          })
        : [],
    cancellations: (snapshot) =>
      includeScheduled
        ? cancellationsNow({
            timetable,
            services: snapshot.services,
            positions: snapshot.positions,
            finishedTripIds: snapshot.finishedTripIds,
            route: (routeId) => gtfs.route(routeId),
            stop: (stopId) => gtfs.stop(stopId),
            now: now(),
          })
        : [],
    coverage: (snapshot) =>
      includeScheduled
        ? timetableCoverage({
            timetable,
            services: snapshot.services,
            expected: (routeId) => schoolRoute(routeId) === undefined,
          })
        : null,
  };
}
