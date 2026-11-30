import type { Departure, StopSummary } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { connectionsFor, MAX_ARRIVALS, type BoardingStop } from './connections.ts';

const HERE: StopSummary = { stopId: 'here', code: '1001', name: 'Panmure Station' };
const ACROSS: StopSummary = { stopId: 'across', code: '1002', name: 'Stop B Panmure Station' };

// A time on 30 November 2026, written as minutes past 9 am in Auckland.
function at(minutes: number): string {
  return new Date(Date.parse('2026-11-29T20:00:00.000Z') + minutes * 60_000).toISOString();
}

function service(tripId: string, scheduled: number, lateMinutes: number | null = 0): Departure {
  return {
    tripId,
    routeId: tripId.startsWith('in') ? '70-1' : '82-1',
    routeName: tripId.startsWith('in') ? '70' : '82',
    mode: 'bus',
    headsign: tripId.startsWith('in') ? 'Botany To Britomart' : 'Panmure To Milford',
    scheduledAt: at(scheduled),
    expectedAt: lateMinutes === null ? null : at(scheduled + lateMinutes),
    delaySeconds: lateMinutes === null ? null : lateMinutes * 60,
    status: lateMinutes === null ? 'unknown' : 'on_time',
    live: lateMinutes !== null,
    gapSeconds: null,
    scheduledGapSeconds: null,
    cancelledInGap: 0,
  };
}

function boarding(departures: Departure[], stop = HERE, walkSeconds = 0): BoardingStop {
  return { stop, walkSeconds, sameStation: walkSeconds === 0, departures };
}

function onward(arrivals: Departure[], stops: BoardingStop[], usePlanned = true) {
  return connectionsFor({ arrivals, boarding: stops, usePlanned })[0]?.onward ?? [];
}

describe('connectionsFor', () => {
  it('gives the first onward service that leaves after the rider arrives, with the time to spare', () => {
    const [found] = onward(
      [service('in', 10)],
      [boarding([service('out1', 5), service('out2', 15)])],
    );

    expect(found).toMatchObject({
      routeName: '82',
      headsign: 'Panmure To Milford',
      stop: HERE,
      walkSeconds: 0,
      next: { tripId: 'out2', scheduledAt: at(15), spareSeconds: 300, live: true },
      missed: null,
    });
  });

  it('says the planned service is missed when the arrival runs late past it', () => {
    // The timetable has the 9:10 arrival meet the 9:15. Seven minutes late, it meets the 9:35.
    const [found] = onward(
      [service('in', 10, 7)],
      [boarding([service('out1', 15), service('out2', 35)])],
    );

    expect(found?.next).toMatchObject({ tripId: 'out2', spareSeconds: 18 * 60 });
    expect(found?.missed).toEqual({ scheduledAt: at(15), cancelled: false });
  });

  it('keeps the planned service when it runs late too', () => {
    const [found] = onward(
      [service('in', 10, 7)],
      [boarding([service('out1', 15, 4), service('out2', 35)])],
    );

    expect(found?.next).toMatchObject({ tripId: 'out1', spareSeconds: 120 });
    expect(found?.missed).toBeNull();
  });

  it('does not call the planned service missed when an earlier one runs late and can be caught', () => {
    // The 9:05 runs seven minutes late, so the 9:10 arrival catches it. The planned 9:15 still runs.
    const [found] = onward(
      [service('in', 10)],
      [boarding([service('out1', 5, 7), service('out2', 15)])],
    );

    expect(found?.next).toMatchObject({ tripId: 'out1', spareSeconds: 120 });
    expect(found?.missed).toBeNull();
  });

  it('says the planned service is cancelled and gives the one after', () => {
    const cancelled: Departure = { ...service('out1', 15, null), status: 'cancelled', live: true };
    const [found] = onward([service('in', 10)], [boarding([cancelled, service('out2', 35)])]);

    expect(found?.next).toMatchObject({ tripId: 'out2' });
    expect(found?.missed).toEqual({ scheduledAt: at(15), cancelled: true });
  });

  it('takes the walk to another stop off the time to spare', () => {
    const [found] = onward(
      [service('in', 10)],
      [boarding([service('out1', 12), service('out2', 20)], ACROSS, 180)],
    );

    expect(found).toMatchObject({ stop: ACROSS, walkSeconds: 180, sameStation: false });
    expect(found?.next).toMatchObject({ tripId: 'out2', spareSeconds: 420 });
  });

  it('boards a service at the stop that leaves the most time when it calls at two', () => {
    // The 82 calls across the road at 9:11 and here at 9:13. Only here can be reached in time.
    const [found] = onward(
      [service('in', 10)],
      [boarding([service('out1', 11)], ACROSS, 120), boarding([service('out1', 13)])],
    );

    expect(found).toMatchObject({ stop: HERE, next: { tripId: 'out1', spareSeconds: 180 } });
  });

  it('counts a service with no live time at its timetable time', () => {
    const [found] = onward([service('in', 10, null)], [boarding([service('out1', 14, null)])]);

    expect(found?.next).toMatchObject({ expectedAt: null, live: false, spareSeconds: 240 });
  });

  it('gives no next service when every one listed leaves too soon', () => {
    const [found] = onward([service('in', 10, 9)], [boarding([service('out1', 15)])]);

    expect(found?.next).toBeNull();
    expect(found?.missed).toEqual({ scheduledAt: at(15), cancelled: false });
  });

  it('does not say what was planned for a recording', () => {
    const [found] = onward(
      [service('in', 10, 7)],
      [boarding([service('out1', 15), service('out2', 35)])],
      false,
    );

    expect(found?.missed).toBeNull();
  });

  it('says nothing about a route with nothing to board and nothing lost', () => {
    expect(onward([service('in', 10)], [boarding([service('out1', 5)])])).toEqual([]);
  });

  it('gives one onward service for each route and destination, soonest first', () => {
    const north: Departure = { ...service('out9', 12), headsign: 'Panmure To Takapuna' };
    const found = onward([service('in', 10)], [boarding([service('out1', 20), north])]);

    expect(found.map((each) => each.headsign)).toEqual([
      'Panmure To Takapuna',
      'Panmure To Milford',
    ]);
  });

  it('leaves out the service the rider arrived on', () => {
    expect(onward([service('in', 10)], [boarding([service('in', 10)])])).toEqual([]);
  });

  it('skips a cancelled arrival and stops at three arrivals', () => {
    const cancelled: Departure = { ...service('in0', 5), status: 'cancelled' };
    const arrivals = [cancelled, ...[10, 20, 30, 40].map((m) => service(`in${m}`, m))];

    const found = connectionsFor({ arrivals, boarding: [], usePlanned: true });

    expect(found.map((each) => each.arrival.tripId)).toEqual(['in10', 'in20', 'in30']);
    expect(found).toHaveLength(MAX_ARRIVALS);
  });
});
