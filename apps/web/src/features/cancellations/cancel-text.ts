import type { CancelledStop, Cancellation } from '@akl-delays/shared';

// Stops in a row that wait for the same next service.
export interface StopRun {
  from: string;
  to: string;
  count: number;
  // In whole minutes. null when no later service comes.
  shortest: number | null;
  longest: number | null;
  // False when the next service has not reported, so its time is the timetable's.
  live: boolean;
}

function minutes(seconds: number): number {
  return Math.round(seconds / 60);
}

function stopName({ stop }: CancelledStop): string {
  return stop.name ?? stop.stopId;
}

// The stops of a cancelled service, joined where the same service comes next.
export function stopRuns(stops: readonly CancelledStop[]): StopRun[] {
  const runs: StopRun[] = [];
  let tripId: string | null | undefined;
  for (const stop of stops) {
    const wait = stop.waitSeconds === null ? null : minutes(stop.waitSeconds);
    const last = runs.at(-1);
    if (last !== undefined && tripId === (stop.next?.tripId ?? null)) {
      last.to = stopName(stop);
      last.count += 1;
      if (wait !== null && last.shortest !== null && last.longest !== null) {
        last.shortest = Math.min(last.shortest, wait);
        last.longest = Math.max(last.longest, wait);
      }
      continue;
    }
    tripId = stop.next?.tripId ?? null;
    runs.push({
      from: stopName(stop),
      to: stopName(stop),
      count: 1,
      shortest: wait,
      longest: wait,
      live: stop.next !== null && stop.next.expectedAt !== null,
    });
  }
  return runs;
}

export function placeText(run: StopRun): string {
  return run.count === 1 ? run.from : `${run.from} to ${run.to}, ${run.count} stops`;
}

export function nextText(run: StopRun): string {
  if (run.shortest === null || run.longest === null) return 'No later service that day.';
  const wait =
    run.shortest === run.longest ? `${run.longest}` : `${run.shortest} to ${run.longest}`;
  const source = run.live ? '' : ' That is its timetable time. It has not reported yet.';
  return `The next one comes ${wait} min after this one was due.${source}`;
}

// The worst of it, for the end of the row.
export function impactText(cancellation: Cancellation): string {
  if (cancellation.stranded > 0) {
    const stops = cancellation.stranded === 1 ? '1 stop' : `${cancellation.stranded} stops`;
    return `Nothing later at ${stops}`;
  }
  return `Up to ${minutes(cancellation.longestWaitSeconds ?? 0)} min wait`;
}

export function countText(listed: number, total: number): string {
  const services = total === 1 ? 'service' : 'services';
  return `${listed} of ${total} cancelled ${services} still leave riders waiting.`;
}
