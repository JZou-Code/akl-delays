// AT writes a trip as "Botany To Britomart Via Panmure". A rider at a stop wants where it goes.
// A train's or a ferry's place ends with a platform or pier number, as in "Swanson 1 Via Waitemata 4".
// The number means nothing at the stop the rider is at, so it is left out. "Pier 6" is a name and stays.
export function destination(headsign: string | null): string {
  if (headsign === null) return 'Unknown';
  const to = headsign.toLowerCase().lastIndexOf(' to ');
  const place = to === -1 ? headsign : headsign.slice(to + 4);
  return place
    .replace(/(?<!\bPier) \d(?= |,|$)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}
