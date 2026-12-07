import { describe, expect, it } from 'vitest';
import { isOutOfDate, outOfDateText } from './timetable-text.ts';

describe('isOutOfDate', () => {
  it('is true when more than one running service in twenty is not in the timetable', () => {
    expect(isOutOfDate({ services: 604, missing: 68 })).toBe(true);
    expect(isOutOfDate({ services: 600, missing: 31 })).toBe(true);
  });

  it('is false for the few extra services of a normal day', () => {
    expect(isOutOfDate({ services: 600, missing: 30 })).toBe(false);
    expect(isOutOfDate({ services: 600, missing: 0 })).toBe(false);
  });

  it('is false when only a handful are missing, whatever the share', () => {
    expect(isOutOfDate({ services: 12, missing: 9 })).toBe(false);
    expect(isOutOfDate({ services: 12, missing: 10 })).toBe(true);
  });

  it('is false with nothing to go on', () => {
    expect(isOutOfDate(null)).toBe(false);
    expect(isOutOfDate(undefined)).toBe(false);
  });
});

describe('outOfDateText', () => {
  it('gives the count and what is left out', () => {
    expect(outOfDateText({ services: 604, missing: 68 })).toBe(
      'The timetable on the server is out of date. 68 of 604 running services are not in it. Stop departures, route lines, average waits and cancellations leave those services out.',
    );
  });
});
