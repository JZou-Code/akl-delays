export const NEARBY_METRES = 200;
// An unhurried walk. The distance is a straight line, so the real walk is a little longer.
export const WALK_METRES_PER_SECOND = 1.2;

const EARTH_RADIUS_METRES = 6_371_000;

export interface Placed {
  stopId: string;
  lat: number | null;
  lon: number | null;
  parentId: string | null;
}

export interface Nearby {
  stopId: string;
  metres: number;
  walkSeconds: number;
  // True for the stop itself and for a stop AT files under the same station.
  sameStation: boolean;
}

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

// Over a few hundred metres the ground is flat enough to measure on.
function metresBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const x = radians(b.lon - a.lon) * Math.cos(radians((a.lat + b.lat) / 2));
  const y = radians(b.lat - a.lat);
  return Math.sqrt(x * x + y * y) * EARTH_RADIUS_METRES;
}

// The stop itself, then the stops of its station and the stops within a short walk, nearest first.
// A stop of the same station counts at any distance: AT says the two are one place to change.
export function nearbyStops(from: Placed, stops: readonly Placed[]): Nearby[] {
  const here: Nearby = { stopId: from.stopId, metres: 0, walkSeconds: 0, sameStation: true };
  const { lat, lon } = from;
  if (lat === null || lon === null) return [here];
  const others = stops.flatMap((stop): Nearby[] => {
    if (stop.stopId === from.stopId || stop.lat === null || stop.lon === null) return [];
    const metres = Math.round(metresBetween({ lat, lon }, { lat: stop.lat, lon: stop.lon }));
    const sameStation = from.parentId !== null && stop.parentId === from.parentId;
    if (!sameStation && metres > NEARBY_METRES) return [];
    return [
      {
        stopId: stop.stopId,
        metres,
        walkSeconds: Math.round(metres / WALK_METRES_PER_SECOND),
        sameStation,
      },
    ];
  });
  return [here, ...others.sort((a, b) => a.metres - b.metres)];
}
