import type { DelayStatus, ServiceDelay } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { parseTimetable } from '../gtfs/timetable.ts';
import type { TripPosition } from '../store/index.ts';
import { routeLines, type RouteLinesInput } from './route-lines.ts';

const timetable = parseTimetable({
  trips: [
    'route_id,service_id,trip_id,trip_headsign,direction_id',
    '70-1,Weekday-1,in1,Botany to Britomart,1',
    '70-1,Weekday-1,in2,Botany to Britomart,1',
    '70-1,Weekday-1,short,Panmure to Britomart,1',
    '70-1,Weekday-1,out1,Britomart to Botany,0',
    'NX1-1,Weekday-1,nx,Albany to Britomart,1',
  ].join('\n'),
  calendar: [
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
    'Weekday-1,1,1,1,1,1,0,0,20261112,20270207',
  ].join('\n'),
  calendarDates: 'service_id,date,exception_type\n',
  stopTimes: [
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
    'in1,08:00:00,08:00:00,a,1',
    'in1,08:10:00,08:10:00,b,2',
    'in1,08:25:00,08:25:00,c,3',
    'in1,08:40:00,08:40:00,d,4',
    'in2,08:30:00,08:30:00,a,1',
    'in2,08:40:00,08:40:00,b,2',
    'in2,08:55:00,08:55:00,c,3',
    'in2,09:10:00,09:10:00,d,4',
    // A short run that starts at the second stop. Its sequences start again at 1.
    'short,08:50:00,08:50:00,b,1',
    'short,09:05:00,09:05:00,c,2',
    'short,09:20:00,09:20:00,d,3',
    'out1,08:00:00,08:00:00,d,1',
    'out1,08:30:00,08:30:00,a,2',
    'nx,08:05:00,08:05:00,c,1',
    'nx,08:25:00,08:25:00,d,2',
  ].join('\n'),
});

const ROUTE_OF: Record<string, string> = { nx: 'NX1-1' };
const NAMES: Record<string, string> = { a: 'Botany', b: 'Panmure', c: 'Newmarket', d: 'Britomart' };

function service(tripId: string, delaySeconds: number, status: DelayStatus): ServiceDelay {
  return {
    tripId,
    routeId: ROUTE_OF[tripId] ?? '70-1',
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

function at(tripId: string, stopSequence: number): TripPosition {
  return { tripId, stopSequence, scheduledAt: '2026-11-26T19:00:00.000Z' };
}

function lines(overrides: Partial<RouteLinesInput>) {
  return routeLines({
    routeId: '70-1',
    timetable,
    services: [],
    positions: [],
    stopName: (stopId) => NAMES[stopId] ?? null,
    ...overrides,
  });
}

describe('routeLines', () => {
  it('gives the stops of the line with their timetable minutes from the first stop', () => {
    const [line] = lines({ services: [service('in1', 0, 'on_time')], positions: [at('in1', 2)] });

    expect(line?.headsign).toBe('Botany to Britomart');
    expect(line?.stops).toEqual([
      { stopId: 'a', name: 'Botany', minutes: 0 },
      { stopId: 'b', name: 'Panmure', minutes: 10 },
      { stopId: 'c', name: 'Newmarket', minutes: 25 },
      { stopId: 'd', name: 'Britomart', minutes: 40 },
    ]);
  });

  it('puts each service at the stop it last reported at, the one furthest along first', () => {
    const [line] = lines({
      services: [service('in2', 300, 'late'), service('in1', -90, 'early')],
      positions: [at('in2', 1), at('in1', 3)],
    });

    expect(line?.services).toEqual([
      { tripId: 'in1', stopIndex: 2, delaySeconds: -90, status: 'early' },
      { tripId: 'in2', stopIndex: 0, delaySeconds: 300, status: 'late' },
    ]);
  });

  it('gives each direction its own line', () => {
    const found = lines({
      services: [service('in1', 0, 'on_time'), service('out1', 0, 'on_time')],
      positions: [at('in1', 1), at('out1', 1)],
    });

    expect(found.map((line) => line.headsign)).toEqual([
      'Botany to Britomart',
      'Britomart to Botany',
    ]);
  });

  it('falls back to the headsign when the trips file has no direction', () => {
    const plain = parseTimetable({
      trips: [
        'route_id,service_id,trip_id,trip_headsign',
        '70-1,Weekday-1,x,Botany to Britomart',
        '70-1,Weekday-1,y,Britomart to Botany',
      ].join('\n'),
      calendar:
        'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n',
      calendarDates: 'service_id,date,exception_type\n',
      stopTimes: [
        'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
        'x,08:00:00,08:00:00,a,1',
        'x,08:30:00,08:30:00,d,2',
        'y,08:00:00,08:00:00,d,1',
        'y,08:30:00,08:30:00,a,2',
      ].join('\n'),
    });

    const found = lines({
      timetable: plain,
      services: [service('x', 0, 'on_time'), service('y', 0, 'on_time')],
      positions: [at('x', 1), at('y', 1)],
    });

    expect(found).toHaveLength(2);
  });

  it('places a short run with its own headsign on the line of the longest trip, by its stop', () => {
    const [line] = lines({
      services: [service('short', 0, 'on_time'), service('in1', 0, 'on_time')],
      positions: [at('short', 2), at('in1', 1)],
    });

    expect(line?.stops).toHaveLength(4);
    expect(line?.services.map(({ tripId, stopIndex }) => [tripId, stopIndex])).toEqual([
      ['short', 2],
      ['in1', 0],
    ]);
  });

  it('leaves out other routes, cancelled services and services that do not say where they are', () => {
    const found = lines({
      services: [
        service('nx', 0, 'on_time'),
        service('in1', 0, 'cancelled'),
        service('in2', 0, 'on_time'),
        service('gone', 0, 'on_time'),
      ],
      positions: [at('nx', 1), at('in1', 1), at('gone', 1)],
    });

    expect(found).toEqual([]);
  });

  it('leaves out a service whose reported stop is not in its trip', () => {
    expect(lines({ services: [service('in1', 0, 'on_time')], positions: [at('in1', 9)] })).toEqual(
      [],
    );
  });
});
