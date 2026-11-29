import type { RouteLine } from '@akl-delays/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RouteLines } from './RouteLines.tsx';

const line: RouteLine = {
  headsign: 'Botany To Britomart Via Panmure',
  stops: [
    { stopId: 'a', name: 'Botany', minutes: 0 },
    { stopId: 'b', name: 'Panmure', minutes: 15 },
    { stopId: 'c', name: 'Britomart', minutes: 60 },
  ],
  services: [{ tripId: 't1', stopIndex: 1, delaySeconds: 420, status: 'late' }],
};

describe('RouteLines', () => {
  it('draws nothing when there are no lines', () => {
    const { container } = render(<RouteLines lines={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('names the destination, the two ends and how long the line is', () => {
    render(<RouteLines lines={[line]} />);

    expect(screen.getByText(/To Britomart Via Panmure/)).toBeInTheDocument();
    expect(screen.getByText('60 min end to end')).toBeInTheDocument();
    expect(screen.getByText('Botany')).toBeInTheDocument();
    expect(screen.getByText('Britomart')).toBeInTheDocument();
  });

  it('gives the drawing a description in words', () => {
    render(<RouteLines lines={[line]} />);

    expect(
      screen.getByRole('img', {
        name: '1 service to Britomart Via Panmure, the one furthest along first. Panmure: 7 min late.',
      }),
    ).toBeInTheDocument();
  });

  it('places a service a quarter of the way along a line it is 15 of 60 minutes into', () => {
    render(<RouteLines lines={[line]} />);

    const dot = screen.getByTitle('Panmure: 7 min late');
    expect(dot).toHaveAttribute('data-status', 'late');
    expect(dot.style.getPropertyValue('--at')).toBe('25%');
  });

  it('lists the colours that are on the lines and no others', () => {
    render(<RouteLines lines={[line]} />);

    const key = screen.getByRole('list', { name: 'What the colours mean' });
    expect(key).toHaveTextContent('Late');
    expect(key).not.toHaveTextContent('Early');
  });

  it('draws one line for each direction', () => {
    render(<RouteLines lines={[line, { ...line, headsign: 'Britomart To Botany' }]} />);

    expect(screen.getAllByRole('img')).toHaveLength(2);
  });
});
