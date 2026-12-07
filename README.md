# akl-delays

How late are Auckland's buses, trains and ferries right now?

Auckland Transport publishes a realtime feed of its vehicles. This project polls that feed, works out how far each service is from its timetable, and shows it on one page.

## Status

Early. The API and the page run on a small recording of the real feed by default. With an AT key they run on the live feed. Nothing is deployed and no history is kept. See [the roadmap](docs/roadmap.md).

The page shows the number of services per mode and status, a board of services with the worst delay first, and one route with its services. Above the board it lists the frequent routes where riders wait longest over what the timetable gives. The figure is the average wait of a rider who turns up at a random moment, worked out from the gaps between services as they run now. It is not the wait of any one rider. A Cancellations page takes each cancelled service and lists the stops where riders are still waiting because of it, with how long after it the next service of that route comes. The route view draws the route as a line of stops for each direction, with a dot for each service where it last reported, so two buses running together and the empty stretch behind them can be seen. The board searches by route or stop name, filters by mode and status, and sorts by any column. The page has a light and a dark theme. The page asks the API again every 30 seconds and says so when the data is out of date or a request fails.

The Stop departures tab finds a stop by its name or its number and lists the services due there in the next three hours. Each has its timetable time, and the time it is expected once that is moved by how late it is running now. A service that has not reported yet is listed at its timetable time and marked as not reported yet. A row says so when the service is right behind the one before it on the same route, or far behind it, or when a cancelled one has left a hole in front of it. Under the list, a rider can name the route they arrive on and the route they change to. The page says which service they can catch, from that stop, another stop of the same station or one within 200 metres, how much time they have, and whether the service the timetable meant them to catch is now gone.

With an Anthropic key the page also has a box that takes a question in plain English, such as "Is anything cancelled?". A Claude model answers it from the same data and the page shows which lookups the model made. On 27 November 2026 the check script sent twelve fixed questions to `claude-haiku-5-5` on the recorded sample. All twelve answers passed. The run used about 59,000 input tokens and 2,700 output tokens, which is under one US cent at list price.

## Run it

You need the Node version in `.nvmrc`.

```
npm install
npm run dev
```

The page is at http://localhost:5173 and the API at http://localhost:3000. The page's dev server sends `/api` requests to the API. To move the API, set `PORT` in `.env`; the dev server follows it.

## Ask a question

Set `ANTHROPIC_API_KEY` in `.env` and start the project again. The box appears above the board. Each question is billed to that key. The API answers at most 20 questions an hour, and `ASSISTANT_QUESTIONS_PER_HOUR` changes that. `ASSISTANT_MODEL` changes the model from the default, `claude-haiku-5-5`.

The model can only read the board. It has three tools: counts per mode, a filtered list of services, and one route. It cannot answer a question about the past or the future, because the project keeps no history.

## Tests

```
npm test
```

## How it works

The [architecture notes](docs/architecture.md) cover the modules and the data flow. The [AT API notes](docs/at-api.md) cover the feed and its call limits.

## Data

Realtime and timetable data come from [Auckland Transport](https://at.govt.nz/about-us/at-data-sources/) under the [Creative Commons Attribution 4.0 International licence](https://creativecommons.org/licenses/by/4.0/). The files in `apps/api/fixtures` are cut from that data, with licence plates removed.

To use the live feed, get a key from https://dev-portal.at.govt.nz, set `FEED_SOURCE=at` and `AT_API_KEY` in `.env`, and run `npm run gtfs:download -w apps/api` with `GTFS_DIR=data/gtfs`. The download is about 32 MB and unpacks the routes, the stops and the timetable. AT replaces the timetable from time to time. The page shows a notice when many running services are not in the downloaded one. Run the download again and restart the API.
