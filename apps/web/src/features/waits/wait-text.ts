import type { RouteWait } from '@akl-delays/shared';

// An extra wait under a minute is inside what rounding and a late report can make.
export const MIN_EXCESS_SECONDS = 60;
export const MAX_ROWS = 5;

function minutes(seconds: number): number {
  return Math.round(seconds / 60);
}

// The routes with the most extra wait, worst first. The API sends them in that order.
export function longestWaits(routes: readonly RouteWait[]): RouteWait[] {
  return routes.filter((route) => route.excessSeconds >= MIN_EXCESS_SECONDS).slice(0, MAX_ROWS);
}

export function waitText(wait: RouteWait): string {
  return `Average wait ${minutes(wait.waitSeconds)} min. The timetable gives ${minutes(wait.scheduledWaitSeconds)} min.`;
}

export function extraText(wait: RouteWait): string {
  return `${minutes(wait.excessSeconds)} min extra`;
}

export function gapText(wait: RouteWait): string {
  const cancelled = wait.cancelled === 0 ? '' : `, ${wait.cancelled} cancelled`;
  return `Longest gap ${minutes(wait.longestGapSeconds)} min, between ${wait.services} services${cancelled}.`;
}
