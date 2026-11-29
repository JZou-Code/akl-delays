import type { LineService, RouteLine, ServiceDelay } from '@akl-delays/shared';
import type { Timetable, TimetableTrip } from '../gtfs/index.ts';
import type { TripPosition } from '../store/index.ts';

export interface RouteLinesInput {
  routeId: string;
  timetable: Timetable;
  services: readonly ServiceDelay[];
  positions: readonly TripPosition[];
  stopName: (stopId: string) => string | null;
}

interface Placed {
  service: ServiceDelay;
  trip: TimetableTrip;
  // The place in the trip's own stop list of the stop it last reported at.
  index: number;
}

// Where a service sits on the line. A short run shares the line of the longest trip, found by stop id.
function indexOnLine({ trip, index }: Placed, line: TimetableTrip): number {
  const stopId = trip.stopIds[index];
  if (line.stopIds[index] === stopId) return index;
  return stopId === undefined ? -1 : line.stopIds.indexOf(stopId);
}

// One line for each direction that has a service running, with the services at the stops they last reported at.
export function routeLines(input: RouteLinesInput): RouteLine[] {
  const { routeId, timetable, stopName } = input;
  const positions = new Map(input.positions.map((position) => [position.tripId, position]));
  const groups = new Map<string, Placed[]>();

  for (const service of input.services) {
    if (service.routeId !== routeId || service.status === 'cancelled') continue;
    const trip = timetable.trip(service.tripId);
    const position = positions.get(service.tripId);
    if (trip === undefined || position === undefined) continue;
    const index = trip.sequences.indexOf(position.stopSequence);
    if (index === -1) continue;
    // Trips that run the same way share a line, whatever their headsigns say.
    const key = trip.directionId ?? trip.headsign ?? '';
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [{ service, trip, index }]);
    else group.push({ service, trip, index });
  }

  return [...groups.values()]
    .map((group): RouteLine => {
      // Some trips stop short or start part way. The longest one is taken as the line.
      const line = group.reduce(
        (longest, { trip }) => (trip.stopIds.length > longest.stopIds.length ? trip : longest),
        group[0]!.trip,
      );
      const start = line.seconds[0] ?? 0;
      const services = group
        .flatMap((placed): LineService[] => {
          const stopIndex = indexOnLine(placed, line);
          if (stopIndex === -1) return [];
          const { tripId, delaySeconds, status } = placed.service;
          return [{ tripId, stopIndex, delaySeconds, status }];
        })
        .sort((a, b) => b.stopIndex - a.stopIndex);
      return {
        headsign: line.headsign,
        stops: line.stopIds.map((stopId, index) => ({
          stopId,
          name: stopName(stopId),
          minutes: Math.round(((line.seconds[index] ?? start) - start) / 60),
        })),
        services,
      };
    })
    .sort((a, b) => (a.headsign ?? '').localeCompare(b.headsign ?? ''));
}
