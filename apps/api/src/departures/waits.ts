import type { Mode, RouteWait, ServiceDelay } from '@akl-delays/shared';
import {
  aucklandDate,
  nextDate,
  previousDate,
  serviceDayStart,
  type Timetable,
  type TimetableTrip,
} from '../gtfs/index.ts';
import type { TripPosition } from '../store/index.ts';

// A rider turns up without looking at the timetable only when services are this close together.
export const FREQUENT_GAP_SECONDS = 15 * 60;
// Two gaps are the fewest that can be uneven.
export const MIN_GAPS = 2;

export interface WaitsInput {
  timetable: Timetable;
  services: readonly ServiceDelay[];
  positions: readonly TripPosition[];
  route: (routeId: string) => { name: string | null; mode: Mode | null } | undefined;
  now: Date;
}

// The average wait of a rider who arrives at a random moment, over a run of gaps between services.
// A long gap counts twice: more riders arrive in it, and each of them waits longer.
export function averageWait(gaps: readonly number[]): number | null {
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  if (total <= 0) return null;
  return gaps.reduce((sum, gap) => sum + gap * gap, 0) / (2 * total);
}

interface Running {
  service: ServiceDelay;
  trip: TimetableTrip;
  // The place in the trip's stop list of the stop it last reported at, and when it was due there.
  reached: number;
  reachedAt: number;
}

interface Passing {
  kind: 'running' | 'cancelled' | 'unknown';
  scheduled: number;
  expected: number;
}

// The stop most of the running services call at. Gaps are measured as the services pass it.
function sharedStop(running: readonly Running[]): string | undefined {
  const counts = new Map<string, number>();
  for (const { trip } of running) {
    for (const stopId of new Set(trip.stopIds)) counts.set(stopId, (counts.get(stopId) ?? 0) + 1);
  }
  let best: string | undefined;
  // The map keeps the order stops were first met in, so a tie goes to the earliest stop.
  for (const [stopId, count] of counts) {
    if (best === undefined || count > counts.get(best)!) best = stopId;
  }
  return best;
}

function gapsBetween(times: readonly number[]): number[] {
  return times.slice(1).map((time, index) => time - times[index]!);
}

function measure(
  running: readonly Running[],
  others: readonly TimetableTrip[],
  cancelled: ReadonlySet<string>,
  timetable: Timetable,
  dates: readonly string[],
) {
  const stopId = sharedStop(running);
  if (stopId === undefined) return null;
  const passings: Passing[] = [];
  for (const { service, trip, reached, reachedAt } of running) {
    const index = trip.stopIds.indexOf(stopId);
    if (index === -1) continue;
    const scheduled = reachedAt + trip.seconds[index]! - trip.seconds[reached]!;
    // The delay is carried to every stop, as GTFS Realtime says to read it.
    passings.push({
      kind: 'running',
      scheduled,
      expected: scheduled + (service.delaySeconds ?? 0),
    });
  }
  if (passings.length <= MIN_GAPS) return null;
  const first = Math.min(...passings.map((passing) => passing.scheduled));
  const last = Math.max(...passings.map((passing) => passing.scheduled));

  // The timetable's other trips between the first and the last running one.
  for (const trip of others) {
    const index = trip.stopIds.indexOf(stopId);
    if (index === -1) continue;
    for (const date of dates) {
      if (!timetable.activeServices(date).has(trip.serviceId)) continue;
      const scheduled = serviceDayStart(date) + trip.seconds[index]!;
      if (scheduled <= first || scheduled >= last) continue;
      passings.push({
        kind: cancelled.has(trip.tripId) ? 'cancelled' : 'unknown',
        scheduled,
        expected: scheduled,
      });
    }
  }
  passings.sort((a, b) => a.scheduled - b.scheduled);

  const planned: number[] = [];
  const actual: number[] = [];
  let services = 0;
  let cancelledCount = 0;
  let run: Passing[] = [];
  const close = () => {
    // A cancelled trip at the end of a run has no running service after it to wait for.
    while (run.at(-1)?.kind === 'cancelled') run.pop();
    const came = run.filter((passing) => passing.kind === 'running');
    if (came.length >= 2) {
      planned.push(...gapsBetween(run.map((passing) => passing.scheduled)));
      // A late service can be passed, so the order they come in is not always the timetable's.
      actual.push(...gapsBetween(came.map((passing) => passing.expected).sort((a, b) => a - b)));
      services += came.length;
      cancelledCount += run.length - came.length;
    }
    run = [];
  };
  for (const passing of passings) {
    // Nobody knows where a trip that reports nothing is, so no gap is measured across it.
    if (passing.kind === 'unknown') close();
    else if (run.length > 0 || passing.kind === 'running') run.push(passing);
  }
  close();

  if (actual.length < MIN_GAPS) return null;
  const waitSeconds = averageWait(actual);
  const scheduledWaitSeconds = averageWait(planned);
  if (waitSeconds === null || scheduledWaitSeconds === null) return null;
  const meanPlanned = planned.reduce((sum, gap) => sum + gap, 0) / planned.length;
  if (meanPlanned > FREQUENT_GAP_SECONDS) return null;
  return {
    waitSeconds: Math.round(waitSeconds),
    scheduledWaitSeconds: Math.round(scheduledWaitSeconds),
    excessSeconds: Math.round(waitSeconds - scheduledWaitSeconds),
    longestGapSeconds: Math.round(Math.max(...actual)),
    services,
    cancelled: cancelledCount,
  };
}

// For each frequent route and direction, the average wait of a rider who turns up at random, next to the timetable's.
export function routeWaits(input: WaitsInput): RouteWait[] {
  const { timetable } = input;
  const positions = new Map(input.positions.map((position) => [position.tripId, position]));
  const today = aucklandDate(input.now);
  const dates = [previousDate(today), today, nextDate(today)];
  const cancelled = new Set<string>();
  const groups = new Map<string, Running[]>();

  for (const service of input.services) {
    if (service.status === 'cancelled') {
      cancelled.add(service.tripId);
      continue;
    }
    const trip = timetable.trip(service.tripId);
    const position = positions.get(service.tripId);
    if (trip === undefined || position === undefined) continue;
    const reached = trip.sequences.indexOf(position.stopSequence);
    if (reached === -1) continue;
    const key = `${trip.routeId} ${trip.directionId ?? trip.headsign ?? ''}`;
    const running = { service, trip, reached, reachedAt: Date.parse(position.scheduledAt) / 1000 };
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [running]);
    else group.push(running);
  }

  const waits: RouteWait[] = [];
  for (const running of groups.values()) {
    const { routeId, directionId } = running[0]!.trip;
    const known = new Set(running.map(({ trip }) => trip.tripId));
    const others = timetable
      .tripsOf(routeId)
      .filter((trip) => trip.directionId === directionId && !known.has(trip.tripId));
    const measured = measure(running, others, cancelled, timetable, dates);
    if (measured === null) continue;
    // Some trips stop short. The longest one says where the direction goes.
    const line = running.reduce(
      (longest, { trip }) => (trip.stopIds.length > longest.stopIds.length ? trip : longest),
      running[0]!.trip,
    );
    const route = input.route(routeId);
    waits.push({
      routeId,
      routeName: route?.name ?? null,
      mode: route?.mode ?? null,
      headsign: line.headsign,
      ...measured,
    });
  }
  return waits.sort(
    (a, b) => b.excessSeconds - a.excessSeconds || a.routeId.localeCompare(b.routeId),
  );
}
