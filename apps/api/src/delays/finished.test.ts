import { describe, expect, it } from 'vitest';
import { hasFinished } from './finished.ts';

const lastSequence = (tripId: string) => (tripId === 'known' ? 12 : undefined);

describe('hasFinished', () => {
  it('is true for a trip at its last stop', () => {
    expect(hasFinished({ tripId: 'known', cancelled: false, stopSequence: 12 }, lastSequence)).toBe(
      true,
    );
  });

  it('is false for a trip that has stops left', () => {
    expect(hasFinished({ tripId: 'known', cancelled: false, stopSequence: 11 }, lastSequence)).toBe(
      false,
    );
  });

  it('is false for a trip that does not say where it is', () => {
    expect(
      hasFinished({ tripId: 'known', cancelled: false, stopSequence: null }, lastSequence),
    ).toBe(false);
  });

  it('is false for a trip the timetable does not hold', () => {
    expect(hasFinished({ tripId: 'other', cancelled: false, stopSequence: 99 }, lastSequence)).toBe(
      false,
    );
  });

  it('is false for a cancelled trip, which the board still has to show', () => {
    expect(hasFinished({ tripId: 'known', cancelled: true, stopSequence: 12 }, lastSequence)).toBe(
      false,
    );
  });
});
