import type { Connection, OnwardService } from '@akl-delays/shared';
import { formatTime } from '../../components/index.ts';

// Under two minutes to spare, a change can be lost to one red light.
const TIGHT_SECONDS = 120;

export interface SpareNote {
  tight: boolean;
  text: string;
}

function wholeMinutes(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

// How much time is left once the rider has reached the stop. It is rounded down, so it never promises too much.
export function spareNote(spareSeconds: number): SpareNote {
  if (spareSeconds < 60) return { tight: true, text: 'Tight: under a minute to spare' };
  const text = `${wholeMinutes(spareSeconds)} to spare`;
  return spareSeconds < TIGHT_SECONDS
    ? { tight: true, text: `Tight: ${text}` }
    : { tight: false, text };
}

export function whereText({ stop, walkSeconds, sameStation }: OnwardService): string {
  if (walkSeconds === 0) return 'from this stop';
  const minutes = Math.max(1, Math.round(walkSeconds / 60));
  const name = stop.name ?? `stop ${stop.code ?? stop.stopId}`;
  const place = sameStation ? name : `${name}, a stop nearby`;
  return `from ${place}, about ${minutes} min walk`;
}

// True when any change shown means walking to another stop.
export function hasWalk(connections: readonly Connection[]): boolean {
  return connections.some(({ onward }) => onward.some((each) => each.walkSeconds > 0));
}

// What happened to the service the timetable has the rider change to.
export function missedText(
  missed: NonNullable<OnwardService['missed']>,
  locale?: string,
  timeZone?: string,
): string {
  const time = formatTime(missed.scheduledAt, locale, timeZone);
  return missed.cancelled
    ? `The ${time} the timetable connects with is cancelled.`
    : `The ${time} the timetable connects with leaves before you get there.`;
}
