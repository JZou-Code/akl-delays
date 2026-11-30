import type { Connection, Departure, OnwardService } from '@akl-delays/shared';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatTime } from '../../components/index.ts';
import { ConnectionList } from './ConnectionList.tsx';

const arrival: Departure = {
  tripId: 'in',
  routeId: '70-1',
  routeName: '70',
  mode: 'bus',
  headsign: 'Botany To Britomart Via Panmure',
  scheduledAt: '2026-11-29T20:10:00.000Z',
  expectedAt: '2026-11-29T20:17:00.000Z',
  delaySeconds: 420,
  status: 'late',
  live: true,
  gapSeconds: null,
  scheduledGapSeconds: null,
  cancelledInGap: 0,
};

const onward: OnwardService = {
  routeId: '82-1',
  routeName: '82',
  headsign: 'Panmure To Milford',
  stop: { stopId: 's2', code: '1002', name: 'Stop B Panmure Station' },
  walkSeconds: 70,
  sameStation: true,
  next: {
    tripId: 'out2',
    scheduledAt: '2026-11-29T20:35:00.000Z',
    expectedAt: '2026-11-29T20:36:00.000Z',
    live: true,
    spareSeconds: 1070,
  },
  missed: { scheduledAt: '2026-11-29T20:15:00.000Z', cancelled: false },
};

function renderList(connections: Connection[]) {
  render(<ConnectionList connections={connections} from="70" to="82" />);
}

describe('ConnectionList', () => {
  it('heads each arrival with its route, where it goes, when it arrives and how late it runs', () => {
    renderList([{ arrival, onward: [onward] }]);

    const heading = screen.getByRole('heading', { name: /70 to Britomart Via Panmure arrives/ });
    expect(heading).toHaveTextContent(formatTime('2026-11-29T20:17:00.000Z'));
    expect(heading).toHaveTextContent('7 min late');
  });

  it('gives the onward service with its time, where to board, the walk and the time to spare', () => {
    renderList([{ arrival, onward: [onward] }]);

    const item = screen.getByText('82 to Milford').closest('li');
    if (item === null) throw new Error('expected a list item');
    expect(item).toHaveTextContent(
      `Leaves ${formatTime('2026-11-29T20:36:00.000Z')} from Stop B Panmure Station, about 1 min walk.`,
    );
    expect(within(item).getByText('17 min to spare')).not.toHaveClass('change-tight');
  });

  it('says the walk is an estimate only when a change needs one', () => {
    renderList([{ arrival, onward: [onward] }]);
    expect(screen.getByText(/Walks are estimated from the straight line/)).toBeInTheDocument();
  });

  it('leaves the walk note out when every change is at the same stop', () => {
    renderList([{ arrival, onward: [{ ...onward, walkSeconds: 0 }] }]);
    expect(screen.queryByText(/Walks are estimated/)).not.toBeInTheDocument();
  });

  it('says which planned service is missed', () => {
    renderList([{ arrival, onward: [onward] }]);

    expect(
      screen.getByText(
        `The ${formatTime('2026-11-29T20:15:00.000Z')} the timetable connects with leaves before you get there.`,
      ),
    ).toBeInTheDocument();
  });

  it('marks a change with under two minutes to spare as tight', () => {
    const next = onward.next === null ? null : { ...onward.next, spareSeconds: 90 };
    renderList([{ arrival, onward: [{ ...onward, next, missed: null }] }]);

    expect(screen.getByText('Tight: 1 min to spare')).toHaveClass('change-tight');
  });

  it('says a time is from the timetable when the service has not reported', () => {
    const next = onward.next === null ? null : { ...onward.next, expectedAt: null, live: false };
    renderList([
      { arrival: { ...arrival, expectedAt: null, live: false }, onward: [{ ...onward, next }] },
    ]);

    expect(screen.getByText('timetable time, not reported yet')).toBeInTheDocument();
    expect(screen.getByText(/by the timetable\./)).toHaveTextContent(
      formatTime('2026-11-29T20:35:00.000Z'),
    );
  });

  it('says so when nothing can be caught', () => {
    renderList([{ arrival, onward: [{ ...onward, next: null }] }]);

    expect(screen.getByText('Nothing to change to in the next three hours.')).toBeInTheDocument();
  });

  it('says so when the onward route does not leave from nearby', () => {
    renderList([{ arrival, onward: [] }]);

    expect(
      screen.getByText(
        'No service on a route starting with 82 leaves from here or from a stop nearby.',
      ),
    ).toBeInTheDocument();
  });

  it('says so when nothing on the arriving route is due', () => {
    renderList([]);

    expect(
      screen.getByText(
        'No service on a route starting with 70 is due to arrive here in the next hour and a half.',
      ),
    ).toBeInTheDocument();
  });
});
