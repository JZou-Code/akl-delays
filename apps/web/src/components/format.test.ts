import { describe, expect, it } from 'vitest';
import {
  formatAge,
  formatClock,
  formatDelay,
  formatTime,
  formatWait,
  modeLabel,
  statusLabel,
} from './format.ts';

describe('modeLabel', () => {
  it.each([
    ['bus', 'Bus'],
    ['train', 'Train'],
    ['ferry', 'Ferry'],
    [null, 'Unknown'],
  ] as const)('names %s as %s', (mode, label) => {
    expect(modeLabel(mode)).toBe(label);
  });
});

describe('statusLabel', () => {
  it.each([
    ['early', 'Early'],
    ['on_time', 'On time'],
    ['late', 'Late'],
    ['very_late', 'Very late'],
    ['cancelled', 'Cancelled'],
    ['unknown', 'No data'],
  ] as const)('names %s as %s', (status, label) => {
    expect(statusLabel(status)).toBe(label);
  });
});

describe('formatDelay', () => {
  it.each([
    [720, 'late', '12 min late'],
    [1080, 'very_late', '18 min late'],
    [-120, 'early', '2 min early'],
    [0, 'on_time', 'on time'],
    [29, 'on_time', 'on time'],
    [-29, 'on_time', 'on time'],
    [240, 'on_time', '4 min late'],
    [90, 'on_time', '1 min late'],
    [299, 'on_time', '4 min late'],
    [301, 'late', '5 min late'],
    [-59, 'on_time', 'on time'],
    [-61, 'early', '1 min early'],
    [null, 'unknown', 'no data'],
    [null, 'cancelled', 'cancelled'],
    [600, 'cancelled', 'cancelled'],
  ] as const)('says %s seconds with status %s as %s', (seconds, status, text) => {
    expect(formatDelay(seconds, status)).toBe(text);
  });
});

describe('formatClock', () => {
  it('gives the time of day in the time zone it is given', () => {
    expect(formatClock('2026-11-19T19:00:00.000Z', 'en-NZ', 'Pacific/Auckland')).toBe('8:00:00 am');
  });

  it('follows the locale', () => {
    expect(formatClock('2026-11-19T19:00:00.000Z', 'en-GB', 'Pacific/Auckland')).toBe('08:00:00');
  });
});

describe('formatAge', () => {
  const at = '2026-11-19T19:00:05.000Z';
  const later = (seconds: number) => new Date(Date.parse(at) + seconds * 1000);

  it.each([
    [0, 'just now'],
    [0.9, 'just now'],
    [1, '1 second ago'],
    [12, '12 seconds ago'],
    [59, '59 seconds ago'],
    [60, '1 min ago'],
    [3599, '59 min ago'],
    [3600, '1 hour ago'],
    [7300, '2 hours ago'],
  ])('says %s seconds as %s', (seconds, text) => {
    expect(formatAge(at, later(seconds))).toBe(text);
  });

  it('says just now when the clock is behind the time given', () => {
    expect(formatAge(at, later(-30))).toBe('just now');
  });
});

describe('formatTime', () => {
  it('gives hours and minutes in the given time zone', () => {
    expect(formatTime('2026-11-19T19:05:40.000Z', 'en-GB', 'Pacific/Auckland')).toBe('08:05');
  });
});

describe('formatWait', () => {
  const now = new Date('2026-11-19T19:00:00.000Z');

  it.each([
    ['2026-11-19T19:04:00.000Z', 'in 4 min'],
    ['2026-11-19T19:00:40.000Z', 'in 1 min'],
    ['2026-11-19T19:00:20.000Z', 'due'],
    ['2026-11-19T18:55:00.000Z', 'due'],
    ['2026-11-19T19:59:00.000Z', 'in 59 min'],
    ['2026-11-19T20:01:00.000Z', 'in 1 h 1 min'],
    ['2026-11-19T21:33:00.000Z', 'in 2 h 33 min'],
  ])('says %s as %s', (iso, text) => {
    expect(formatWait(iso, now)).toBe(text);
  });
});
