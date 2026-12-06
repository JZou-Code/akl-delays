import type { RouteWait } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { extraText, gapText, longestWaits, waitText } from './wait-text.ts';

const wait: RouteWait = {
  routeId: '70-205',
  routeName: '70',
  mode: 'bus',
  headsign: 'Britomart To Botany Via Panmure',
  waitSeconds: 492,
  scheduledWaitSeconds: 300,
  excessSeconds: 192,
  longestGapSeconds: 1080,
  services: 3,
  cancelled: 0,
};

describe('longestWaits', () => {
  it('keeps the routes with a minute or more of extra wait', () => {
    const routes = [wait, { ...wait, excessSeconds: 60 }, { ...wait, excessSeconds: 59 }];

    expect(longestWaits(routes).map((route) => route.excessSeconds)).toEqual([192, 60]);
  });

  it('keeps the first five', () => {
    expect(longestWaits(Array.from({ length: 8 }, () => wait))).toHaveLength(5);
  });
});

describe('the text of a row', () => {
  it('gives the average wait next to the timetable wait, in whole minutes', () => {
    expect(waitText(wait)).toBe('Average wait 8 min. The timetable gives 5 min.');
  });

  it('gives the extra wait', () => {
    expect(extraText(wait)).toBe('3 min extra');
  });

  it('gives the longest gap and how many services it was measured between', () => {
    expect(gapText(wait)).toBe('Longest gap 18 min, between 3 services.');
    expect(gapText({ ...wait, cancelled: 1 })).toBe(
      'Longest gap 18 min, between 3 services, 1 cancelled.',
    );
  });
});
