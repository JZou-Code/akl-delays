# Decisions

Newest first. Each entry says what was chosen and why.

## 2026-12-07: the page says when the timetable is out of date

The timetable is a download, and AT replaces it from time to time. When the feed moves on, it names trips the downloaded files do not have. Those trips still show on the board, because the board needs only the feed. They drop out of stop departures, route lines, average waits and cancellations without a word. On 7 December the files were ten days old and 68 of 604 running services were not in them.

`GET /api/health` now counts the trips in the feed that the timetable does not have. Every page shows a notice when at least 10 are missing and they are more than one in twenty. The two limits are a judgement, not a measurement. On a day with a current timetable none of 650 were missing, so there is room under them for the odd extra service.

School buses are not counted. AT leaves them out of its timetable files, so they are always missing and say nothing about its age.

The check does not download a new timetable. That stays a command someone runs, because loading it takes a restart and the files unpack to about 95 MB.

## 2026-12-07: what a run through the whole page turned up

Every page was driven in a headless browser against the live feed, and the API was called with bad input. Six things were changed.

- A change listed six trains where a rider has three choices. AT ends a train's destination with a platform number, as in "Swanson 1 Via Waitemata 4" and "Swanson 2 Via Waitemata 4", and the list kept one service for each spelling. Services of a route are now grouped by the place they end at, with the number and the "Via" part left out. The gaps on the stop page use the same grouping.
- The page showed those platform numbers. They are the platform at the far end, which means nothing at the stop the rider is at. A lone digit after a place name is left out when a destination is shown. "Pier 6" is a name and stays.
- The Cancellations page gave a 90 minute wait at the first station of a cancelled train and 10 minutes at every other. The next train left from another platform, which is another stop id. The next service is now matched by station where AT files the stop under one.
- The board showed "5 min late" next to both On time and Late. Late starts above 300 seconds, and 290 and 310 both round to 5 minutes. Minutes are now cut, not rounded, so a service shown as on time never reads 5 minutes or more.
- The feed had moved five routes to a new version of their id, such as `355-221` where the downloaded `routes.txt` had `355-205`. They showed with the id for a name and no mode, and the summary left them out, so its total was below the board's. A route id the file does not have is now read from another version of the same route.
- The page had no icon, so every load asked for one and got a 404.

The same run showed the downloaded timetable was ten days old: 103 of 639 running trips were not in it. It was downloaded again.

## 2026-12-07: a cancelled service is shown by who it leaves waiting

On the board a cancellation is one row with a status. That says a service did not run. It does not say what that costs anyone. The Cancellations page takes each cancelled service and, for every stop it was still due at, finds the next service of the same route going the same way and how long after the cancelled one it comes. Where nothing comes later that day it says so, and those are listed first.

A stop drops off the list once the next service has been there, because nobody is still waiting on account of the cancelled one. A service that has reported past a stop counts as having called there. So the list shrinks as time passes and a cancellation leaves it when its last stop has been served. A cancelled service that starts more than three hours from now is not listed yet. The page says how many of the cancelled services it lists.

Only the same route is counted. Another route often calls at the same stops, and a rider going a short way can take it. The page cannot know where a rider is going, so it gives the figure for the route and says in the help note that there may be a quicker way.

A next service that the feed has reported is taken at its timetable time moved by its current delay. One that has not reported is taken at its timetable time, and the page says that.

The feed entry for a cancelled trip has a start date. The snapshot does not keep it, so the service day is worked out: the first of yesterday, today and tomorrow on which the trip runs and still leaves a stop waiting.

## 2026-12-07: frequent routes are ranked by the average wait, not by how late they run

A board sorted by delay answers the wrong question for a route that runs every few minutes. Nobody reads a timetable for such a route. A rider turns up and waits, so what counts is how even the gaps are. Three buses each a few minutes late show as on time or a little late, and they can still leave one gap of 18 minutes and one of 2.

The home page lists the routes where riders wait longest over what the timetable gives. The figure is the average wait of a rider who turns up at a random moment. For gaps `h` between services it is the sum of `h` squared over twice the sum of `h`. A rider is more likely to arrive in a long gap, in proportion to its length, and once there waits half of it on average. That is why the gap is squared. With gaps of 2 and 18 minutes the average wait is 8.2 minutes. With two gaps of 10 it is 5. Transport for London measures its high-frequency bus routes this way and calls the difference excess wait time.

The page says in words that this is an average over riders who turn up at random, and not the wait of any one rider. One rider waits anything from nothing to the whole of the longest gap.

The figure is worked out as if each service keeps the delay it has now until it reaches the stop the gaps are measured at. A service can make up time or lose more on the way, so this is an estimate from one moment, not a record of what happened. The page says this too.

These words, and the other notes on how a figure is worked out, sit behind a question mark next to the thing they explain. The note opens on hover, on keyboard focus and on a tap, and a screen reader gets it as the description of the button. Notes that tell the rider what to do next, and the line saying an answer was written by an AI model, stay in the open.

The gaps are between the running services of one route and direction as they pass one stop, the stop most of them call at. Each service is taken to keep the delay it has now, as GTFS Realtime says to read a delay. The timetable wait uses the timetable's gaps between the same services. A cancelled service has no time of its own, so the gap runs across it. A trip the timetable has between two running ones and the feed says nothing about breaks the chain: no gap is measured across it, because nobody knows where it is.

Three limits were picked by eye and not measured. A direction needs two gaps, so three running services in a row. The timetable's gaps have to average 15 minutes or less, because on a route that runs less often riders do come for a set time and a random arrival is the wrong model. A route is listed only with a minute or more of extra wait.

It is a figure for now, from one snapshot. With two or three gaps it moves a lot from one minute to the next, so the page also gives the longest gap and the number of services it was measured between. On Monday 7 December 2026 at 10:23 am it covered 49 directions on 30 routes and 192 of the 518 services running. 14 directions had a minute or more of extra wait, and 13 were spread more evenly than their timetable.

A day's or a week's excess wait would say more about a route than one moment does. That needs history, which is still put off.

## 2026-11-30: a change is checked at one stop, not planned as a journey

A rider on a late bus wants to know one thing: will I still make my change. The stop view answers that for two routes the rider names. It is not a journey planner. It does not pick the stop or the routes, and it does not look past the one change. AT's planner does that, and doing it again would be a large piece of work with nothing new in it.

The answer has two parts. One is the first onward service that can be caught and the time to spare. The other is the service the timetable meant the rider to catch, when a delay or a cancellation has taken it away. The second part is the reason to build this: a list of times does not show that a change which works on paper is gone.

The rider can board at any stop within 200 metres, because a change is often across the road or from a platform to a bus stop. The distance is a straight line and the walk is taken at 1.2 metres a second. Both are guesses. A station with stairs or a wide road takes longer, so the page says which stop and how long the walk is, and marks under two minutes to spare as tight.

Which stops belong together is not all a guess. `stops.txt` files 391 of about 7,000 stops under 148 stations in `parent_station`, such as stops A, B and C at Panmure Station. A stop of the same station counts at any distance, because AT says the two are one place to change. Four stations are wider than 200 metres and the widest is 465. A stop that is only close by is still listed, and the page calls it a stop nearby. The train platforms at Panmure are filed under a different station from the bus stops beside them, so they show as nearby, which is fair: that change has stairs. The walk is a guess in both cases, and the page says under the list that it comes from a straight line. A walking route from a map service would be closer, but it would add an outside service or a street network to load, and it still would not know about stairs or a red light. AT's files here have no `transfers.txt` or `pathways.txt`.

Not checked: whether the walk times match the real ones at any station.

The assistant has no tool for this yet.

## 2026-11-30: a route is drawn as a line, not on a map

The route view shows where each running service is, on a straight line of stops for each direction. A map would show the same services, but what a rider or an operator wants from one route is the spacing: two buses together, then a long empty stretch. A line shows that at a glance, needs no map tiles or map library, and works on a narrow screen.

Stops are spaced by the timetable's minutes, not evenly and not by distance. Bunching is about time. Two buses three stops apart in the city centre can be a minute apart, and the line shows them close.

A dot sits at the last stop the service reported at. The feed gives nothing finer, and it is read once a minute, so a dot can be a stop or two behind the bus. The page says what a dot is.

Trips are grouped by `direction_id`, not by headsign. NX1 has five headsigns for two directions, and grouping by headsign drew five lines. The line is the longest trip running that way. A trip on a branch that the longest trip does not serve is left off the line and stays in the table.

Checked on the live feed at 9:40 am on 30 November 2026: 533 of 544 running services across 174 routes were placed on a line. The other 11 were school buses whose trips the timetable does not hold.

## 2026-11-30: the stop list says when a gap is far from the timetable's

AT's app lists each service with its time. It does not say that two buses of one route are about to arrive together, or that the next one is 25 minutes behind them when the timetable has 8. A rider waiting for one route cares about that more than about any single delay.

The gap is between two services of the same route with the same headsign. Both gaps, the expected one and the timetable's, are measured between the same two services. The first version took the timetable's gap from the service before in timetable order. When a late bus was passed by the one behind it, the two gaps were about different buses and the note was lost.

The thresholds are picked by eye, not measured: bunched at two minutes or less when the timetable has five or more, long at five minutes over the timetable and half as long again. On the live feed at 9:40 am on 30 November 2026, 49 busy stops gave nine notes, so the list is not full of them.

A service with no live time counts at its timetable time. If it never runs, the gap after it is longer than shown. The row says it has not reported yet.

Nothing here needs history. Each note can be checked against the two rows it is about.

## 2026-11-30: a trip at its last stop is left out

A trip stays in the feed for some minutes after it reaches its last stop. The board counted it as running. Now the poller leaves out a trip whose reported stop is the last one the timetable has for it. Stop departures skip it too, so a bus that finished early is not listed again from the timetable.

On the live feed at 9:26 am on 30 November 2026 this left out 526 of 1,131 fresh trips. On the two saved feeds it was 395 of 890 and 323 of 872.

A cancelled trip stays, because the board has to show it. A trip the timetable does not hold stays, because nothing says where it ends. With no timetable loaded, nothing is left out.

Ferries are the cost. In the two saved feeds and the live one, every ferry that was not cancelled was at its last stop: one in the first saved feed, two in the second, and the live feed had none. The feed seems to report a ferry only when it arrives. So the board shows cancelled ferries and no running ones. The earlier board showed arrived ferries as running, which was wrong in a different way. Stop departures still list ferries from the timetable, marked as not live.

The recorded fixture had 20 services and 8 of them had finished, both ferries among them. Four running buses from the same response were added, so it now gives 16.

## 2026-11-27: departures come from the timetable moved by the live delay

A rider wants to know when the next 70 reaches their stop. The feed cannot say: it gives one stop for each trip, the last one it reported at. So the project loads AT's timetable and works the time out. The scheduled time at the rider's stop is the scheduled time at the reported stop plus the timetable's gap between the two. The expected time adds the trip's current delay.

Checked on a saved feed from 24 November 2026: for 865 of 872 fresh trips, the feed's time at the reported stop minus its delay was the timetable's time for that stop to the second. The other 7 were one second off.

Not checked: how close the expected time is to when the bus really comes. That needs feeds saved over time, which is the history work in the roadmap.

The timetable is kept in memory, not in a database. It is 114 MB as a file and about 90 MB of heap once loaded, and it loads in under a second. The project has no database yet. When history goes into PostgreSQL the timetable can go with it.

A trip that ends at the stop is not listed. A third of the trips in a fresh feed sit at their last stop, already finished, so listing them would fill a terminus with services nobody can board.

## 2026-11-30: history is put off

Punctuality by route and hour needs every poll kept for weeks. A collector that is down for an hour makes the figures for that hour wrong, and a personal project has no budget to keep one running without gaps. So the work after departures uses only the current snapshot and the timetable.

## 2026-11-27: the board still counts trips that have finished

Fixed on 30 November 2026, see the entry above. Found while building departures and not fixed then. A trip stays in the feed for some minutes after it reaches its last stop. On the saved feed, 323 of 872 fresh trips were at their last stop. The board and the summary count them as running. The timetable now says which stop is a trip's last, so they could be left out. That changes every count on the board, so it is left for its own change.

## 2026-11-27: route and stop are two filters

The board had one box that matched a route name or a stop name. It could not answer "the 70 at Panmure", because one text cannot name both. The board now has a Route box and a Stop box, and `GET /api/delays` takes `route` and `stop`. Every filter that is set has to match.

`route` matches the start of the route name, so typing 7 then 0 narrows the list as it goes and 70 does not bring in 170 or 670. It does bring in 70A. `stop` matches anywhere in the stop name, because riders know a stop by a word in the middle of its name, such as Panmure in "Stop B Panmure Station".

The limit: the feed gives one stop for each running service, the one it reports now. The filter finds the services at that stop now. It does not find the services that will call there later. That needs the timetable in `stop_times.txt`, which the project does not load.

`q` stays in the API for a search over both names. The page no longer sends it.

## 2026-11-27: a school bus gets its name from its route id

AT's `routes.txt` leaves out school buses. On a school afternoon about 250 of 1,300 running services had no route name and no mode, so the board showed them as "Unknown" and the mode counts left them out. Their route ids all look like `S050B-203`. A route id of that shape that is not in `routes.txt` is now read as the bus `S050B`. For every route that is in `routes.txt`, the name is the id without its last part, which is why the same rule is used here. Any other id that is not in the file still has no name and no mode.

Not checked: that every id of this shape is a school bus. It held for the 251 ids seen on 27 November 2026.

## 2026-11-27: the tools count, the model does not

`list_delays` and `get_route` return `byStatus`, a count of every match by status, next to a list of at most 20 services. The first version returned only the list. Asked about a route with 22 running services, the model counted the 20 it was given and said six were late, then named five.

## 2026-11-27: the cheapest model answers the questions

`claude-haiku-5-5` is the default and `ASSISTANT_MODEL` changes it. The questions are lookups over three tools, not reasoning. At list price a question of a few thousand tokens costs under a tenth of a US cent on this model. `claude-opus-5-5` costs 40 times as much for each token.

Checked on 27 November 2026: `npm run ask:check -w apps/api` sent twelve fixed questions on the recorded sample and all twelve passed. The run used 59,061 input tokens and 2,736 output tokens. Eight other questions were asked by hand on the live feed and read against the board. Not checked: any wider set of questions.

## 2026-11-27: the tools only read, and questions are limited by the hour

Route and stop names come from AT and reach the model inside tool results. Text in a name could try to steer the model. Every tool reads the snapshot and none can change anything, so the worst result is a wrong answer.

A tool result holds at most 20 services. One question cannot pull the whole snapshot of about 900 services into the prompt.

The API answers at most 20 questions an hour. The count is in memory. It stops a bug in the page or a test from running up a bill. It is not enough for a public site: a restart clears it, and one visitor can use up the hour for everyone. A public deployment needs a daily limit and a spend limit set in the Anthropic Console as well.

## 2026-11-27: a hand-written tool loop

The Anthropic SDK has a tool runner that does this loop, but it is in beta. The loop here is about 40 lines in `assistant/loop.ts`. It takes a fake model in tests, records each tool call for the page to show, and stops after 5 model calls.

The loop sends each reply back to the model whole. A reply holds thinking blocks next to the tool calls, and the API needs them returned as they came.

Thinking cannot be turned off on the current models. The loop always sends `effort: 'low'`. It sets `max_tokens` to 16,000 because thinking counts against that limit, and the prompt keeps the answer short. A model call has 30 seconds and one retry. The SDK's defaults are 10 minutes and two retries.

## 2026-11-24: a cancelled trip is not dropped for its age

AT sends one update for a cancelled trip, at the moment it is cancelled. It has no stop and no vehicle. One response, recorded on 24 November 2026 at 14:54 NZDT, had four cancelled trips. Their updates were 26 to 53 minutes old, so the 20-minute rule dropped all of them. A trip cancelled half an hour before it was due would leave the board before its departure time.

Cancelled trips are now kept whatever their age. AT removes them from the feed itself: the four in that response were due to start 30 to 54 minutes before it. How long AT keeps them is not known.

## 2026-11-24: one colour list for both themes, and a theme select

Each colour in `styles.css` is written once as `light-dark(light, dark)`. The browser picks a side from `color-scheme`. The page follows the system setting until the reader picks Light or Dark in the header. The pick sets `data-theme` on `<html>`, which pins `color-scheme`, and is kept in `localStorage`. Picking System removes both.

A short inline script in `index.html` sets `data-theme` before the first paint. Without it a saved theme would show the other one for a moment while the module script loads.

The select has three options and not a two-state switch. A switch needs to know the system setting to show its state, which means reading `matchMedia` and listening for changes. The select only shows the saved choice.

The dark page background is `#1b1e23` with panels at `#23272e`, not near-black. Text is `#e2e5e9`, not white. The status colours in dark mode are less saturated than in light mode.

`light-dark()` works in Chrome 123, Firefox 120 and Safari 17.5 or later. Older browsers are not handled.

## 2026-11-24: board layout

On a screen 62rem or wider the summary sits in a column on the left and stays in view while the services scroll. Below that the two stack. The table header sticks to the top of the window. The table uses separate borders because a sticky cell loses a collapsed border.

The delay column is text such as "5 min late", so it is not right-aligned. The counts in the summary are numbers and are right-aligned.

On a phone the table keeps all five columns and long stop names wrap. It was checked at 320px and 375px in headless Chrome and did not scroll sideways. It was not checked on a real phone.

## 2026-11-24: fflate to unpack the GTFS zip

Node has no zip reader. fflate has no dependencies and can unpack chosen files from a zip held in memory. The script takes `routes.txt` and `stops.txt` and leaves the rest packed, so the 114 MB `stop_times.txt` is never inflated. Calling the `unzip` program would work on macOS and Linux only and could not be tested with a fake.

## 2026-11-24: leave out trip updates older than 20 minutes

The AT feed keeps a trip long after its last update. One response, recorded on 24 November 2026 at 10:51 NZDT, had 1817 trip updates. 1108 of them were more than ten minutes old and the oldest was almost six hours old. The old ones carry the last delay AT worked out, and some are wrong by hours: the lowest was 27023 seconds early. Sorted worst first, they would fill the top of the board.

A trip is left out when its last update is more than 20 minutes older than the feed's header time. In that response this kept 890 trips, with delays from 1119 seconds early to 1165 seconds late. A limit of 30 minutes let in a delay of 4910 seconds.

The cost: AT sends an update when a vehicle reaches a stop, so a trip with a long gap between stops looks old while it is still running. At 20 minutes, 58 of the dropped trips still had a vehicle in the vehicle positions feed taken a few seconds later. At 10 minutes it was 99.

Age is measured against the feed's header time and not the clock. A recorded feed then gives the same result on any day, and the fixture feed keeps working.

These numbers come from one off-peak response. The limit is the `MAX_UPDATE_AGE_SECONDS` variable so it can change when there is more data. A better rule would drop a trip once it has passed its last stop. That needs `stop_times.txt`, which the project does not read yet.

## 2026-11-20: react-router for the two views

The page has two views: the board and one route. react-router gives the route parameter, the query string and links without hand-written history code. The board keeps its mode and status filters in the query, so a filtered view can be shared and reloaded.

## 2026-11-20: fixtures first, live feed later

The AT account could not sign in on the day the project started. The feed source sits behind an interface, and a fixture source is the default. Everything except the HTTP call to AT can be built and tested now.

## 2026-11-20: the API serves a snapshot

Browsers never cause a call to AT. One poller fetches on a timer and the HTTP routes read what it stored. The weekly limit of 35,000 calls then depends on one number, the poll interval.

## 2026-11-20: keep the snapshot in memory

The first version answers "how late are things now". That needs only the latest feed. A database comes when the project starts keeping history, and the store has an interface so it can be swapped.

## 2026-11-20: one repository, npm workspaces

The API and the web app share the response types in `packages/shared`. A change to a response shows up as a type error on the other side. npm workspaces do this with no extra tool.

## 2026-11-20: no build step for the API yet

The API runs through `tsx` and is checked with `tsc --noEmit`. Deployment is not in scope, so a compiled build would have no user.

## 2026-11-20: Express, zod, Vitest

Express because it is small and widely known. zod to check the feed and env vars where they enter. Vitest because it runs the API tests and the React tests with one tool.
