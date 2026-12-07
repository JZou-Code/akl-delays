import type { CancelledStop, Cancellation } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { countText, impactText, nextText, placeText, stopRuns } from './cancel-text.ts';

function stop(name: string, tripId: string | null, waitSeconds: number | null, live = true) {
  const made: CancelledStop = {
    stop: { stopId: name, code: null, name },
    scheduledAt: '2026-11-29T19:10:00.000Z',
    next:
      tripId === null
        ? null
        : {
            tripId,
            scheduledAt: '2026-11-29T19:20:00.000Z',
            expectedAt: live ? '2026-11-29T19:22:00.000Z' : null,
          },
    waitSeconds,
  };
  return made;
}

const cancellation: Cancellation = {
  tripId: 't2',
  routeId: '70-205',
  routeName: '70',
  mode: 'bus',
  headsign: 'Britomart To Botany Via Panmure',
  startsAt: '2026-11-29T19:10:00.000Z',
  longestWaitSeconds: 1140,
  stranded: 0,
  stops: [],
};

describe('stopRuns', () => {
  it('joins the stops in a row that wait for the same service, with the range of waits', () => {
    const runs = stopRuns([
      stop('A', 't1', 120),
      stop('B', 't3', 600),
      stop('C', 't3', 690),
      stop('D', 't3', 640),
    ]);

    expect(runs).toEqual([
      { from: 'A', to: 'A', count: 1, shortest: 2, longest: 2, live: true },
      { from: 'B', to: 'D', count: 3, shortest: 10, longest: 12, live: true },
    ]);
  });

  it('keeps the stops with no later service as a run of their own', () => {
    const runs = stopRuns([
      stop('A', 't3', 600, false),
      stop('B', null, null),
      stop('C', null, null),
    ]);

    expect(runs).toEqual([
      { from: 'A', to: 'A', count: 1, shortest: 10, longest: 10, live: false },
      { from: 'B', to: 'C', count: 2, shortest: null, longest: null, live: false },
    ]);
  });

  it('uses the stop id when the stop has no name', () => {
    const [run] = stopRuns([
      { ...stop('A', 't3', 600), stop: { stopId: 's1', code: null, name: null } },
    ]);

    expect(run?.from).toBe('s1');
  });
});

describe('the text of a run of stops', () => {
  const run = { from: 'A', to: 'D', count: 4, shortest: 10, longest: 12, live: true };

  it('names one stop, or the first and last with the count', () => {
    expect(placeText({ ...run, to: 'A', count: 1 })).toBe('A');
    expect(placeText(run)).toBe('A to D, 4 stops');
  });

  it('gives the wait, as a range when it differs along the run', () => {
    expect(nextText(run)).toBe('The next one comes 10 to 12 min after this one was due.');
    expect(nextText({ ...run, shortest: 12 })).toBe(
      'The next one comes 12 min after this one was due.',
    );
  });

  it('says when the time of the next one is only the timetable time', () => {
    expect(nextText({ ...run, shortest: 12, live: false })).toBe(
      'The next one comes 12 min after this one was due. That is its timetable time. It has not reported yet.',
    );
  });

  it('says when nothing comes later', () => {
    expect(nextText({ ...run, shortest: null, longest: null })).toBe('No later service that day.');
  });
});

describe('impactText', () => {
  it('gives the longest wait', () => {
    expect(impactText(cancellation)).toBe('Up to 19 min wait');
  });

  it('puts stops with nothing later first', () => {
    expect(impactText({ ...cancellation, stranded: 1 })).toBe('Nothing later at 1 stop');
    expect(impactText({ ...cancellation, stranded: 3 })).toBe('Nothing later at 3 stops');
  });
});

describe('countText', () => {
  it('says how many of the cancelled services are listed', () => {
    expect(countText(7, 13)).toBe('7 of 13 cancelled services still leave riders waiting.');
    expect(countText(0, 1)).toBe('0 of 1 cancelled service still leave riders waiting.');
  });
});
