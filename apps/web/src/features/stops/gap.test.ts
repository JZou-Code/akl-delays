import type { Departure } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { gapNote } from './gap.ts';

function departure(
  gapSeconds: number | null,
  scheduledGapSeconds: number | null,
  cancelledInGap = 0,
): Departure {
  return {
    tripId: 't1',
    routeId: '70-203',
    routeName: '70',
    mode: 'bus',
    headsign: 'Botany To Britomart',
    scheduledAt: '2026-11-19T19:02:00.000Z',
    expectedAt: '2026-11-19T19:07:00.000Z',
    delaySeconds: 300,
    status: 'late',
    live: true,
    gapSeconds,
    scheduledGapSeconds,
    cancelledInGap,
  };
}

describe('gapNote', () => {
  it('says nothing when the gap is close to the timetable', () => {
    expect(gapNote(departure(600, 600))).toBeNull();
    expect(gapNote(departure(840, 600))).toBeNull();
    expect(gapNote(departure(360, 600))).toBeNull();
  });

  it('says nothing when either gap is not known', () => {
    expect(gapNote(departure(null, 600))).toBeNull();
    expect(gapNote(departure(60, null))).toBeNull();
  });

  it('calls two services bunched when they are two minutes apart or less', () => {
    expect(gapNote(departure(120, 600))).toEqual({
      kind: 'bunched',
      text: 'Right behind the 70 before it. The timetable has them 10 min apart.',
    });
  });

  it('does not call them bunched when the timetable has them close together too', () => {
    expect(gapNote(departure(60, 180))).toBeNull();
  });

  it('calls a gap long when it is five minutes over and half as long again', () => {
    expect(gapNote(departure(1560, 600))).toEqual({
      kind: 'long',
      text: '26 min after the 70 before it. The timetable has them 10 min apart.',
    });
  });

  it('does not call a gap long when it is five minutes over but under half as long again', () => {
    expect(gapNote(departure(2100, 1800))).toBeNull();
  });

  it('says so when a cancelled service has left a hole before this one', () => {
    expect(gapNote(departure(1200, 1200, 1))).toEqual({
      kind: 'cancelled',
      text: '20 min after the 70 before it. The one between them is cancelled.',
    });
    expect(gapNote(departure(1800, 1800, 2))?.text).toBe(
      '30 min after the 70 before it. The 2 between them are cancelled.',
    );
  });

  it('writes an hour or more in hours and minutes', () => {
    expect(gapNote(departure(7500, 3600))?.text).toBe(
      '2 h 5 min after the 70 before it. The timetable has them 1 h 0 min apart.',
    );
  });

  it('names a route with no name by its id', () => {
    expect(gapNote({ ...departure(1560, 600), routeName: null })?.text).toContain('the 70-203');
  });
});
