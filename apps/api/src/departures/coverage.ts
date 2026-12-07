import type { ServiceDelay, TimetableCoverage } from '@akl-delays/shared';
import type { Timetable } from '../gtfs/index.ts';

export interface CoverageInput {
  timetable: Timetable;
  services: readonly ServiceDelay[];
  // False for a route AT never puts in its timetable files, such as a school bus.
  expected: (routeId: string) => boolean;
}

// How many of the trips in the feed the timetable knows. A feed that has moved on to a newer timetable
// names trips the downloaded one does not have.
export function timetableCoverage({
  timetable,
  services,
  expected,
}: CoverageInput): TimetableCoverage {
  let counted = 0;
  let missing = 0;
  for (const service of services) {
    if (!expected(service.routeId)) continue;
    counted += 1;
    if (timetable.trip(service.tripId) === undefined) missing += 1;
  }
  return { services: counted, missing };
}
