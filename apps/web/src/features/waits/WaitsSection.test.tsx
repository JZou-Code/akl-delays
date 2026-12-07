import type { RouteWait, Waits } from '@akl-delays/shared';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { FetchProvider, type Fetch } from '../../api/index.ts';
import { WaitsSection } from './WaitsSection.tsx';

const wait: RouteWait = {
  routeId: '70-205',
  routeName: '70',
  mode: 'bus',
  headsign: 'Britomart To Botany Via Panmure',
  waitSeconds: 492,
  scheduledWaitSeconds: 300,
  excessSeconds: 192,
  longestGapSeconds: 1080,
  services: 3,
  cancelled: 0,
};

function renderSection(response: () => Response) {
  const fetch = vi.fn<Fetch>(() => Promise.resolve(response()));
  render(
    <FetchProvider fetch={fetch}>
      <MemoryRouter>
        <WaitsSection />
      </MemoryRouter>
    </FetchProvider>,
  );
  return fetch;
}

function answering(routes: RouteWait[]) {
  const body: Waits = { feedTimestamp: '2026-11-29T20:00:00.000Z', routes };
  return () => Response.json(body);
}

describe('WaitsSection', () => {
  it('lists a route with its average wait, the timetable wait and the extra', async () => {
    const fetch = renderSection(answering([wait]));

    const link = await screen.findByRole('link', { name: '70' });
    expect(link).toHaveAttribute('href', '/routes/70-205');
    const row = link.closest('li');
    expect(row).toHaveTextContent('70 to Botany Via Panmure');
    expect(row).toHaveTextContent('Average wait 8 min. The timetable gives 5 min.');
    expect(row).toHaveTextContent('3 min extra');
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/waits');
  });

  it('says the figure is an average over riders who turn up at random, not one rider', async () => {
    renderSection(answering([wait]));

    await screen.findByRole('link', { name: '70' });
    expect(screen.getByRole('button', { name: 'About these waits' })).toHaveAccessibleDescription(
      /It is an average over such riders, not the wait of any one rider\./,
    );
  });

  it('says so when no frequent route has a longer wait', async () => {
    renderSection(answering([{ ...wait, excessSeconds: 20 }]));

    expect(
      await screen.findByText(
        'No frequent route has an average wait a minute longer than its timetable gives.',
      ),
    ).toBeInTheDocument();
  });

  it('shows nothing when the API has no timetable or no data yet', async () => {
    const fetch = renderSection(() =>
      Response.json({ error: 'the timetable is not loaded' }, { status: 503 }),
    );

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalled();
      expect(screen.queryByRole('heading', { name: 'Longest waits now' })).not.toBeInTheDocument();
    });
  });
});
