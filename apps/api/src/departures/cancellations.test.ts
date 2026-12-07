import type { DelayStatus, ServiceDelay } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { parseTimetable } from '../gtfs/timetable.ts';
import type { TripPosition } from '../store/index.ts';
import { cancellationsNow } from './cancellations.ts';

// Route 70 leaves stop a every 10 minutes from 08:00, calls at b 5 minutes later and ends at c.
// The trips the other way call at the same stops at the same minutes.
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
    ...[1, 2, 3, 4, 5].map((n) => `70-1,Weekday-1,back${n},Botany to Britomart,1`),
    '70-1,Saturday-1,sat1,Britomart to Botany,0',
    'EAST-1,Weekday-1,train1,Manukau 1 To Swanson 1,0',
    'EAST-1,Weekday-1,train2,Manukau 2 To Swanson 1,0',
  ].join('\n'),
  calendar: [
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
    'Weekday-1,1,1,1,1,1,0,0,20261112,20270207',
    'Saturday-1,0,0,0,0,0,1,0,20261112,20270207',
  ].join('\n'),
  calendarDates: 'service_id,date,exception_type\n',
  stopTimes: [
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
    ...[1, 2, 3, 4, 5].flatMap((n) => stopTimes(`t${n}`, (n - 1) * 10)),
    ...[1, 2, 3, 4, 5].flatMap((n) => stopTimes(`back${n}`, (n - 1) * 10)),
    ...stopTimes('sat1', 12),
    // The second train leaves from the other platform of the first station.
    'train1,08:00:00,08:00:00,p1,1',
    'train1,08:10:00,08:10:00,q,2',
    'train1,08:20:00,08:20:00,r,3',
    'train2,08:15:00,08:15:00,p2,1',
    'train2,08:25:00,08:25:00,q,2',
    'train2,08:35:00,08:35:00,r,3',
  ].join('\n'),
});

// Monday 30 November 2026. Auckland is 13 hours ahead of UTC, so 08:00 there is 19:00 UTC the day before.
const EIGHT = Date.UTC(2026, 10, 29, 19);
const at = (minute: number) => new Date(EIGHT + minute * 60_000).toISOString();

function service(tripId: string, status: DelayStatus, delaySeconds = 0): ServiceDelay {
  return {
    tripId,
    routeId: '70-1',
    routeName: null,
    mode: 'bus',
    delaySeconds,
    status,
    stopId: null,
    stopName: null,
    vehicleId: null,
    updatedAt: null,
  };
}

interface Options {
  minute?: number;
  positions?: TripPosition[];
  finishedTripIds?: string[];
}

function cancellations(services: ServiceDelay[], options: Options = {}) {
  return cancellationsNow({
    timetable,
    services,
    positions: options.positions ?? [],
    finishedTripIds: options.finishedTripIds ?? [],
    route: () => ({ name: '70', mode: 'bus' }),
    stop: (stopId) => ({
      code: null,
      name: `Stop ${stopId}`,
      parentId: stopId.startsWith('p') ? 'station-p' : null,
    }),
    now: new Date(EIGHT + (options.minute ?? 12) * 60_000),
  });
}

describe('cancellationsNow', () => {
  it('gives the next service the same way at each stop, and how long after it comes', () => {
    expect(cancellations([service('t2', 'cancelled')])).toEqual([
      {
        tripId: 't2',
        routeId: '70-1',
        routeName: '70',
        mode: 'bus',
        headsign: 'Britomart to Botany',
        startsAt: at(10),
        longestWaitSeconds: 600,
        stranded: 0,
        stops: [
          {
            stop: { stopId: 'a', code: null, name: 'Stop a' },
            scheduledAt: at(10),
            next: { tripId: 't3', scheduledAt: at(20), expectedAt: null },
            waitSeconds: 600,
          },
          {
            stop: { stopId: 'b', code: null, name: 'Stop b' },
            scheduledAt: at(15),
            next: { tripId: 't3', scheduledAt: at(25), expectedAt: null },
            waitSeconds: 600,
          },
        ],
      },
    ]);
  });

  it('uses the expected time of a next service that runs late', () => {
    const [found] = cancellations([service('t2', 'cancelled'), service('t3', 'late', 300)]);

    expect(found?.stops[0]).toMatchObject({
      next: { tripId: 't3', scheduledAt: at(20), expectedAt: at(25) },
      waitSeconds: 900,
    });
  });

  it('counts a late service from before that has not reached the stop yet', () => {
    // The first runs 12 minutes late and reported at a at 08:12, so it reaches b at 08:17.
    const [found] = cancellations([service('t2', 'cancelled'), service('t1', 'very_late', 720)], {
      minute: 13,
      positions: [{ tripId: 't1', stopSequence: 1, scheduledAt: at(0) }],
    });

    expect(found?.stops).toEqual([
      {
        stop: { stopId: 'b', code: null, name: 'Stop b' },
        scheduledAt: at(15),
        next: { tripId: 't1', scheduledAt: at(5), expectedAt: at(17) },
        waitSeconds: 120,
      },
    ]);
  });

  it('leaves out a stop a running service has called at since the cancelled one was due', () => {
    // The third has reported at b early, at 08:21. It left a at 08:16, so nobody there still waits.
    const [found] = cancellations([service('t2', 'cancelled'), service('t3', 'early', -240)], {
      minute: 22,
      positions: [{ tripId: 't3', stopSequence: 2, scheduledAt: at(25) }],
    });

    expect(found).toBeUndefined();
  });

  it('keeps a stop the running service has not reached', () => {
    const [found] = cancellations([service('t2', 'cancelled'), service('t3', 'on_time')], {
      minute: 22,
      positions: [{ tripId: 't3', stopSequence: 1, scheduledAt: at(20) }],
    });

    expect(found?.stops.map((stop) => [stop.stop.stopId, stop.waitSeconds])).toEqual([['b', 600]]);
  });

  it('counts the calls of a service that is over', () => {
    // The third is over by 08:27. It was due at b at 08:25, so nobody there still waits.
    expect(
      cancellations([service('t2', 'cancelled')], { minute: 27, finishedTripIds: ['t3'] }),
    ).toEqual([]);
  });

  it('passes over a next service that is cancelled or over', () => {
    const [found] = cancellations([service('t2', 'cancelled'), service('t3', 'cancelled')], {
      finishedTripIds: ['t4'],
    });

    expect(found?.tripId).toBe('t2');
    expect(found?.stops[0]).toMatchObject({ next: { tripId: 't5' }, waitSeconds: 1800 });
  });

  it('says so when the route has no later service that day', () => {
    const [found] = cancellations([service('t5', 'cancelled')]);

    expect(found).toMatchObject({ longestWaitSeconds: null, stranded: 2 });
    expect(found?.stops.map((stop) => [stop.next, stop.waitSeconds])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it('leaves out a stop where the next service has already come', () => {
    // At 08:22 the 08:20 has been at a. It is due at b at 08:25.
    const [found] = cancellations([service('t2', 'cancelled')], { minute: 22 });

    expect(found?.stops.map((stop) => stop.stop.stopId)).toEqual(['b']);
  });

  it('leaves out a cancelled service once nobody is waiting because of it', () => {
    expect(cancellations([service('t2', 'cancelled')], { minute: 26 })).toEqual([]);
  });

  it('leaves out a cancelled service that starts more than three hours from now', () => {
    expect(cancellations([service('t2', 'cancelled')], { minute: -180 })).toEqual([]);
    expect(cancellations([service('t2', 'cancelled')], { minute: -170 })).toHaveLength(1);
  });

  it('leaves out a trip the timetable does not have, and services that are running', () => {
    expect(cancellations([service('gone', 'cancelled'), service('t3', 'late')])).toEqual([]);
  });

  it('puts stops with no later service first, then the longest wait', () => {
    const found = cancellations([
      service('t1', 'cancelled'),
      service('t2', 'cancelled'),
      service('t4', 'cancelled'),
      service('t5', 'cancelled'),
    ]);

    // The first and second both wait for the third, the first for longer. The last two have nothing after them.
    expect(found.map((each) => [each.tripId, each.stranded, each.longestWaitSeconds])).toEqual([
      ['t4', 2, null],
      ['t5', 2, null],
      ['t1', 0, 1200],
      ['t2', 0, 600],
    ]);
  });

  it('counts a train that leaves from another platform of the same station', () => {
    const [found] = cancellations([{ ...service('train1', 'cancelled'), routeId: 'EAST-1' }], {
      minute: 5,
    });

    expect(
      found?.stops.map((stop) => [stop.stop.stopId, stop.next?.tripId, stop.waitSeconds]),
    ).toEqual([
      ['p1', 'train2', 900],
      ['q', 'train2', 900],
    ]);
  });
});
