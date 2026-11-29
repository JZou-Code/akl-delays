import { hasFinished, toServiceDelay } from '../delays/index.ts';
import {
  dropStale,
  feedTimestamp,
  toTripDelays,
  type Feed,
  type FeedSource,
  type TripDelay,
} from '../feed/index.ts';
import type { Gtfs } from '../gtfs/index.ts';
import type { Snapshot, Store, TripPosition } from '../store/index.ts';
import { checkCallBudget } from './budget.ts';

export type Schedule = (callback: () => Promise<void>, delayMs: number) => () => void;

export interface PollerOptions {
  source: FeedSource;
  gtfs: Gtfs;
  store: Store;
  intervalSeconds: number;
  maxUpdateAgeSeconds: number;
  now: () => Date;
  schedule: Schedule;
  log: (line: string) => void;
}

export interface Poller {
  start: () => Promise<void>;
  stop: () => void;
}

// The trips that say which stop they last reported at and when.
export function toPositions(trips: readonly TripDelay[]): TripPosition[] {
  return trips.flatMap(({ tripId, stopSequence, stopScheduledAt }) =>
    stopSequence === null || stopScheduledAt === null
      ? []
      : [{ tripId, stopSequence, scheduledAt: stopScheduledAt }],
  );
}

export interface SnapshotInput {
  feed: Feed;
  gtfs: Gtfs;
  maxUpdateAgeSeconds: number;
  fetchedAt: string;
}

// One feed response as the board holds it: stale and finished trips left out, names joined on.
export function toSnapshot(input: SnapshotInput): { snapshot: Snapshot; stale: number } {
  const { feed, gtfs, maxUpdateAgeSeconds, fetchedAt } = input;
  const feedTime = feedTimestamp(feed);
  const trips = toTripDelays(feed);
  const fresh = dropStale(trips, feedTime, maxUpdateAgeSeconds);
  const lastSequence = (tripId: string) => gtfs.timetable?.trip(tripId)?.sequences.at(-1);
  const over = new Set(
    fresh.filter((trip) => hasFinished(trip, lastSequence)).map((trip) => trip.tripId),
  );
  const active = fresh.filter((trip) => !over.has(trip.tripId));
  return {
    snapshot: {
      feedTimestamp: feedTime,
      fetchedAt,
      services: active.map((trip) => toServiceDelay(trip, gtfs)),
      positions: toPositions(active),
      finishedTripIds: [...over],
    },
    stale: trips.length - fresh.length,
  };
}

function oneLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\s+/g, ' ').trim();
}

export function createPoller(options: PollerOptions): Poller {
  const { source, gtfs, store, intervalSeconds, maxUpdateAgeSeconds, now, schedule, log } = options;
  checkCallBudget(intervalSeconds);
  let running = false;
  let cancelNext: (() => void) | null = null;

  async function pollOnce(): Promise<void> {
    try {
      const feed = await source.fetchFeed();
      const { snapshot, stale } = toSnapshot({
        feed,
        gtfs,
        maxUpdateAgeSeconds,
        fetchedAt: now().toISOString(),
      });
      store.set(snapshot);
      log(
        `poll ok: ${snapshot.services.length} services, ${stale} stale dropped, ${snapshot.finishedTripIds.length} finished dropped, feed time ${snapshot.feedTimestamp}`,
      );
    } catch (error) {
      log(`poll failed: ${oneLine(error)}`);
    }
  }

  async function tick(): Promise<void> {
    cancelNext = null;
    await pollOnce();
    if (running) cancelNext = schedule(tick, intervalSeconds * 1000);
  }

  return {
    start: () => {
      if (running) return Promise.resolve();
      running = true;
      return tick();
    },
    stop: () => {
      running = false;
      cancelNext?.();
      cancelNext = null;
    },
  };
}
