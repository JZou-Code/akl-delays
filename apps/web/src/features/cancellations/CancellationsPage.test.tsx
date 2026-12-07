import type { Cancellation, Cancellations } from '@akl-delays/shared';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { FetchProvider, type Fetch } from '../../api/index.ts';
import { formatTime } from '../../components/index.ts';
import { CancellationsPage } from './CancellationsPage.tsx';

const cancellation: Cancellation = {
  tripId: 't2',
  routeId: '70-205',
  routeName: '70',
  mode: 'bus',
  headsign: 'Britomart To Botany Via Panmure',
  startsAt: '2026-11-29T19:10:00.000Z',
  longestWaitSeconds: 660,
  stranded: 0,
  stops: [
    {
      stop: { stopId: 's1', code: '1001', name: 'Stop A' },
      scheduledAt: '2026-11-29T19:10:00.000Z',
      next: {
        tripId: 't3',
        scheduledAt: '2026-11-29T19:20:00.000Z',
        expectedAt: '2026-11-29T19:20:00.000Z',
      },
      waitSeconds: 600,
    },
    {
      stop: { stopId: 's2', code: '1002', name: 'Stop B' },
      scheduledAt: '2026-11-29T19:15:00.000Z',
      next: {
        tripId: 't3',
        scheduledAt: '2026-11-29T19:25:00.000Z',
        expectedAt: '2026-11-29T19:26:00.000Z',
      },
      waitSeconds: 660,
    },
  ],
};

function renderPage(response: () => Response) {
  const fetch = vi.fn<Fetch>(() => Promise.resolve(response()));
  render(
    <FetchProvider fetch={fetch}>
      <MemoryRouter>
        <CancellationsPage />
      </MemoryRouter>
    </FetchProvider>,
  );
  return fetch;
}

function answering(cancellations: Cancellation[], total = cancellations.length) {
  const body: Cancellations = { feedTimestamp: '2026-11-29T20:00:00.000Z', total, cancellations };
  return () => Response.json(body);
}

describe('CancellationsPage', () => {
  it('lists a cancelled service with the stops it leaves waiting and for how long', async () => {
    const fetch = renderPage(answering([cancellation], 3));

    const link = await screen.findByRole('link', { name: '70' });
    expect(link).toHaveAttribute('href', '/routes/70-205');
    const row = link.closest('li')!;
    expect(row).toHaveTextContent(
      `The ${formatTime('2026-11-29T19:10:00.000Z')} 70 to Botany Via Panmure`,
    );
    expect(row).toHaveTextContent('Up to 11 min wait');
    const runs = within(row).getAllByRole('listitem');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toHaveTextContent('Stop A to Stop B, 2 stops');
    expect(runs[0]).toHaveTextContent('The next one comes 10 to 11 min after this one was due.');
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/cancellations');
  });

  it('says how many cancelled services are listed out of all of them', async () => {
    renderPage(answering([cancellation], 3));

    expect(
      await screen.findByText('1 of 3 cancelled services still leave riders waiting.'),
    ).toBeInTheDocument();
  });

  it('says so when nothing is cancelled', async () => {
    renderPage(answering([]));

    expect(await screen.findByText('No service is cancelled right now.')).toBeInTheDocument();
  });

  it('says only the same route is counted', () => {
    renderPage(answering([]));

    expect(screen.getByRole('button', { name: 'About this list' })).toHaveAccessibleDescription(
      /Another route that calls at the same stops is not counted/,
    );
  });

  it('says it is waiting when the API has no data yet', async () => {
    renderPage(() => Response.json({ error: 'no feed data yet' }, { status: 503 }));

    expect(
      await screen.findByText('Waiting for the first data from the feed.'),
    ).toBeInTheDocument();
  });
});
