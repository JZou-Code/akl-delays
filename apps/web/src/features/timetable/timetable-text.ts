import type { TimetableCoverage } from '@akl-delays/shared';

// A few trips are always missing: extra services put on for the day. This many is a different timetable.
export const MIN_MISSING = 10;
export const MIN_MISSING_SHARE = 0.05;

export function isOutOfDate(coverage: TimetableCoverage | null | undefined): boolean {
  if (coverage === null || coverage === undefined) return false;
  return (
    coverage.missing >= MIN_MISSING && coverage.missing > coverage.services * MIN_MISSING_SHARE
  );
}

export function outOfDateText(coverage: TimetableCoverage): string {
  return `The timetable on the server is out of date. ${coverage.missing} of ${coverage.services} running services are not in it. Stop departures, route lines, average waits and cancellations leave those services out.`;
}
