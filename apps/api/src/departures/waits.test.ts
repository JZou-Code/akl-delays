import type { DelayStatus, ServiceDelay } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { parseTimetable } from '../gtfs/timetable.ts';
import type { TripPosition } from '../store/index.ts';
import { averageWait, routeWaits } from './waits.ts';

// Route 70 leaves every 10 minutes from 08:00. Route 300 leaves every 30 minutes.
function stopTimes(tripId: string, startMinute: number): string[] {
  const clock = (minute: number) =>
    `${String(8 + Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00`;
  return ['a', 'b', 'c'].map(
    (stopId, index) =>
      `${tripId},${clock(startMinute + index * 5)},${clock(startMinute + index * 5)},${stopId},${index + 1}`,
  );
}

const timetable = parseTimetable({
  trips: [
    'route_id,service_id,trip_id,trip_headsign,direction_id',
    ...[1, 2, 3, 4, 5].map((n) => `70-1,Weekday-1,t${n},Britomart to Botany,0`),
    ...[1, 2, 3].map((n) => `70-1,Weekday-1,back${n},Botany to Britomart,1`),
    ...[1, 2, 3].map((n) => `300-1,Weekday-1,slow${n},Albany to Wellsford,0`),
  ].join('\n'),
  calendar: [
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
    'Weekday-1,1,1,1,1,1,0,0,20261112,20270207',
  ].join('\n'),
  calendarDates: 'service_id,date,exception_type\n',
  stopTimes: [
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
    ...[1, 2, 3, 4, 5].flatMap((n) => stopTimes(`t${n}`, (n - 1) * 10)),
    ...[1, 2, 3].flatMap((n) => stopTimes(`back${n}`, (n - 1) * 10)),
    ...[1, 2, 3].flatMap((n) => stopTimes(`slow${n}`, (n - 1) * 30)),
  ].join('\n'),
});

// Monday 30 November 2026. Auckland is 13 hours ahead of UTC, so 08:00 there is 19:00 UTC the day before.
const EIGHT = Date.UTC(2026, 10, 29, 19);
const now = new Date(EIGHT + 45 * 60_000);

function service(tripId: string, delaySeconds: number, status: DelayStatus = 'on_time') {
  const running: ServiceDelay = {
    tripId,
    routeId: tripId.startsWith('slow') ? '300-1' : '70-1',
    routeName: null,
    mode: 'bus',
    delaySeconds,
    status,
    stopId: null,
    stopName: null,
    vehicleId: null,
    updatedAt: null,
  };
  return running;
}

// Every trip is put at its first stop, which it was due at on its start minute.
function position(tripId: string): TripPosition {
  const n = Number(tripId.at(-1));
  const every = tripId.startsWith('slow') ? 30 : 10;
  return {
    tripId,
    stopSequence: 1,
    scheduledAt: new Date(EIGHT + (n - 1) * every * 60_000).toISOString(),
  };
}

function waits(services: ServiceDelay[]) {
  return routeWaits({
    timetable,
    services,
    positions: services
      .filter((each) => each.status !== 'cancelled')
      .map((s) => position(s.tripId)),
    route: (routeId) => ({ name: routeId.split('-')[0] ?? null, mode: 'bus' }),
    now,
  });
}

describe('averageWait', () => {
  it('is half the gap when the gaps are even', () => {
    expect(averageWait([600, 600])).toBe(300);
  });

  it('counts a long gap for more, because more riders arrive in it', () => {
    // 2 and 18 minutes: 2/20 of riders wait 1 minute and 18/20 wait 9.
    expect(averageWait([120, 1080])).toBe(492);
  });

  it('is null with no gaps', () => {
    expect(averageWait([])).toBeNull();
    expect(averageWait([0, 0])).toBeNull();
  });
});

describe('routeWaits', () => {
  it('gives no extra wait when the services keep the timetable gaps', () => {
    expect(waits([service('t1', 0), service('t2', 0), service('t3', 0)])).toEqual([
      {
        routeId: '70-1',
        routeName: '70',
        mode: 'bus',
        headsign: 'Britomart to Botany',
        waitSeconds: 300,
        scheduledWaitSeconds: 300,
        excessSeconds: 0,
        longestGapSeconds: 600,
        services: 3,
        cancelled: 0,
      },
    ]);
  });

  it('gives no extra wait when every service is late by the same amount', () => {
    const [wait] = waits([service('t1', 420), service('t2', 420), service('t3', 420)]);

    expect(wait).toMatchObject({ waitSeconds: 300, excessSeconds: 0 });
  });

  it('gives a longer wait when one late service leaves a long gap and a short one', () => {
    // The second runs 8 minutes late, so the gaps are 18 and 2 minutes.
    const [wait] = waits([service('t1', 0), service('t2', 480), service('t3', 0)]);

    expect(wait).toMatchObject({
      waitSeconds: 492,
      scheduledWaitSeconds: 300,
      excessSeconds: 192,
      longestGapSeconds: 1080,
    });
  });

  it('takes the services in the order they come, when a late one has been passed', () => {
    // The first runs 15 minutes late and comes after the second: they pass at 10, 15 and 20 minutes.
    const [wait] = waits([service('t1', 900), service('t2', 0), service('t3', 0)]);

    expect(wait).toMatchObject({ waitSeconds: 150, longestGapSeconds: 300 });
  });

  it('runs the wait across a cancelled service', () => {
    const [wait] = waits([
      service('t1', 0),
      service('t2', 0, 'cancelled'),
      service('t3', 0),
      service('t4', 0),
    ]);

    // Gaps of 20 and 10 minutes, where the timetable has three of 10.
    expect(wait).toMatchObject({
      waitSeconds: 500,
      scheduledWaitSeconds: 300,
      excessSeconds: 200,
      services: 3,
      cancelled: 1,
    });
  });

  it('measures no gap across a trip that reports nothing', () => {
    const [wait] = waits([service('t1', 0), service('t2', 0), service('t4', 0), service('t5', 0)]);

    // The third is due between them and is not in the feed, so 20 to 30 minutes is not a known gap.
    expect(wait).toMatchObject({ waitSeconds: 300, longestGapSeconds: 600, services: 4 });
  });

  it('leaves a direction out when a silent trip leaves fewer than two gaps', () => {
    expect(waits([service('t1', 0), service('t2', 0), service('t4', 0)])).toEqual([]);
  });

  it('leaves a direction out with fewer than three services running', () => {
    expect(waits([service('t1', 0), service('t2', 0)])).toEqual([]);
  });

  it('leaves out a route the timetable runs less often than every 15 minutes', () => {
    expect(waits([service('slow1', 0), service('slow2', 600), service('slow3', 0)])).toEqual([]);
  });

  it('measures each direction on its own and puts the largest extra wait first', () => {
    const found = waits([
      service('back1', 0),
      service('back2', 0),
      service('back3', 0),
      service('t1', 0),
      service('t2', 480),
      service('t3', 0),
    ]);

    expect(found.map((wait) => [wait.headsign, wait.excessSeconds])).toEqual([
      ['Britomart to Botany', 192],
      ['Botany to Britomart', 0],
    ]);
  });
});
