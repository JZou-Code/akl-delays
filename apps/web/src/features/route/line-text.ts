import type { RouteLine } from '@akl-delays/shared';
import { destination, formatDelay } from '../../components/index.ts';

function stopName(line: RouteLine, stopIndex: number): string {
  const stop = line.stops[stopIndex];
  return stop?.name ?? stop?.stopId ?? 'an unknown stop';
}

// One service on the line in words, for the dot's tooltip.
export function serviceText(line: RouteLine, index: number): string {
  const service = line.services[index];
  if (service === undefined) return '';
  return `${stopName(line, service.stopIndex)}: ${formatDelay(service.delaySeconds, service.status)}`;
}

// The whole line in words, front service first, for a reader who cannot see the drawing.
export function lineText(line: RouteLine): string {
  const count = line.services.length === 1 ? '1 service' : `${line.services.length} services`;
  const each = line.services.map((_, index) => `${serviceText(line, index)}.`);
  return [`${count} to ${destination(line.headsign)}, the one furthest along first.`, ...each].join(
    ' ',
  );
}

// How far along the line a stop is, from 0 to 100, by the timetable's minutes.
export function stopPercent(line: RouteLine, stopIndex: number): number {
  const total = line.stops.at(-1)?.minutes ?? 0;
  const minutes = line.stops[stopIndex]?.minutes ?? 0;
  return total <= 0 ? 0 : Math.min(100, Math.max(0, (minutes / total) * 100));
}

// Services at one stop are drawn one above the other. This gives each its level, 0 at the bottom.
export function levels(line: RouteLine): number[] {
  const atStop = new Map<number, number>();
  return line.services.map(({ stopIndex }) => {
    const level = atStop.get(stopIndex) ?? 0;
    atStop.set(stopIndex, level + 1);
    return level;
  });
}
