import { describe, expect, it } from 'vitest';
import { nearbyStops } from './nearby.ts';

// One thousandth of a degree of latitude is about 111 metres.
const here = { stopId: 'here', lat: -36.85, lon: 174.76 };
const across = { stopId: 'across', lat: -36.8501, lon: 174.76 };
const corner = { stopId: 'corner', lat: -36.8515, lon: 174.76 };
const far = { stopId: 'far', lat: -36.853, lon: 174.76 };
const unplaced = { stopId: 'unplaced', lat: null, lon: null };

describe('nearbyStops', () => {
  it('gives the stop itself first, with no walk', () => {
    expect(nearbyStops(here, [here])).toEqual([{ stopId: 'here', metres: 0, walkSeconds: 0 }]);
  });

  it('adds the stops within 200 metres, nearest first, with the walk at 1.2 metres a second', () => {
    const found = nearbyStops(here, [far, corner, here, across, unplaced]);

    expect(found.map((stop) => stop.stopId)).toEqual(['here', 'across', 'corner']);
    expect(found[1]).toEqual({ stopId: 'across', metres: 11, walkSeconds: 9 });
    expect(found[2]).toEqual({ stopId: 'corner', metres: 167, walkSeconds: 139 });
  });

  it('gives only the stop itself when it has no place', () => {
    expect(nearbyStops(unplaced, [here, across])).toEqual([
      { stopId: 'unplaced', metres: 0, walkSeconds: 0 },
    ]);
  });
});
