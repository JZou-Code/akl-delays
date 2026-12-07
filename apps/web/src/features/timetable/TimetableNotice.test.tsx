import type { Health, TimetableCoverage } from '@akl-delays/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FetchProvider, type Fetch } from '../../api/index.ts';
import { TimetableNotice } from './TimetableNotice.tsx';

function renderNotice(timetableCoverage: TimetableCoverage | null) {
  const health: Health = {
    ok: true,
    feedSource: 'at',
    lastFetchedAt: '2026-11-29T20:00:00.000Z',
    assistant: false,
    timetable: timetableCoverage !== null,
    timetableCoverage,
  };
  const fetch = vi.fn<Fetch>(() => Promise.resolve(Response.json(health)));
  render(
    <FetchProvider fetch={fetch}>
      <TimetableNotice />
    </FetchProvider>,
  );
  return fetch;
}

describe('TimetableNotice', () => {
  it('says the timetable is out of date when many running services are not in it', async () => {
    const fetch = renderNotice({ services: 604, missing: 68 });

    expect(await screen.findByRole('status')).toHaveTextContent(
      'The timetable on the server is out of date. 68 of 604 running services are not in it.',
    );
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/health');
  });

  it('shows nothing when the timetable has the running services', async () => {
    const fetch = renderNotice({ services: 604, missing: 2 });

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalled();
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows nothing with no timetable', async () => {
    const fetch = renderNotice(null);

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalled();
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
