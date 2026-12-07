// AT ends a train's or a ferry's destination with a platform or pier number, as in "Swanson 1 Via Waitemata 4",
// and names the way it goes. Services of one route that end at the same place are one choice for a rider,
// so the key is the place alone.
export function placeKey(headsign: string | null): string {
  if (headsign === null) return '';
  const lower = headsign.toLowerCase();
  const to = lower.lastIndexOf(' to ');
  const place = to === -1 ? lower : lower.slice(to + 4);
  return (place.split(/ via | direct\b| \(/)[0] ?? '').replace(/\s+\d+$/, '').trim();
}
