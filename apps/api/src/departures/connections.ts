import type { Connection, Departure, OnwardService, StopSummary } from '@akl-delays/shared';
import { placeKey } from './place.ts';

export const MAX_ARRIVALS = 3;
export const MAX_ONWARD = 6;

// A stop the rider can board at, with the services due there and the walk from where they got off.
export interface BoardingStop {
  stop: StopSummary;
  walkSeconds: number;
  sameStation: boolean;
  departures: readonly Departure[];
}

export interface ConnectionsInput {
  arrivals: readonly Departure[];
  boarding: readonly BoardingStop[];
  // False for a recording: its list has no timetable trips, so it cannot say what the timetable had planned.
  usePlanned: boolean;
}

interface Option {
  departure: Departure;
  stop: StopSummary;
  walkSeconds: number;
  sameStation: boolean;
}

function seconds(iso: string): number {
  return Date.parse(iso) / 1000;
}

function expected(departure: Departure): number {
  return seconds(departure.expectedAt ?? departure.scheduledAt);
}

// One trip can call at two stops near the rider. This keeps the stop that leaves the most time.
function bestStops(options: readonly Option[], spare: (option: Option) => number): Option[] {
  const best = new Map<string, Option>();
  for (const option of options) {
    const held = best.get(option.departure.tripId);
    if (held === undefined || spare(option) > spare(held))
      best.set(option.departure.tripId, option);
  }
  return [...best.values()];
}

function onwardFor(arrival: Departure, options: readonly Option[], usePlanned: boolean) {
  const arrives = expected(arrival);
  const spare = (option: Option) => expected(option.departure) - arrives - option.walkSeconds;
  const plannedSpare = (option: Option) =>
    seconds(option.departure.scheduledAt) - seconds(arrival.scheduledAt) - option.walkSeconds;

  const next = bestStops(
    options.filter(({ departure }) => departure.status !== 'cancelled'),
    spare,
  )
    .filter((option) => spare(option) >= 0)
    .sort((a, b) => expected(a.departure) - expected(b.departure))[0];
  // What the timetable has the rider change to, whether or not it still runs.
  const planned = bestStops(options, plannedSpare)
    .filter((option) => plannedSpare(option) >= 0)
    .sort((a, b) => seconds(a.departure.scheduledAt) - seconds(b.departure.scheduledAt))[0];
  // It is lost when it is cancelled or leaves before the rider gets there. An earlier service running late is a gain.
  const lost =
    usePlanned &&
    planned !== undefined &&
    (planned.departure.status === 'cancelled' || spare(planned) < 0);

  // With nothing to board and nothing lost, there is nothing to say about this route.
  const shown = next ?? (lost ? planned : undefined);
  if (shown === undefined) return null;
  const onward: OnwardService = {
    routeId: shown.departure.routeId,
    routeName: shown.departure.routeName,
    headsign: shown.departure.headsign,
    stop: shown.stop,
    walkSeconds: shown.walkSeconds,
    sameStation: shown.sameStation,
    next:
      next === undefined
        ? null
        : {
            tripId: next.departure.tripId,
            scheduledAt: next.departure.scheduledAt,
            expectedAt: next.departure.expectedAt,
            live: next.departure.live,
            spareSeconds: Math.round(spare(next)),
          },
    missed:
      lost && planned !== undefined
        ? {
            scheduledAt: planned.departure.scheduledAt,
            cancelled: planned.departure.status === 'cancelled',
          }
        : null,
  };
  return { onward, leaves: next === undefined ? Infinity : expected(next.departure) };
}

// For each arriving service, the first service of each onward route and destination that can be caught.
export function connectionsFor(input: ConnectionsInput): Connection[] {
  const options: Option[] = input.boarding.flatMap(
    ({ stop, walkSeconds, sameStation, departures }) =>
      departures.map((departure) => ({ departure, stop, walkSeconds, sameStation })),
  );
  return input.arrivals
    .filter((arrival) => arrival.status !== 'cancelled')
    .slice(0, MAX_ARRIVALS)
    .map((arrival) => {
      const groups = new Map<string, Option[]>();
      for (const option of options) {
        // Staying on the same service is not a change.
        if (option.departure.tripId === arrival.tripId) continue;
        const key = `${option.departure.routeId} ${placeKey(option.departure.headsign)}`;
        const group = groups.get(key);
        if (group === undefined) groups.set(key, [option]);
        else group.push(option);
      }
      const onward = [...groups.values()]
        .flatMap((group) => onwardFor(arrival, group, input.usePlanned) ?? [])
        .sort((a, b) => a.leaves - b.leaves)
        .slice(0, MAX_ONWARD)
        .map((found) => found.onward);
      return { arrival, onward };
    });
}
