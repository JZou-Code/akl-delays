import type { OnwardService } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { hasWalk, missedText, spareNote, whereText } from './change-text.ts';

const onward: OnwardService = {
  routeId: '82-1',
  routeName: '82',
  headsign: 'Panmure To Milford',
  stop: { stopId: 's2', code: '1002', name: 'Stop B Panmure Station' },
  walkSeconds: 70,
  sameStation: true,
  next: null,
  missed: null,
};

describe('spareNote', () => {
  it('gives the minutes to spare, rounded down', () => {
    expect(spareNote(299)).toEqual({ tight: false, text: '4 min to spare' });
    expect(spareNote(120)).toEqual({ tight: false, text: '2 min to spare' });
  });

  it('calls it tight under two minutes', () => {
    expect(spareNote(119)).toEqual({ tight: true, text: 'Tight: 1 min to spare' });
    expect(spareNote(40)).toEqual({ tight: true, text: 'Tight: under a minute to spare' });
  });

  it('writes an hour or more in hours and minutes', () => {
    expect(spareNote(3900).text).toBe('1 h 5 min to spare');
  });
});

describe('whereText', () => {
  it('says this stop when there is no walk', () => {
    expect(whereText({ ...onward, walkSeconds: 0 })).toBe('from this stop');
  });

  it('names the other stop and the walk, at least one minute', () => {
    expect(whereText(onward)).toBe('from Stop B Panmure Station, about 1 min walk');
    expect(whereText({ ...onward, walkSeconds: 9 })).toBe(
      'from Stop B Panmure Station, about 1 min walk',
    );
    expect(whereText({ ...onward, walkSeconds: 160 })).toBe(
      'from Stop B Panmure Station, about 3 min walk',
    );
  });

  it('names a stop with no name by its number', () => {
    expect(whereText({ ...onward, stop: { ...onward.stop, name: null } })).toBe(
      'from stop 1002, about 1 min walk',
    );
  });
});

describe('missedText', () => {
  const missed = { scheduledAt: '2026-11-29T20:15:00.000Z', cancelled: false };

  it('says the planned service leaves too soon', () => {
    expect(missedText(missed, 'en-NZ', 'Pacific/Auckland')).toBe(
      'The 9:15 am the timetable connects with leaves before you get there.',
    );
  });

  it('says the planned service is cancelled', () => {
    expect(missedText({ ...missed, cancelled: true }, 'en-NZ', 'Pacific/Auckland')).toBe(
      'The 9:15 am the timetable connects with is cancelled.',
    );
  });
});

describe('a stop outside the station', () => {
  it('is called a stop nearby', () => {
    expect(whereText({ ...onward, sameStation: false })).toBe(
      'from Stop B Panmure Station, a stop nearby, about 1 min walk',
    );
  });

  it('counts as a walk, and the stop itself does not', () => {
    const arrival = {} as never;
    expect(hasWalk([{ arrival, onward: [onward] }])).toBe(true);
    expect(hasWalk([{ arrival, onward: [{ ...onward, walkSeconds: 0 }] }])).toBe(false);
  });
});
