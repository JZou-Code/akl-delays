import type { RouteLine } from '@akl-delays/shared';
import { describe, expect, it } from 'vitest';
import { levels, lineText, serviceText, stopPercent } from './line-text.ts';

const line: RouteLine = {
  headsign: 'Botany To Britomart Via Panmure',
  stops: [
    { stopId: 'a', name: 'Botany', minutes: 0 },
    { stopId: 'b', name: 'Panmure', minutes: 15 },
    { stopId: 'c', name: null, minutes: 45 },
    { stopId: 'd', name: 'Britomart', minutes: 60 },
  ],
  services: [
    { tripId: 't3', stopIndex: 2, delaySeconds: 0, status: 'on_time' },
    { tripId: 't2', stopIndex: 1, delaySeconds: 420, status: 'late' },
    { tripId: 't1', stopIndex: 1, delaySeconds: -120, status: 'early' },
  ],
};

describe('serviceText', () => {
  it('names the stop and how late the service runs', () => {
    expect(serviceText(line, 1)).toBe('Panmure: 7 min late');
  });

  it('names a stop with no name by its id', () => {
    expect(serviceText(line, 0)).toBe('c: on time');
  });
});

describe('lineText', () => {
  it('says how many services, where they go and where each one is', () => {
    expect(lineText(line)).toBe(
      '3 services to Britomart Via Panmure, the one furthest along first. c: on time. Panmure: 7 min late. Panmure: 2 min early.',
    );
  });

  it('counts one service as one', () => {
    expect(lineText({ ...line, services: line.services.slice(0, 1) })).toContain('1 service to');
  });
});

describe('stopPercent', () => {
  it('places a stop by its timetable minutes', () => {
    expect([0, 1, 2, 3].map((index) => stopPercent(line, index))).toEqual([0, 25, 75, 100]);
  });

  it('gives 0 for a line with no length', () => {
    expect(stopPercent({ ...line, stops: [{ stopId: 'a', name: 'Botany', minutes: 0 }] }, 0)).toBe(
      0,
    );
  });
});

describe('levels', () => {
  it('puts a second service at one stop above the first', () => {
    expect(levels(line)).toEqual([0, 0, 1]);
  });
});
