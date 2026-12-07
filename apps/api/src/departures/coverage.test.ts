import type { ServiceDelay } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { parseTimetable } from '../gtfs/timetable.ts';
import { timetableCoverage } from './coverage.ts';

const timetable = parseTimetable({
  trips: ['route_id,service_id,trip_id', '70-1,Weekday-1,t1', '70-1,Weekday-1,t2'].join('\n'),
  calendar:
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n',
  calendarDates: 'service_id,date,exception_type\n',
  stopTimes: 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n',
});

function service(tripId: string, routeId = '70-1'): ServiceDelay {
  return {
    tripId,
    routeId,
    routeName: null,
    mode: 'bus',
    delaySeconds: 0,
    status: 'on_time',
    stopId: null,
    stopName: null,
    vehicleId: null,
    updatedAt: null,
  };
}

function coverage(services: ServiceDelay[]) {
  return timetableCoverage({
    timetable,
    services,
    expected: (routeId) => !routeId.startsWith('S'),
  });
}

describe('timetableCoverage', () => {
  it('counts the trips in the feed that the timetable does not have', () => {
    expect(coverage([service('t1'), service('t2'), service('new1'), service('new2')])).toEqual({
      services: 4,
      missing: 2,
    });
  });

  it('leaves out routes the timetable never has', () => {
    expect(coverage([service('t1'), service('school1', 'S050-1')])).toEqual({
      services: 1,
      missing: 0,
    });
  });

  it('counts nothing with no services', () => {
    expect(coverage([])).toEqual({ services: 0, missing: 0 });
  });
});
