import { z } from 'zod';
import { parseRows } from './csv.ts';

export interface Stop {
  stopId: string;
  name: string | null;
  // The number on the stop's pole, such as 7136.
  code: string | null;
  // null when the file gives no place for the stop.
  lat: number | null;
  lon: number | null;
  // The station AT files the stop under, such as the one that holds stops A, B and C. null for a stop on its own.
  parentId: string | null;
}

const stopRowSchema = z.object({
  stop_id: z.string({ error: 'stop_id is missing' }).min(1, 'stop_id is empty'),
  stop_name: z.string().optional(),
  stop_code: z.string().optional(),
  stop_lat: z.string().optional(),
  stop_lon: z.string().optional(),
  parent_station: z.string().optional(),
});

function degrees(text: string | undefined): number | null {
  if (text === undefined || text.trim() === '') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function parseStops(text: string): Map<string, Stop> {
  const rows = parseRows(text, 'stops.txt', stopRowSchema);
  return new Map(
    rows.map((row) => [
      row.stop_id,
      {
        stopId: row.stop_id,
        name: row.stop_name || null,
        code: row.stop_code || null,
        lat: degrees(row.stop_lat),
        lon: degrees(row.stop_lon),
        parentId: row.parent_station || null,
      },
    ]),
  );
}
