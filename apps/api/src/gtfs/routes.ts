import type { Mode } from '@akl-delays/shared';
import { z } from 'zod';
import { parseRows } from './csv.ts';

export interface Route {
  routeId: string;
  name: string | null;
  mode: Mode | null;
}

const MODE_BY_ROUTE_TYPE: Readonly<Record<number, Mode>> = { 2: 'train', 3: 'bus', 4: 'ferry' };

export function modeFromRouteType(routeType: number): Mode | null {
  return MODE_BY_ROUTE_TYPE[routeType] ?? null;
}

const routeRowSchema = z.object({
  route_id: z.string({ error: 'route_id is missing' }).min(1, 'route_id is empty'),
  route_short_name: z.string().optional(),
  route_long_name: z.string().optional(),
  route_type: z
    .string({ error: 'route_type is missing' })
    .regex(/^\d+$/, 'route_type must be a whole number')
    .transform(Number),
});

export function parseRoutes(text: string): Map<string, Route> {
  const rows = parseRows(text, 'routes.txt', routeRowSchema);
  return new Map(
    rows.map((row) => [
      row.route_id,
      {
        routeId: row.route_id,
        name: row.route_short_name || row.route_long_name || null,
        mode: modeFromRouteType(row.route_type),
      },
    ]),
  );
}

const VERSION = /-\d+$/;

// AT ends a route id with a version, as in 355-205, and the feed moves to a new one before a downloaded
// routes.txt does. The name and the mode stay the same, so they are read from the version the file has.
export function otherVersions(routes: ReadonlyMap<string, Route>) {
  const byName = new Map<string, Route>();
  for (const route of routes.values()) {
    if (VERSION.test(route.routeId)) byName.set(route.routeId.replace(VERSION, ''), route);
  }
  return (routeId: string): Route | undefined => {
    const known = VERSION.test(routeId) ? byName.get(routeId.replace(VERSION, '')) : undefined;
    return known === undefined ? undefined : { ...known, routeId };
  };
}

const SCHOOL_ROUTE_ID = /^(S\d+[A-Z]*)-\d+$/;

// AT's routes.txt leaves out school buses. Their ids look like S050B-203 in the realtime feed.
export function schoolRoute(routeId: string): Route | undefined {
  const name = SCHOOL_ROUTE_ID.exec(routeId)?.[1];
  return name === undefined ? undefined : { routeId, name, mode: 'bus' };
}
