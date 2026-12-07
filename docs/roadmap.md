# Roadmap

One line is one commit. Tick the line in the commit that finishes it. Work top to bottom: later items depend on earlier ones.

## 1. Workspace

- [x] Root `package.json` with npm workspaces, shared `tsconfig.base.json`, scripts for `test`, `typecheck`, `lint`
- [x] ESLint and Prettier
- [x] `packages/shared`: `Mode`, `DelayStatus`, `ServiceDelay`, `ModeSummary`, `Summary`, `RouteDetail`, `Health`

## 2. API

- [x] `apps/api` workspace with Vitest and one passing test
- [x] `config`: read and check `PORT`, `FEED_SOURCE`, `AT_API_KEY`, `POLL_INTERVAL_SECONDS`, `GTFS_DIR`; `.env.example`
- [x] `delays`: status from delay seconds
- [x] `feed`: schema for the feed wrapper and header
- [x] `feed`: schema for trip updates, with `stop_time_update` as object or array
- [x] `feed`: turn trip updates into `TripDelay`
- [x] `feed`: fixture files and `FixtureFeedSource`
- [x] `feed`: `AtFeedSource` with an injected `fetch`; errors for 401, 429 and bad JSON
- [x] `gtfs`: load `routes.txt`, look up a route, map `route_type` to a mode
- [x] `gtfs`: load `stops.txt`, look up a stop
- [x] `delays`: join `TripDelay` with route and stop into `ServiceDelay`
- [x] `delays`: summary per mode
- [x] `delays`: filter and sort (mode, status, limit, worst first)
- [x] `store`: hold the latest snapshot, report `stale` after three missed polls
- [x] `poller`: weekly call count from the interval, refuse an interval over the limit
- [x] `poller`: poll loop with an injected timer; a failed poll keeps the last snapshot
- [x] `http`: Express app and `GET /api/health`
- [x] `http`: `GET /api/summary`, 503 before the first poll
- [x] `http`: `GET /api/delays` with query checks
- [x] `http`: `GET /api/routes/:routeId`
- [x] `main.ts`: build the pieces and start; `npm run dev -w apps/api`

## 3. Web

- [x] `apps/web` workspace: Vite, React, Vitest with Testing Library, one passing test
- [x] `api`: typed client for the four routes
- [x] `hooks`: `usePolling`, with loading, error and last-good data
- [x] `features/summary`: counts per mode
- [x] `features/board`: table of services, worst first
- [x] `features/board`: filter by mode and status
- [x] `features/route`: one route and its services
- [x] Stale and error banner
- [x] Vite dev proxy to the API and a root `npm run dev` that starts both

## 4. Live feed

Follow the `connect-live-feed` skill.

- [x] Record real responses and replace the hand-written fixtures
- [x] Fix the schema where the real feed differs
- [x] Script to download the GTFS zip and unpack `routes.txt` and `stops.txt`
- [x] Read AT's terms of use and write down what they allow

## 5. Ask a question

The design is in [plan-ask.md](plan-ask.md).

- [x] `shared`: `AskRequest`, `AskResponse`, `AskStep`; `assistant` on `Health`
- [x] `config`: `ANTHROPIC_API_KEY`, `ASSISTANT_MODEL`, `ASSISTANT_QUESTIONS_PER_HOUR`; `.env.example`
- [x] `assistant`: the three tools over a snapshot
- [x] `assistant`: the loop with an injected model client
- [x] `assistant`: the hourly question limit
- [x] `assistant`: the Anthropic client behind `ModelClient`
- [x] `http`: `POST /api/ask` and `assistant` on `GET /api/health`
- [x] `web/api`: `ask()`
- [x] `web/features/ask`: the box, the answer and the steps
- [x] Docs: architecture, decisions, README
- [x] `ask:check`: fixed questions against the fixture with the real model

## 6. Departures at a stop

- [x] `gtfs`: load the timetable from `trips.txt`, `calendar.txt`, `calendar_dates.txt` and `stop_times.txt`; the download script unpacks them
- [x] `feed`: keep the stop sequence and the scheduled time of the stop a trip last reported at
- [x] `departures`: the services due at a stop, from the timetable and the snapshot; stop search
- [x] `http`: `GET /api/stops` and `GET /api/stops/:stopId/departures`; `timetable` on health
- [x] `web/features/stops`: the stop search and the stop view; stop names on the board link to it
- [x] `assistant`: `get_departures`, a fourth tool, when a timetable is loaded
- [x] `GET /api/delays` and the board filter by route and by stop together

## 7. The gap between services

- [x] `delays`, `poller`: leave trips that have reached their last stop out of the snapshot
- [x] `departures`, `web/features/stops`: the real gap between services of one route at a stop, next to the scheduled gap
- [x] `departures`, `web/features/route`: a route as a line of stops for each direction, with each running service on it
- [x] `departures`, `http`, `web/features/stops`: whether a change between two routes at a stop can be made
- [x] `departures`, `web/features/stops`: a stop of the same station counts for a change at any distance
- [x] `departures`, `http`, `web/features/waits`: the average wait on each frequent route next to the timetable's, on the home page
- [x] `web/components`: notes on how a figure is worked out sit behind a help button
- [x] `departures`, `http`, `web/features/cancellations`: each cancelled service with the stops it leaves waiting and how long for
- [x] `departures`, `http`, `web/features/timetable`: a notice on every page when the feed names many trips the timetable does not have

## Later

Not planned in detail.

- Keep history in PostgreSQL and show punctuality by route and hour. Put off on 30 November 2026: figures from history are only as good as the collector's uptime
- Check the expected times at a stop against when the service really came
- Vehicle positions on a map
- A tool for the assistant that checks a change at a stop
- Service alerts next to the routes they affect
- Deployment
