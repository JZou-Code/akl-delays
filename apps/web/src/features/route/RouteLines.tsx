import type { DelayStatus, RouteLine } from '@akl-delays/shared';
import type { CSSProperties, ReactElement } from 'react';
import { destination, Help, statusLabel } from '../../components/index.ts';
import { levels, lineText, serviceText, stopPercent } from './line-text.ts';

// CSS reads the place along the line and the level from custom properties.
function place(percent: number, level = 0): CSSProperties {
  return { '--at': `${percent}%`, '--level': level } as CSSProperties;
}

function Line({ line }: { line: RouteLine }): ReactElement {
  const first = line.stops[0];
  const last = line.stops.at(-1);
  const level = levels(line);
  const top = Math.max(0, ...level);
  return (
    <figure className="line">
      <figcaption>
        To {destination(line.headsign)}
        <span className="line-length">{last?.minutes ?? 0} min end to end</span>
      </figcaption>
      <div className="line-track" role="img" aria-label={lineText(line)} style={place(0, top)}>
        {line.stops.map((stop, index) => (
          <span
            key={`${stop.stopId} ${index}`}
            className="line-tick"
            style={place(stopPercent(line, index))}
          />
        ))}
        {line.services.map((service, index) => (
          <span
            key={service.tripId}
            className="line-dot"
            data-status={service.status}
            title={serviceText(line, index)}
            style={place(stopPercent(line, service.stopIndex), level[index])}
          />
        ))}
      </div>
      <div className="line-ends">
        <span>{first?.name ?? first?.stopId ?? ''}</span>
        <span>{last?.name ?? last?.stopId ?? ''}</span>
      </div>
    </figure>
  );
}

const KEY_ORDER: readonly DelayStatus[] = ['early', 'on_time', 'late', 'very_late', 'unknown'];

// The colours in use, so a dot can be read without the table under it.
function Key({ lines }: { lines: readonly RouteLine[] }): ReactElement {
  const used = new Set(lines.flatMap((line) => line.services.map((service) => service.status)));
  return (
    <ul className="line-key" aria-label="What the colours mean">
      {KEY_ORDER.filter((status) => used.has(status)).map((status) => (
        <li key={status}>
          <span className="line-dot" data-status={status} />
          {statusLabel(status)}
        </li>
      ))}
    </ul>
  );
}

export function RouteLines({ lines }: { lines: readonly RouteLine[] }): ReactElement | null {
  if (lines.length === 0) return null;
  return (
    <div className="lines">
      {lines.map((line) => (
        <Line key={line.headsign ?? ''} line={line} />
      ))}
      <div className="help-row">
        <Key lines={lines} />
        <Help label="About this drawing">
          Each dot is a service at the last stop it reported at. Each mark is a stop, spaced by the
          timetable&apos;s minutes, so dots close together are close in time.
        </Help>
      </div>
    </div>
  );
}
