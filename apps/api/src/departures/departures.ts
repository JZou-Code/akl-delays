import type { Departure, Mode, ServiceDelay } from '@akl-delays/shared';
import {
  aucklandDate,
  nextDate,
  previousDate,
  serviceDayStart,
  type Timetable,
  type TimetableTrip,
} from '../gtfs/index.ts';
import type { TripPosition } from '../store/index.ts';
import { placeKey } from './place.ts';

export const DEFAULT_WINDOW_MINUTES = 180;
export const DEFAULT_DEPARTURES = 20;
// A trip with no live data stays on the list this long after its scheduled time.
const SCHEDULED_GRACE_SECONDS = 60;

export interface DeparturesInput {
  stopId: string;
  timetable: Timetable;
  services: readonly ServiceDelay[];
  positions: readonly TripPosition[];
  // Trips the feed says are over. They are not listed, even when the timetable puts them later.
  finishedTripIds: readonly string[];
  route: (routeId: string) => { name: string | null; mode: Mode | null } | undefined;
  now: Date;
  // The start of a route name. Empty or missing means every route.
  routePrefix?: string | undefined;
  // False for a recording: its clock is moved to now, so the timetable's own times do not fit it.
  includeScheduled: boolean;
  // True lists the services a rider can get off at the stop, not the ones a rider can board.
  arriving?: boolean;
  windowMinutes?: number;
  limit?: number;
}

interface Timed {
  at: number;
  departure: Departure;
}

function iso(seconds: number): string {
  return new Date(seconds * 1000).toISOString();
}

// The times from the calendar: the trip's service days that put this stop inside the window.
function calendarTimes(
  trip: TimetableTrip,
  index: number,
  timetable: Timetable,
  dates: readonly string[],
): number[] {
  return dates
    .filter((date) => timetable.activeServices(date).has(trip.serviceId))
    .map((date) => serviceDayStart(date) + trip.seconds[index]!);
}

function scheduledSeconds({ departure }: Timed): number {
  return Date.parse(departure.scheduledAt) / 1000;
}

// Fills in the gap from the service before, for services of one route going to one place.
function setGaps(found: readonly Timed[]): void {
  const groups = new Map<string, Timed[]>();
  for (const timed of found) {
    const key = `${timed.departure.routeId} ${placeKey(timed.departure.headsign)}`;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [timed]);
    else group.push(timed);
  }
  for (const group of groups.values()) {
    const cancelled = group
      .filter(({ departure }) => departure.status === 'cancelled')
      .map(scheduledSeconds);
    // A cancelled service does not come, so the wait runs on to the next one that does.
    const coming = group
      .filter(({ departure }) => departure.status !== 'cancelled')
      .sort((a, b) => a.at - b.at);
    coming.forEach((timed, index) => {
      const before = coming[index - 1];
      if (before === undefined) return;
      // A late service can be passed, so the two are not always in timetable order.
      const from = Math.min(scheduledSeconds(before), scheduledSeconds(timed));
      const to = Math.max(scheduledSeconds(before), scheduledSeconds(timed));
      timed.departure.gapSeconds = timed.at - before.at;
      timed.departure.scheduledGapSeconds = to - from;
      timed.departure.cancelledInGap = cancelled.filter((at) => at > from && at < to).length;
    });
  }
}

export function departuresAt(input: DeparturesInput): Departure[] {
  const { stopId, timetable, now, includeScheduled } = input;
  const nowSeconds = now.getTime() / 1000;
  const latest = nowSeconds + (input.windowMinutes ?? DEFAULT_WINDOW_MINUTES) * 60;
  const prefix = input.routePrefix?.trim().toLowerCase() ?? '';
  const live = new Map(input.services.map((service) => [service.tripId, service]));
  const positions = new Map(input.positions.map((position) => [position.tripId, position]));
  const finished = new Set(input.finishedTripIds);
  const today = aucklandDate(now);
  // Yesterday's service day can run past midnight, and the window can reach into tomorrow's.
  const dates = [previousDate(today), today, nextDate(today)];
  const found: Timed[] = [];

  for (const trip of timetable.tripsAt(stopId)) {
    if (finished.has(trip.tripId)) continue;
    const route = input.route(trip.routeId);
    const routeName = route?.name ?? null;
    if (prefix !== '' && !(routeName ?? trip.routeId).toLowerCase().startsWith(prefix)) continue;
    const service = live.get(trip.tripId);
    const base = {
      tripId: trip.tripId,
      routeId: trip.routeId,
      routeName,
      mode: route?.mode ?? null,
      headsign: trip.headsign,
    };

    // Nobody can board a trip at its last stop, and nobody can get off one at its first.
    const skipped = input.arriving === true ? 0 : trip.stopIds.length - 1;
    trip.stopIds.forEach((id, index) => {
      if (id !== stopId || index === skipped) return;

      const position = positions.get(trip.tripId);
      const reached = position === undefined ? -1 : trip.sequences.indexOf(position.stopSequence);
      const running = service !== undefined && service.status !== 'cancelled';

      if (running && position !== undefined && reached !== -1) {
        // The trip has reported at this stop or a later one, so it has passed.
        if (index <= reached) return;
        // The timetable gives the gap from the stop the trip reported at to this one.
        const scheduled =
          Date.parse(position.scheduledAt) / 1000 + trip.seconds[index]! - trip.seconds[reached]!;
        // The delay carries on to later stops, as GTFS Realtime says to read it.
        const expected = scheduled + (service.delaySeconds ?? 0);
        if (expected > latest) return;
        found.push({
          at: expected,
          departure: {
            ...base,
            scheduledAt: iso(scheduled),
            expectedAt: iso(expected),
            delaySeconds: service.delaySeconds,
            status: service.status,
            live: true,
            gapSeconds: null,
            scheduledGapSeconds: null,
            cancelledInGap: 0,
          },
        });
        return;
      }

      if (!includeScheduled) return;
      // The feed does not say where the trip is, so its times come from the calendar.
      const delay = running ? service.delaySeconds : null;
      for (const scheduled of calendarTimes(trip, index, timetable, dates)) {
        const due = scheduled + (delay ?? 0);
        if (due < nowSeconds - SCHEDULED_GRACE_SECONDS || due > latest) continue;
        found.push({
          at: due,
          departure: {
            ...base,
            scheduledAt: iso(scheduled),
            expectedAt: delay === null ? null : iso(due),
            delaySeconds: delay,
            status: service === undefined ? 'unknown' : service.status,
            live: service !== undefined,
            gapSeconds: null,
            scheduledGapSeconds: null,
            cancelledInGap: 0,
          },
        });
      }
    });
  }

  // With scheduled trips off, the list has holes, so a gap between two of its rows means nothing.
  if (includeScheduled) setGaps(found);
  return found
    .sort((a, b) => a.at - b.at)
    .slice(0, input.limit ?? DEFAULT_DEPARTURES)
    .map(({ departure }) => departure);
}
