import type { Departure } from '@akl-delays/shared';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { formatTime } from '../../components/index.ts';
import { DepartureTable } from './DepartureTable.tsx';

const NOW = new Date('2026-11-19T19:00:00.000Z');

const live: Departure = {
  tripId: 't1',
  routeId: 'NX1-203',
  routeName: 'NX1',
  mode: 'bus',
  headsign: 'Britomart To Hibiscus Coast Station',
  scheduledAt: '2026-11-19T19:02:00.000Z',
  expectedAt: '2026-11-19T19:07:00.000Z',
  delaySeconds: 300,
  status: 'late',
  live: true,
  gapSeconds: null,
  scheduledGapSeconds: null,
  cancelledInGap: 0,
};

const scheduled: Departure = {
  ...live,
  tripId: 't2',
  routeId: '917-203',
  routeName: '917',
  headsign: 'Albany Station To Birkenhead Wharf',
  scheduledAt: '2026-11-19T19:20:00.000Z',
  expectedAt: null,
  delaySeconds: null,
  status: 'unknown',
  live: false,
};

const cancelled: Departure = {
  ...scheduled,
  tripId: 't3',
  status: 'cancelled',
  live: true,
};

function rowOf(departure: Departure): HTMLElement {
  render(
    <MemoryRouter>
      <DepartureTable departures={[departure]} now={NOW} />
    </MemoryRouter>,
  );
  const row = screen.getAllByRole('row')[1];
  if (row === undefined) throw new Error('expected one row');
  return row;
}

describe('DepartureTable', () => {
  it('shows a live service with its scheduled time, expected time, the wait and how late it runs', () => {
    const row = rowOf(live);

    expect(within(row).getByRole('link', { name: 'NX1' })).toHaveAttribute(
      'href',
      '/routes/NX1-203',
    );
    expect(row).toHaveTextContent('Hibiscus Coast Station');
    expect(row).not.toHaveTextContent('Britomart');
    expect(row).toHaveTextContent(formatTime(live.scheduledAt));
    expect(row).toHaveTextContent(formatTime(live.expectedAt ?? ''));
    expect(row).toHaveTextContent('in 7 min');
    expect(row).toHaveTextContent('Late');
    expect(row).toHaveTextContent('5 min late');
  });

  it('shows a service with no live data at its timetable time', () => {
    const row = rowOf(scheduled);

    expect(row).toHaveTextContent(formatTime(scheduled.scheduledAt));
    expect(row).toHaveTextContent('in 20 min');
    expect(row).toHaveTextContent('No live time');
    expect(row).toHaveTextContent('Not reported yet');
    expect(row).not.toHaveTextContent('No data');
  });

  it('shows a cancelled service with its timetable time and no wait', () => {
    const row = rowOf(cancelled);

    expect(row).toHaveTextContent(formatTime(cancelled.scheduledAt));
    expect(row).toHaveTextContent('Cancelled');
    expect(row).toHaveTextContent('Not running');
    expect(row).not.toHaveTextContent('20 min');
  });

  it('says due for a time that has come', () => {
    const row = rowOf({ ...live, expectedAt: '2026-11-19T18:58:00.000Z' });

    expect(row).toHaveTextContent('due');
  });

  it('says when a service comes long after the one before it', () => {
    const row = rowOf({ ...live, gapSeconds: 1560, scheduledGapSeconds: 600 });

    expect(
      within(row).getByText('26 min after the NX1 before it. The timetable has them 10 min apart.'),
    ).toHaveClass('gap-long');
  });

  it('says nothing about the gap when it is as the timetable has it', () => {
    const row = rowOf({ ...live, gapSeconds: 600, scheduledGapSeconds: 600 });

    expect(row).not.toHaveTextContent('before it');
  });

  it('gives the scheduled time a second time for a narrow screen', () => {
    const row = rowOf(live);

    expect(within(row).getByText(`Scheduled ${formatTime(live.scheduledAt)}`)).toHaveClass(
      'narrow-only',
    );
  });
});
