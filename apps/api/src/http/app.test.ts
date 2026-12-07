import type {
  AskResponse,
  Cancellation,
  DelaysPage,
  DelayStatus,
  Mode,
  RouteWait,
  ServiceDelay,
} from '@akl-delays/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AskError, type AskFailure, type Assistant } from '../assistant/index.ts';
import type { StopBoard } from '../departures/index.ts';
import type { Snapshot, Store } from '../store/index.ts';
import { createApp } from './app.ts';

function storeWith(snapshot: Snapshot | null, stale = false): Store {
  return { get: () => snapshot, set: () => undefined, isStale: () => stale };
}

function service(
  tripId: string,
  mode: Mode | null,
  status: DelayStatus,
  delaySeconds: number | null,
): ServiceDelay {
  return {
    tripId,
    routeId: 'route-1',
    routeName: mode === null ? null : 'Route 1',
    mode,
    delaySeconds,
    status,
    stopId: null,
    stopName: null,
    vehicleId: null,
    updatedAt: null,
  };
}

const zero = { early: 0, on_time: 0, late: 0, very_late: 0, cancelled: 0, unknown: 0, total: 0 };

function snapshotOf(services: ServiceDelay[] = []): Snapshot {
  return {
    feedTimestamp: '2026-11-19T19:00:00.000Z',
    fetchedAt: '2026-11-19T19:00:05.000Z',
    services,
    positions: [],
    finishedTripIds: [],
  };
}

describe('GET /api/health', () => {
  it('is not ok before the first poll', async () => {
    const app = createApp({
      store: storeWith(null, true),
      feedSource: 'fixture',
      assistant: null,
      stops: null,
    });

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: false,
      feedSource: 'fixture',
      lastFetchedAt: null,
      assistant: false,
      timetable: false,
      timetableCoverage: null,
    });
  });

  it('is ok with a fresh snapshot', async () => {
    const app = createApp({
      store: storeWith(snapshotOf()),
      feedSource: 'at',
      assistant: null,
      stops: null,
    });

    const response = await request(app).get('/api/health');

    expect(response.body).toEqual({
      ok: true,
      feedSource: 'at',
      lastFetchedAt: '2026-11-19T19:00:05.000Z',
      assistant: false,
      timetable: false,
      timetableCoverage: null,
    });
  });

  it('is not ok when the snapshot is stale', async () => {
    const app = createApp({
      store: storeWith(snapshotOf(), true),
      feedSource: 'fixture',
      assistant: null,
      stops: null,
    });

    const response = await request(app).get('/api/health');

    expect(response.body).toMatchObject({ ok: false, lastFetchedAt: '2026-11-19T19:00:05.000Z' });
  });
});

describe('GET /api/summary', () => {
  it('answers 503 before the first poll', async () => {
    const app = createApp({
      store: storeWith(null, true),
      feedSource: 'fixture',
      assistant: null,
      stops: null,
    });

    const response = await request(app).get('/api/summary');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'no feed data yet' });
  });

  it('gives the feed times, the stale flag and the counts per mode', async () => {
    const services = [
      service('t1', 'bus', 'late', 480),
      service('t2', 'bus', 'on_time', 30),
      service('t3', 'train', 'cancelled', null),
      service('t4', null, 'on_time', 300),
    ];
    const app = createApp({
      store: storeWith(snapshotOf(services)),
      feedSource: 'fixture',
      assistant: null,
      stops: null,
    });

    const response = await request(app).get('/api/summary');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      feedTimestamp: '2026-11-19T19:00:00.000Z',
      fetchedAt: '2026-11-19T19:00:05.000Z',
      stale: false,
      modes: {
        bus: { ...zero, late: 1, on_time: 1, total: 2 },
        train: { ...zero, cancelled: 1, total: 1 },
        ferry: zero,
      },
    });
  });

  it('says when the snapshot is stale', async () => {
    const app = createApp({
      store: storeWith(snapshotOf(), true),
      feedSource: 'fixture',
      assistant: null,
      stops: null,
    });

    const response = await request(app).get('/api/summary');

    expect(response.body).toMatchObject({ stale: true });
  });
});

describe('GET /api/delays', () => {
  const services = [
    service('bus-on-time', 'bus', 'on_time', 30),
    service('train-very-late', 'train', 'very_late', 1080),
    service('bus-cancelled', 'bus', 'cancelled', null),
    service('ferry-late', 'ferry', 'late', 540),
    service('bus-late', 'bus', 'late', 600),
  ];
  const app = createApp({
    store: storeWith(snapshotOf(services)),
    feedSource: 'fixture',
    assistant: null,
    stops: null,
  });

  async function tripIds(path: string): Promise<string[]> {
    const response = await request(app).get(path);
    expect(response.status).toBe(200);
    return (response.body as DelaysPage).services.map((item) => item.tripId);
  }

  it('answers 503 before the first poll', async () => {
    const empty = createApp({
      store: storeWith(null, true),
      feedSource: 'fixture',
      assistant: null,
      stops: null,
    });

    const response = await request(empty).get('/api/delays');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'no feed data yet' });
  });

  it('lists every service, worst delay first', async () => {
    expect(await tripIds('/api/delays')).toEqual([
      'train-very-late',
      'bus-late',
      'ferry-late',
      'bus-on-time',
      'bus-cancelled',
    ]);
  });

  it('gives each service in full', async () => {
    const response = await request(app).get('/api/delays?limit=1');

    expect(response.body).toEqual({
      total: 5,
      services: [service('train-very-late', 'train', 'very_late', 1080)],
    });
  });

  it('filters by mode and status and cuts the list at the limit', async () => {
    expect(await tripIds('/api/delays?mode=bus')).toEqual([
      'bus-late',
      'bus-on-time',
      'bus-cancelled',
    ]);
    expect(await tripIds('/api/delays?status=late')).toEqual(['bus-late', 'ferry-late']);
    expect(await tripIds('/api/delays?mode=bus&status=late')).toEqual(['bus-late']);
    expect(await tripIds('/api/delays?limit=2')).toEqual(['train-very-late', 'bus-late']);
  });

  it('searches the route and stop names with q', async () => {
    expect(await tripIds('/api/delays?q=ROUTE%201&mode=ferry')).toEqual(['ferry-late']);
    expect(await tripIds('/api/delays?q=nowhere')).toEqual([]);
    expect(await tripIds('/api/delays?route=ROUTE&mode=ferry')).toEqual(['ferry-late']);
    expect(await tripIds('/api/delays?route=route&stop=nowhere')).toEqual([]);
  });

  it('sorts by the column in sort, in the direction in order', async () => {
    expect(await tripIds('/api/delays?sort=delay&order=asc&mode=bus')).toEqual([
      'bus-on-time',
      'bus-late',
      'bus-cancelled',
    ]);
    expect(await tripIds('/api/delays?sort=mode&order=desc&limit=1')).toEqual(['train-very-late']);
  });

  it('treats an empty value as not set', async () => {
    expect(await tripIds('/api/delays?mode=&status=&limit=')).toHaveLength(5);
  });

  it('ignores query names it does not know', async () => {
    expect(await tripIds('/api/delays?colour=red')).toHaveLength(5);
  });

  it.each([
    ['mode=plane', 'mode must be one of bus, train, ferry'],
    ['mode=bus&mode=train', 'mode must be one of bus, train, ferry'],
    ['status=lost', 'status must be one of early, on_time, late, very_late, cancelled, unknown'],
    [`q=${'x'.repeat(51)}`, 'q must be text of at most 50 characters'],
    ['q=a&q=b', 'q must be text of at most 50 characters'],
    [`route=${'x'.repeat(51)}`, 'route must be text of at most 50 characters'],
    ['stop=a&stop=b', 'stop must be text of at most 50 characters'],
    ['sort=colour', 'sort must be one of route, mode, status, delay, stop'],
    ['order=up', 'order must be one of asc, desc'],
    ['limit=0', 'limit must be a whole number above 0'],
    ['limit=-1', 'limit must be a whole number above 0'],
    ['limit=1.5', 'limit must be a whole number above 0'],
    ['limit=ten', 'limit must be a whole number above 0'],
  ])('answers 400 for %s', async (query, error) => {
    const response = await request(app).get(`/api/delays?${query}`);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error });
  });

  it('names every bad value in one error', async () => {
    const response = await request(app).get('/api/delays?mode=plane&limit=0');

    expect(response.body).toEqual({
      error: 'mode must be one of bus, train, ferry; limit must be a whole number above 0',
    });
  });

  it('checks the query before it checks for data', async () => {
    const empty = createApp({
      store: storeWith(null, true),
      feedSource: 'fixture',
      assistant: null,
      stops: null,
    });

    const response = await request(empty).get('/api/delays?mode=plane');

    expect(response.status).toBe(400);
  });
});

describe('GET /api/routes/:routeId', () => {
  function onRoute(tripId: string, routeId: string, delaySeconds: number): ServiceDelay {
    return { ...service(tripId, 'bus', 'on_time', delaySeconds), routeId, routeName: 'NX1' };
  }

  const services = [
    onRoute('nx1-a', 'NX1-901', 30),
    onRoute('70-a', '70-901', 600),
    onRoute('nx1-b', 'NX1-901', 240),
  ];
  const app = createApp({
    store: storeWith(snapshotOf(services)),
    feedSource: 'fixture',
    assistant: null,
    stops: null,
  });

  it('answers 503 before the first poll', async () => {
    const empty = createApp({
      store: storeWith(null, true),
      feedSource: 'fixture',
      assistant: null,
      stops: null,
    });

    const response = await request(empty).get('/api/routes/NX1-901');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'no feed data yet' });
  });

  it('gives the route and its running services, worst delay first', async () => {
    const response = await request(app).get('/api/routes/NX1-901');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      routeId: 'NX1-901',
      routeName: 'NX1',
      mode: 'bus',
      services: [onRoute('nx1-b', 'NX1-901', 240), onRoute('nx1-a', 'NX1-901', 30)],
      lines: [],
    });
  });

  it('adds the lines of the route when a timetable is loaded', async () => {
    const line = { headsign: 'Albany to Britomart', stops: [], services: [] };
    const asked: string[] = [];
    const withLines = createApp({
      store: storeWith(snapshotOf(services)),
      feedSource: 'fixture',
      assistant: null,
      stops: {
        search: () => [],
        stop: () => undefined,
        departures: () => [],
        connections: () => [],
        lines: (routeId) => {
          asked.push(routeId);
          return [line];
        },
        waits: () => [],
        cancellations: () => [],
        coverage: () => null,
      },
    });

    const response = await request(withLines).get('/api/routes/NX1-901');

    expect(asked).toEqual(['NX1-901']);
    expect(response.body).toMatchObject({ routeId: 'NX1-901', lines: [line] });
  });

  it('answers 404 for a route with no running service', async () => {
    const response = await request(app).get('/api/routes/WEST-901');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'no running services on this route' });
  });
});

describe('unknown paths', () => {
  it('answer 404 with an error body', async () => {
    const app = createApp({
      store: storeWith(null),
      feedSource: 'fixture',
      assistant: null,
      stops: null,
    });

    const response = await request(app).get('/api/nothing-here');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'not found' });
  });
});

describe('POST /api/ask', () => {
  const answer: AskResponse = {
    answer: 'Two buses are cancelled.',
    steps: [{ tool: 'list_delays', input: { status: 'cancelled' }, summary: '2 services' }],
    model: 'claude-test',
    usage: { inputTokens: 900, outputTokens: 40 },
    feedSource: 'fixture',
    feedTimestamp: '2026-11-19T19:00:00.000Z',
  };

  function setup(assistant: Assistant | null) {
    return createApp({
      store: storeWith(snapshotOf()),
      feedSource: 'fixture',
      assistant,
      stops: null,
    });
  }

  function answering() {
    const questions: string[] = [];
    const assistant: Assistant = {
      ask: (question) => {
        questions.push(question);
        return Promise.resolve(answer);
      },
    };
    return { assistant, questions };
  }

  function failing(failure: AskFailure, message: string): Assistant {
    return { ask: () => Promise.reject(new AskError(failure, message)) };
  }

  it('answers a question', async () => {
    const { assistant, questions } = answering();

    const response = await request(setup(assistant))
      .post('/api/ask')
      .send({ question: 'Is anything cancelled?' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(answer);
    expect(questions).toEqual(['Is anything cancelled?']);
  });

  it('trims the question', async () => {
    const { assistant, questions } = answering();

    await request(setup(assistant)).post('/api/ask').send({ question: '  Are trains late? ' });

    expect(questions).toEqual(['Are trains late?']);
  });

  it.each([
    ['no question', {}],
    ['an empty question', { question: '   ' }],
    ['a question that is not text', { question: 7 }],
    ['a question over 300 characters', { question: 'a'.repeat(301) }],
  ])('answers 400 to %s', async (_name, body) => {
    const { assistant, questions } = answering();

    const response = await request(setup(assistant)).post('/api/ask').send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'question must be text of 1 to 300 characters' });
    expect(questions).toEqual([]);
  });

  it('takes a question of 300 characters', async () => {
    const { assistant } = answering();

    const response = await request(setup(assistant))
      .post('/api/ask')
      .send({ question: 'a'.repeat(300) });

    expect(response.status).toBe(200);
  });

  it('answers 400 to a body that is not JSON', async () => {
    const response = await request(setup(answering().assistant))
      .post('/api/ask')
      .set('Content-Type', 'application/json')
      .send('{"question": ');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'the request body could not be read' });
  });

  it('answers 413 to a body over 2 kB', async () => {
    const response = await request(setup(answering().assistant))
      .post('/api/ask')
      .send({ question: 'a', padding: 'b'.repeat(3000) });

    expect(response.status).toBe(413);
  });

  it('answers 503 when no key is set', async () => {
    const response = await request(setup(null)).post('/api/ask').send({ question: 'Anything?' });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'the assistant is not set up' });
  });

  it.each([
    ['no_data', 503],
    ['limit', 429],
    ['failed', 502],
  ] as const)('answers a %s failure with %i', async (failure, status) => {
    const app = setup(failing(failure, 'the reason'));

    const response = await request(app).post('/api/ask').send({ question: 'Anything?' });

    expect(response.status).toBe(status);
    expect(response.body).toEqual({ error: 'the reason' });
  });

  it('answers 500 without the reason when something else breaks', async () => {
    const app = setup({ ask: () => Promise.reject(new Error('secret detail')) });

    const response = await request(app).post('/api/ask').send({ question: 'Anything?' });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'the API failed' });
  });
});

describe('GET /api/health with an assistant', () => {
  it('reports that questions can be asked', async () => {
    const assistant: Assistant = { ask: () => Promise.reject(new Error('not called')) };
    const app = createApp({
      store: storeWith(snapshotOf()),
      feedSource: 'at',
      assistant,
      stops: null,
    });

    expect((await request(app).get('/api/health')).body).toMatchObject({
      assistant: true,
      timetable: false,
      timetableCoverage: null,
    });
  });
});

describe('stop routes', () => {
  const albany = { stopId: '4227-x', code: '4227', name: 'Stop C Albany Bus Station' };
  const departure = {
    tripId: 't1',
    routeId: 'NX1-1',
    routeName: 'NX1',
    mode: 'bus' as const,
    headsign: 'Albany to Britomart',
    scheduledAt: '2026-11-19T19:10:00.000Z',
    expectedAt: '2026-11-19T19:14:00.000Z',
    delaySeconds: 240,
    status: 'on_time' as const,
    live: true,
    gapSeconds: null,
    scheduledGapSeconds: null,
    cancelledInGap: 0,
  };

  const wait: RouteWait = {
    routeId: '70-205',
    routeName: '70',
    mode: 'bus',
    headsign: 'Britomart To Botany',
    waitSeconds: 492,
    scheduledWaitSeconds: 300,
    excessSeconds: 192,
    longestGapSeconds: 1080,
    services: 3,
    cancelled: 0,
  };

  const cancellation: Cancellation = {
    tripId: 't9',
    routeId: '70-205',
    routeName: '70',
    mode: 'bus',
    headsign: 'Britomart To Botany',
    startsAt: '2026-11-19T19:10:00.000Z',
    longestWaitSeconds: 600,
    stranded: 0,
    stops: [
      {
        stop: albany,
        scheduledAt: '2026-11-19T19:10:00.000Z',
        next: { tripId: 't10', scheduledAt: '2026-11-19T19:20:00.000Z', expectedAt: null },
        waitSeconds: 600,
      },
    ],
  };

  function setup(snapshot: Snapshot | null = snapshotOf()) {
    const asked: { stopId: string; routePrefix: string | undefined }[] = [];
    const changes: { stopId: string; from: string; to: string }[] = [];
    const stops: StopBoard = {
      search: (text) => (text === 'albany' ? [albany] : []),
      stop: (stopId) => (stopId === albany.stopId ? albany : undefined),
      departures: (stopId, _snapshot, query) => {
        asked.push({ stopId, routePrefix: query?.routePrefix });
        return [departure];
      },
      connections: (stopId, _snapshot, query) => {
        changes.push({ stopId, ...query });
        return [{ arrival: departure, onward: [] }];
      },
      lines: () => [],
      waits: () => [wait],
      cancellations: () => [cancellation],
      coverage: () => ({ services: 40, missing: 6 }),
    };
    const app = createApp({ store: storeWith(snapshot), feedSource: 'at', assistant: null, stops });
    return { app, asked, changes };
  }

  it('reports the timetable on health, with how many running trips it does not have', async () => {
    expect((await request(setup().app).get('/api/health')).body).toMatchObject({
      timetable: true,
      timetableCoverage: { services: 40, missing: 6 },
    });
  });

  it('gives no coverage on health before the first poll', async () => {
    expect((await request(setup(null).app).get('/api/health')).body).toMatchObject({
      timetable: true,
      timetableCoverage: null,
    });
  });

  it('searches the stops with q, trimmed', async () => {
    const response = await request(setup().app).get('/api/stops?q=%20albany%20');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ stops: [albany] });
  });

  it.each(['/api/stops', '/api/stops?q=', '/api/stops?q=%20', `/api/stops?q=${'x'.repeat(51)}`])(
    'answers 400 for %s',
    async (path) => {
      const response = await request(setup().app).get(path);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'q must be text of 1 to 50 characters' });
    },
  );

  it('gives the departures at a stop with the stop and the feed time', async () => {
    const { app, asked } = setup();

    const response = await request(app).get('/api/stops/4227-x/departures');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      stop: albany,
      feedTimestamp: '2026-11-19T19:00:00.000Z',
      departures: [departure],
    });
    expect(asked).toEqual([{ stopId: '4227-x', routePrefix: '' }]);
  });

  it('passes the route on', async () => {
    const { app, asked } = setup();

    await request(app).get('/api/stops/4227-x/departures?route=NX');

    expect(asked).toEqual([{ stopId: '4227-x', routePrefix: 'NX' }]);
  });

  it('answers 400 for a route that is too long', async () => {
    const response = await request(setup().app).get(
      `/api/stops/4227-x/departures?route=${'x'.repeat(51)}`,
    );

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'route must be text of at most 50 characters' });
  });

  it('answers 404 for a stop it does not know', async () => {
    const response = await request(setup().app).get('/api/stops/nope/departures');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'no stop with this id' });
  });

  it('answers 503 before the first poll', async () => {
    const response = await request(setup(null).app).get('/api/stops/4227-x/departures');

    expect(response.status).toBe(503);
  });

  it('gives the average waits with the feed time', async () => {
    const response = await request(setup().app).get('/api/waits');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ feedTimestamp: '2026-11-19T19:00:00.000Z', routes: [wait] });
  });

  it('answers 503 for the waits before the first poll', async () => {
    expect((await request(setup(null).app).get('/api/waits')).status).toBe(503);
  });

  it('gives the cancellations with the feed time and the count of every cancelled service', async () => {
    const snapshot = snapshotOf();
    const total = snapshot.services.filter((service) => service.status === 'cancelled').length;

    const response = await request(setup(snapshot).app).get('/api/cancellations');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      feedTimestamp: '2026-11-19T19:00:00.000Z',
      total,
      cancellations: [cancellation],
    });
  });

  it('answers 503 for the cancellations before the first poll', async () => {
    expect((await request(setup(null).app).get('/api/cancellations')).status).toBe(503);
  });

  it('gives the connections at a stop for the two routes, trimmed', async () => {
    const { app, changes } = setup();

    const response = await request(app).get('/api/stops/4227-x/connections?from=%20NX1&to=83');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      stop: albany,
      feedTimestamp: '2026-11-19T19:00:00.000Z',
      connections: [{ arrival: departure, onward: [] }],
    });
    expect(changes).toEqual([{ stopId: '4227-x', from: 'NX1', to: '83' }]);
  });

  it.each(['', '?from=NX1', '?to=83', '?from=%20&to=83', `?from=NX1&to=${'x'.repeat(51)}`])(
    'answers 400 for connections asked with %s',
    async (query) => {
      const response = await request(setup().app).get(`/api/stops/4227-x/connections${query}`);

      expect(response.status).toBe(400);
    },
  );

  it('answers 404 for connections at a stop it does not know, and 503 before the first poll', async () => {
    const path = '/connections?from=NX1&to=83';

    expect((await request(setup().app).get(`/api/stops/nope${path}`)).status).toBe(404);
    expect((await request(setup(null).app).get(`/api/stops/4227-x${path}`)).status).toBe(503);
  });

  it('answers 503 on the stop routes when no timetable is loaded', async () => {
    const app = createApp({
      store: storeWith(snapshotOf()),
      feedSource: 'at',
      assistant: null,
      stops: null,
    });

    for (const path of [
      '/api/stops?q=albany',
      '/api/stops/4227-x/departures',
      '/api/stops/4227-x/connections?from=NX1&to=83',
      '/api/waits',
      '/api/cancellations',
    ]) {
      const response = await request(app).get(path);
      expect(response.status).toBe(503);
      expect(response.body).toEqual({ error: 'the timetable is not loaded' });
    }
  });
});
