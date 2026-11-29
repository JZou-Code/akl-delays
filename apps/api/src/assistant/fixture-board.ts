import { readFile } from 'node:fs/promises';
import { DEFAULT_GTFS_DIR, loadConfig } from '../config/index.ts';
import { FIXTURE_FEED_PATH, FixtureFeedSource } from '../feed/index.ts';
import { loadGtfs } from '../gtfs/index.ts';
import { toSnapshot } from '../poller/index.ts';
import { createStopBoard } from '../departures/index.ts';
import { departuresTool } from './departures-tool.ts';
import { BOARD_TOOLS, type AssistantTool, type BoardView } from './tools.ts';

export interface FixtureBoard extends BoardView {
  tools: readonly AssistantTool[];
}

// The recorded fixture as the tools see it, for the tests and the check script.
export async function loadFixtureBoard(now: Date): Promise<FixtureBoard> {
  const readText = (path: string) => readFile(path, 'utf8');
  const gtfs = await loadGtfs(DEFAULT_GTFS_DIR, readText);
  const source = new FixtureFeedSource({ path: FIXTURE_FEED_PATH, readText, now: () => now });
  const { snapshot } = toSnapshot({
    feed: await source.fetchFeed(),
    gtfs,
    maxUpdateAgeSeconds: loadConfig({}).maxUpdateAgeSeconds,
    fetchedAt: now.toISOString(),
  });
  const stops = createStopBoard({ gtfs, now: () => now, includeScheduled: false });
  return {
    tools:
      stops === null ? BOARD_TOOLS : [...BOARD_TOOLS, departuresTool({ stops, now: () => now })],
    snapshot,
    stale: false,
    feedSource: 'fixture',
  };
}
