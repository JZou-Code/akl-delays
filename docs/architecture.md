# Architecture

## Data flow

```
AT realtime feed ──> feed ──┐
                            ├──> delays ──> store ──> http ──> web
GTFS routes and stops ─> gtfs ─┘
                poller drives the left side on a timer
```

1. The poller asks a feed source for the current feed.
2. `feed` checks the response against a schema and turns it into trip delays. It leaves out a trip whose last update is more than `MAX_UPDATE_AGE_SECONDS` older than the feed's own time. The default is 1200.
3. `delays` joins each trip with its route and stop from `gtfs`, gives it a status, and builds a summary per mode. A trip whose route is not in `routes.txt` has no mode, so the summary does not count it.
4. `store` keeps that snapshot in memory.
5. `http` serves the snapshot. It never calls AT itself.
6. The web app asks the API every 30 seconds.

A browser request therefore costs no AT call. The number of calls to AT depends only on the poll interval.

## API modules

Each folder under `apps/api/src` has an `index.ts`. Imports between modules go through it.

| Module | Does | Depends on |
|--------|------|------------|
| `config` | Reads env vars once and checks them | nothing |
| `feed` | `FeedSource` interface, the AT HTTP source, the fixture source, the feed schema, parsing into `TripDelay`, dropping stale trips | `config` types only |
| `gtfs` | Loads `routes.txt` and `stops.txt`, answers lookups by id. Loads the timetable when the folder has `stop_times.txt`. Downloads the files from AT's GTFS zip | `shared` types |
| `delays` | Status from seconds, join with route and stop, summary per mode, whether a trip has reached its last stop | `shared` types |
| `departures` | Stop search, the services due at a stop, the changes that can be made there, and the line of a route, all from the timetable and the snapshot | `gtfs`, `store` types |
| `store` | Holds the latest snapshot and says whether it is stale: no successful fetch for more than three poll intervals | `shared` types |
| `poller` | Runs fetch, parse, join, store on a timer. Leaves out stale trips and trips at their last stop. Checks the weekly call budget | `feed`, `gtfs`, `delays`, `store` |
| `assistant` | Answers a question in plain English from the snapshot: read-only tools, the loop that lets a Claude model call them, the hourly limit | `store`, `delays`, `departures`, the Anthropic SDK |
| `http` | Express app and routes | `store`, `delays`, `departures`, `assistant` |

`compose.ts` builds the pieces from the config and passes them to each other. `main.ts` reads the env vars, calls it with the real `fetch`, clock, timer and file reads, then listens and starts the poller. No module creates its own dependencies, so tests pass in fakes: a fake `fetch`, a fake clock, a fake timer.

## Two feed sources

`FeedSource` has one method, `fetchFeed()`.

- `FixtureFeedSource` reads a cut-down recording of the real feed from `apps/api/fixtures`. It is the default, so the project runs without a key.
- `AtFeedSource` calls the AT API. It is used when `FEED_SOURCE=at`.

## Asking a question

`POST /api/ask` takes a question and returns an answer that a Claude model wrote. It is off unless `ANTHROPIC_API_KEY` is set. [plan-ask.md](plan-ask.md) has the full design.

1. `http` checks the question, 1 to 300 characters.
2. `assistant` checks that a snapshot exists and that the hour has room for one more question. The default is 20 an hour, counted in memory.
3. The loop sends the question, a fixed system prompt and the tools to the model. A note after the question says so when the data is stale. The page, not the model, says whether the data is live or a recording.
4. When the model asks for tools, the loop checks each input with zod, runs the tool on the snapshot, and sends every result back in one message. An unknown tool or a bad input goes back as an error, so the model can try again.
5. The loop stops when the model writes its answer, or after 5 model calls.

| Tool | Returns |
|------|---------|
| `get_summary` | counts per mode and status, whether the data is stale |
| `list_delays` | services filtered and sorted like `GET /api/delays`, at most 20, with a count of every match by status |
| `get_route` | the services on one route, found by the name a rider uses, at most 20, with a count by status |
| `get_departures` | the services due at one stop in the next three hours, at most 8. Only when a timetable is loaded |

The tools only read. A tool result holds route, mode, status, delay in whole minutes and stop name for each service, so the model never sees a trip id, a vehicle id or a route id.

Only `anthropic-client.ts` builds the SDK client. The loop depends on a `ModelClient` interface with one method, so the tests script the model's replies and call no API.

## Status rules

`delaySeconds` is positive when the service is late.

| Status | Rule |
|--------|------|
| `cancelled` | the feed marks the trip cancelled |
| `unknown` | no delay value |
| `early` | more than 60 seconds early |
| `on_time` | from 60 seconds early to 5 minutes late |
| `late` | more than 5 and up to 15 minutes late |
| `very_late` | more than 15 minutes late |

The thresholds live in one file in `delays/`.

## HTTP contract

Types are in `packages/shared`. All times are ISO 8601 strings in UTC.

| Route | Returns |
|-------|---------|
| `GET /api/health` | `{ ok, feedSource, lastFetchedAt, assistant, timetable, timetableCoverage }`. `timetableCoverage` is `{ services, missing }`: the trips in the feed on routes the timetable covers, and how many of them it does not have |
| `GET /api/summary` | counts per mode and status, feed time, `stale` flag |
| `GET /api/delays?mode=&status=&route=&stop=&q=&sort=&order=&limit=` | `{ total, services }`, worst delay first |
| `GET /api/routes/:routeId` | one route, its running services, and a line of stops for each direction with the services on it |
| `GET /api/cancellations` | `{ feedTimestamp, total, cancellations }`, each cancelled service with the stops it leaves waiting and the next service at each |
| `GET /api/waits` | `{ feedTimestamp, routes }`, the average wait on each frequent route and direction next to the timetable's, largest extra wait first |
| `GET /api/stops?q=` | `{ stops }`, at most 20, each `{ stopId, code, name }` |
| `GET /api/stops/:stopId/departures?route=` | `{ stop, feedTimestamp, departures }`, soonest first, at most 20 |
| `GET /api/stops/:stopId/connections?from=&to=` | `{ stop, feedTimestamp, connections }`, the next three arrivals on one route, each with the first service of another route that can be caught |
| `POST /api/ask` with `{ question }` | `{ answer, steps, model, usage, feedSource, feedTimestamp }` |

`ok` in the health response is true when a snapshot exists and is not stale. The health route answers 200 even before the first poll.

Worst delay first means the highest `delaySeconds` first. Services with no delay value, such as most cancelled trips, come last.

`sort` is `route`, `mode`, `status`, `delay` or `stop`, and `order` is `asc` or `desc`. Without them the list is worst delay first, which is `sort=delay&order=desc`. Names sort with numbers in number order, so route 70 comes before route 101. Status sorts from early to unknown. A service with no value in the sort column comes last in both directions. Services equal in the sort column are worst delay first. The limit applies after the sort.

`mode` is `bus`, `train` or `ferry`. `status` takes the values in the table above. `q` is text of at most 50 characters. It keeps the services whose route name or stop name holds it, ignoring case. A route with no name is matched by its id. `route` keeps the services whose route name starts with it, and `stop` keeps the services whose stop name holds it, both ignoring case and both at most 50 characters. Every filter that is set has to match, so `route=70&stop=Panmure` gives the 70 services at a stop with Panmure in its name. The stop of a service is the one stop the feed reports for it now, not every stop on its trip. `limit` is a whole number above 0; without it every matching service is returned. `total` counts every match, so the page can say how many are left out by the limit. An empty query value counts as not set. A bad query value gets a 400 with `{ error }`. An unknown route gets a 404. `http` reads only the snapshot, so a route with no service in the current feed also gets a 404, even when it is in `routes.txt`. Before the first successful poll, data routes return 503.

`assistant` in the health response is true when the API has an Anthropic key. `POST /api/ask` answers 400 for a question that is missing, empty or over 300 characters, 429 when the hourly limit is reached, 502 when the model call fails or the loop runs out of calls, and 503 when no key is set or there is no snapshot yet. `steps` lists the tool calls the model made, each with its input and a short count of what came back. `usage` is the input and output tokens of all the model calls for the question.

## Departures at a stop

The realtime feed gives one stop for each running trip: the last stop it reported at, with the stop's place in the trip and the real time it was there. It does not say when the trip reaches the stops after that. The timetable does.

`gtfs` reads `trips.txt`, `calendar.txt`, `calendar_dates.txt` and `stop_times.txt` when the GTFS folder has them. `stop_times.txt` has 1.3 million rows, so it is read line by line and kept as three lists for each trip: stop ids, stop sequences and seconds after the start of the service day.

For one stop, `departures` goes through the trips that call there:

1. A trip that ends at the stop is left out. Nobody can board it.
2. A trip in the snapshot that has reported at this stop or a later one has passed, and is left out.
3. For a trip in the snapshot that has not reached the stop, the scheduled time is the scheduled time at the stop it reported at, plus the timetable's gap between the two stops. The expected time is that plus the trip's current delay. GTFS Realtime says a delay carries on to later stops until a new one is given.
4. A trip that is not in the snapshot is listed at its timetable time when its service runs today, from the two calendar files. It is marked as not live. A cancelled trip is listed the same way with its status.

The list holds what is due in the next three hours, soonest first, at most 20. A trip in the snapshot whose stop the feed does not give is listed at its calendar time plus its delay. A live trip whose expected time has passed stays on the list until it reports at the stop.

With the recorded sample, step 4 is off. The recording's clock is moved to now, so the timetable's own times do not fit it. Only the recorded trips are listed.

A trip the snapshot names as finished is left out before step 1. It reached its last stop early, so the timetable would still have it at this stop.

Each service also carries the gap from the service before it on the same route to the same place (the end of the headsign, without a platform number or the "Via" part): `gapSeconds` as it is expected, `scheduledGapSeconds` as the timetable has the same two services, and `cancelledInGap`, the cancelled services the timetable has between them. A cancelled service is skipped, so the gap runs on to the next one that comes. A service with no live time counts at its timetable time. The first service of a route has no gap, because the one before it has left the list. With the recorded sample the gaps are not set, because the list has holes where the unrecorded trips would be.

The page turns the gap into a sentence under the destination in three cases. Two services are bunched when they are two minutes apart or less and the timetable has them five minutes apart or more. A gap is long when it is five minutes over the timetable's and at least half as long again. Any other gap with a cancelled service in it is named for that.

## Changing at a stop

`GET /api/stops/:stopId/connections` takes the start of two route names: `from`, the route the rider arrives on, and `to`, the route they change to. Both are text of 1 to 50 characters. A missing or empty one gets a 400.

1. The arrivals are the services of `from` due at the stop in the next 90 minutes, at most three. They come from the same function as departures, turned round: a trip that starts at the stop is left out and a trip that ends there is kept. A cancelled one is skipped.
2. The rider can board at the stop itself or at any stop within 200 metres in a straight line, from the places in `stops.txt`. The walk is the distance at 1.2 metres a second. A stop with the same `parent_station` counts at any distance and is marked `sameStation`.
3. For each arrival, the services of `to` at those stops are grouped by route and the place they end at. In each group, `next` is the first service that leaves after the rider has arrived and walked over. `spareSeconds` is what is left. When one trip calls at two of the stops, the stop that leaves more time is used.
4. `missed` is the service the timetable has the rider change to, worked out the same way from the scheduled times, when it is cancelled or now leaves before the rider gets there. A service with no live time counts at its timetable time.

With the recorded sample `missed` is not set, because the list has no timetable trips.

The stop view has two boxes under the departures, Arriving on and Changing to, kept in the URL as `?from=` and `?to=`. It asks only when both are filled. Under two minutes to spare is marked as tight. The time to spare is rounded down.

`q` on the stop search is text of 1 to 50 characters. Every word has to be in the stop's name or start its number. A stop that no trip calls at is left out. Both stop routes answer 503 when no timetable is loaded, and the departures route answers 404 for a stop it does not know.

## Average wait on a route

`GET /api/waits` gives one row for each route and direction that can be measured. `waitSeconds` is the average wait of a rider who arrives at a random moment, with the gaps between services as they are now. `scheduledWaitSeconds` is the same with the timetable's gaps. `excessSeconds` is the first less the second. None of them is what one rider waits.

1. The running services in the snapshot are grouped by route and `direction_id`.
2. The gaps are measured at the stop most of the group's trips call at. A running trip passes it at its timetable time there plus its delay now.
3. The timetable's other trips of that direction that pass the stop between the first and the last running one are added. One the snapshot has as cancelled counts in the timetable's gaps only. Any other breaks the chain, and no gap is measured across it.
4. For gaps `h`, the average wait is the sum of `h` squared over twice the sum of `h`.
5. A direction is left out with fewer than two gaps, or when the timetable's gaps average more than 15 minutes.

The route answers 503 with no timetable or before the first poll. With the recorded sample `routes` is empty, because the recording's trips do not sit in today's timetable. The home page lists at most five rows with a minute or more of extra wait, and shows nothing for a 503.

## An out-of-date timetable

`departures/coverage.ts` counts the trips in the snapshot that the timetable does not have, leaving out school buses. The count is on `GET /api/health`. It is null with no timetable, before the first poll and for a recording. The page asks for it on every route and shows a notice when at least 10 trips are missing and they are more than 5% of those counted. `npm run gtfs:download -w apps/api` and a restart bring the timetable up to date.

## What a cancellation leaves behind

`GET /api/cancellations` gives one entry for each cancelled service that still leaves a rider waiting. `total` counts every cancelled service in the feed, so the page can say how many are not listed.

For each stop of the cancelled trip but its last, `departures/cancellations.ts` collects the calls that other trips of the same route and direction make there:

- A running trip with a known place: its timetable time at the stop, moved by its current delay. Stops it has passed are kept, with a time in the past.
- A trip in the timetable that the feed has not reported: its timetable time on the same service day. `expectedAt` is null.
- A trip that is over: its timetable times that have passed.
- A cancelled trip: none.

A call counts at every stop of the same station, so a train from another platform is found. The next service at a stop is the earliest call at or after the time the cancelled one was due. `waitSeconds` runs from that due time to the call. A stop is left out when that call is in the past. A stop with no call has `next: null`.

The list is empty for a recording, as the average waits are.

## Web app

```
src/api         one function per API route, and the context that holds fetch
src/hooks       usePolling, useNow
src/features    summary, board, route, stops, waits, cancellations, timetable, ask
src/components  small shared pieces and the text formatting
src/theme       the theme select and the saved choice
```

Components get data through hooks. They do not call `fetch` directly. The hooks take `fetch` from a React context, so tests pass in a fake one.

The page has four views: the board at `/`, one route at `/routes/:routeId`, the stop search at `/stops` and one stop at `/stops/:stopId`. Each stop name on the board links to its stop view. The stop view lists what is due there with the scheduled time, the expected time and how late each service runs, takes a route filter as `?route=`, and asks again every 30 seconds. Each route name on the board links to its route view. When the API answers 404 for a route, the route view says nothing is running on it and links back to the board.

The route view draws the route as a line for each direction that has a service running. The API gives each line as the stops of the longest trip running that way, each stop with its timetable minutes from the first one, and each service with the place of the stop it last reported at. Trips of one direction share a line, found by `direction_id` in `trips.txt`. A short run is put on the line by its stop id. The page spaces the stops by those minutes, so two dots close together are two services close in time. Services at one stop are drawn one above the other. The drawing has a description in words for a screen reader, and the table under it lists the same services. `lines` is empty when no timetable is loaded.

When the board is filtered by stop it says that the list shows the stop each service last reported at, and links to the stop search with the same text.

The board keeps its filters in the page URL, as `?mode=`, `?status=` and `?q=` with the same values as the API query. The search box writes `?q=` once typing has stopped for 300 milliseconds. Each column heading of the board is a button that sorts by that column, and a second press turns the order around. The sort is in the URL as `?sort=` and `?order=`, left out when it is worst delay first. The board asks for 50 services, says how many match, and has a button that asks for 50 more. A new filter or sort goes back to 50. While a changed query loads, the board keeps showing the services it had.

The board asks the health route once. When `assistant` is true it shows a box for a question, with three example questions. Under the answer it lists the tool calls the model made, the model's name and the token counts. Each tool call is shown in plain words, such as "Looked at buses, most delayed first. Found 13 services.", not as the tool name and its input. A new question replaces the last answer. Nothing is kept.

Each view asks the API again every 30 seconds and keeps the last good data when a request fails. A banner says so when that happens, and when the summary's `stale` flag is set. The 503 the API gives before its first poll is shown as waiting for the first data, not as an error.

In development the Vite server serves the page on port 5173 and sends `/api` requests to the API on `PORT`, read from the environment or the root `.env` like the API does. The page has no production build or server yet.

## Not built

- History. The snapshot is replaced on every poll and nothing is kept.
- A database.
- Deployment.
