import type { Departure } from '@akl-delays/shared';

// Two services this close together are bunched, when the timetable has them at least five minutes apart.
const BUNCHED_SECONDS = 120;
const BUNCHED_MIN_SCHEDULED_SECONDS = 300;
// A gap is long when it is five minutes over the timetable's and half as long again.
const LONG_EXTRA_SECONDS = 300;
const LONG_RATIO = 1.5;

export type GapKind = 'bunched' | 'long' | 'cancelled';

export interface GapNote {
  kind: GapKind;
  text: string;
}

function minutes(seconds: number): string {
  const total = Math.round(seconds / 60);
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)} h ${total % 60} min`;
}

// What to say when a service comes much sooner or much later after the one before than the timetable has it,
// or when a cancelled service has left a hole in front of it.
export function gapNote(departure: Departure): GapNote | null {
  const { gapSeconds, scheduledGapSeconds, cancelledInGap } = departure;
  if (gapSeconds === null || scheduledGapSeconds === null) return null;
  const route = departure.routeName ?? departure.routeId;
  const after = `${minutes(gapSeconds)} after the ${route} before it.`;
  const planned = `The timetable has them ${minutes(scheduledGapSeconds)} apart.`;
  if (gapSeconds <= BUNCHED_SECONDS && scheduledGapSeconds >= BUNCHED_MIN_SCHEDULED_SECONDS) {
    return { kind: 'bunched', text: `Right behind the ${route} before it. ${planned}` };
  }
  if (
    gapSeconds - scheduledGapSeconds >= LONG_EXTRA_SECONDS &&
    gapSeconds >= scheduledGapSeconds * LONG_RATIO
  ) {
    return { kind: 'long', text: `${after} ${planned}` };
  }
  if (cancelledInGap > 0) {
    const between =
      cancelledInGap === 1
        ? 'The one between them is cancelled.'
        : `The ${cancelledInGap} between them are cancelled.`;
    return { kind: 'cancelled', text: `${after} ${between}` };
  }
  return null;
}
