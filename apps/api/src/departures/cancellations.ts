import type { CancelledStop, Cancellation, Mode, ServiceDelay } from '@akl-delays/shared';
import {
  aucklandDate,
  nextDate,
  previousDate,
  serviceDayStart,
  type Timetable,
  type TimetableTrip,
} from '../gtfs/index.ts';
import type { TripPosition } from '../store/index.ts';

// A cancelled trip is listed once its first stop is this close.
export const CANCELLED_AHEAD_SECONDS = 3 * 3600;

export interface CancellationsInput {
  timetable: Timetable;
  services: readonly ServiceDelay[];
  positions: readonly TripPosition[];
  finishedTripIds: readonly string[];
  route: (routeId: string) => { name: string | null; mode: Mode | null } | undefined;
  stop: (
    stopId: string,
  ) => { code: string | null; name: string | null; parentId?: string | null } | undefined;
  now: Date;
}

interface Call {
  tripId: string;
  scheduled: number;
  // null when the feed has not reported the trip, so only the timetable's time is known.
  expected: number | null;
}

function iso(seconds: number): string {
  return new Date(seconds * 1000).toISOString();
}

function sameWay(a: TimetableTrip, b: TimetableTrip): boolean {
  return a.directionId === null ? a.headsign === b.headsign : a.directionId === b.directionId;
}

// What a cancelled trip leaves behind at each stop it was still due at: the next service of the same route
// going the same way, and how long after the cancelled one it comes.
export function cancellationsNow(input: CancellationsInput): Cancellation[] {
  const { timetable } = input;
  const now = input.now.getTime() / 1000;
  const today = aucklandDate(input.now);
  const dates = [previousDate(today), today, nextDate(today)];
  const live = new Map(input.services.map((service) => [service.tripId, service]));
  const positions = new Map(input.positions.map((position) => [position.tripId, position]));
  const finished = new Set(input.finishedTripIds);
  const found: Cancellation[] = [];

  const stopsLeft = (
    trip: TimetableTrip,
    run: { date: string; start: number },
  ): CancelledStop[] => {
    // Every call the other services of the route make at the stops of the cancelled trip.
    // The platforms of a train station are stops of their own, and the next train can leave from another one.
    // AT files them under one station, so calls are matched by station where a stop has one.
    const station = (stopId: string) => input.stop(stopId)?.parentId ?? stopId;
    const wanted = new Set(trip.stopIds.map(station));
    const calls = new Map<string, Call[]>();
    const add = (stopId: string, call: Call) => {
      const at = calls.get(stopId);
      if (at === undefined) calls.set(stopId, [call]);
      else at.push(call);
    };
    for (const other of timetable.tripsOf(trip.routeId)) {
      if (other.tripId === trip.tripId || !sameWay(trip, other)) continue;
      const over = finished.has(other.tripId);
      const state = live.get(other.tripId);
      if (state?.status === 'cancelled') continue;
      const position = positions.get(other.tripId);
      const reached = position === undefined ? -1 : other.sequences.indexOf(position.stopSequence);
      const calendar = timetable.activeServices(run.date).has(other.serviceId);
      // Nobody can board a trip at its last stop.
      for (let index = 0; index < other.stopIds.length - 1; index += 1) {
        const stopId = station(other.stopIds[index]!);
        if (!wanted.has(stopId)) continue;
        if (state !== undefined && position !== undefined && reached !== -1) {
          // A stop the service has passed is kept: it took the riders who were waiting there.
          const scheduled =
            Date.parse(position.scheduledAt) / 1000 +
            other.seconds[index]! -
            other.seconds[reached]!;
          // The delay is carried to every later stop, as GTFS Realtime says to read it.
          add(stopId, {
            tripId: other.tripId,
            scheduled,
            expected: scheduled + (state.delaySeconds ?? 0),
          });
        } else if (calendar) {
          const scheduled = run.start + other.seconds[index]!;
          // A service that is over has made every call it was going to make.
          if (over && scheduled > now) continue;
          add(stopId, {
            tripId: other.tripId,
            scheduled,
            expected: state === undefined ? null : scheduled + (state.delaySeconds ?? 0),
          });
        }
      }
    }

    const stops: CancelledStop[] = [];
    for (let index = 0; index < trip.stopIds.length - 1; index += 1) {
      const stopId = trip.stopIds[index]!;
      const due = run.start + trip.seconds[index]!;
      // A rider who came for the cancelled service is at the stop from the time it was due.
      let next: Call | undefined;
      for (const call of calls.get(station(stopId)) ?? []) {
        const at = call.expected ?? call.scheduled;
        if (at < due) continue;
        if (next === undefined || at < (next.expected ?? next.scheduled)) next = call;
      }
      const nextAt = next === undefined ? null : (next.expected ?? next.scheduled);
      // Once the next service has come, nobody is still waiting because of this one.
      if ((nextAt ?? due) <= now) continue;
      const place = input.stop(stopId);
      stops.push({
        stop: { stopId, code: place?.code ?? null, name: place?.name ?? null },
        scheduledAt: iso(due),
        next:
          next === undefined
            ? null
            : {
                tripId: next.tripId,
                scheduledAt: iso(next.scheduled),
                expectedAt: next.expected === null ? null : iso(next.expected),
              },
        waitSeconds: nextAt === null ? null : Math.round(nextAt - due),
      });
    }
    return stops;
  };

  for (const service of input.services) {
    if (service.status !== 'cancelled') continue;
    const trip = timetable.trip(service.tripId);
    if (trip === undefined || trip.stopIds.length < 2) continue;
    // The service day is not in what is kept from the feed. The first day that leaves a rider waiting is taken.
    for (const date of dates) {
      if (!timetable.activeServices(date).has(trip.serviceId)) continue;
      const start = serviceDayStart(date);
      if (start + trip.seconds[0]! > now + CANCELLED_AHEAD_SECONDS) continue;
      const stops = stopsLeft(trip, { date, start });
      if (stops.length === 0) continue;
      const waits = stops.flatMap((stop) => (stop.waitSeconds === null ? [] : [stop.waitSeconds]));
      const route = input.route(trip.routeId);
      found.push({
        tripId: trip.tripId,
        routeId: trip.routeId,
        routeName: route?.name ?? null,
        mode: route?.mode ?? null,
        headsign: trip.headsign,
        startsAt: iso(start + trip.seconds[0]!),
        longestWaitSeconds: waits.length === 0 ? null : Math.max(...waits),
        stranded: stops.length - waits.length,
        stops,
      });
      break;
    }
  }

  // A stop with no later service is worse than any wait.
  return found.sort(
    (a, b) =>
      b.stranded - a.stranded ||
      (b.longestWaitSeconds ?? 0) - (a.longestWaitSeconds ?? 0) ||
      a.startsAt.localeCompare(b.startsAt) ||
      a.tripId.localeCompare(b.tripId),
  );
}
