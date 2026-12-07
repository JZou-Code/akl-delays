import { describe, expect, it } from 'vitest';
import { placeKey } from './place.ts';

describe('placeKey', () => {
  it.each([
    ['Manukau 1 To Swanson 1 Via Waitemata 4', 'swanson'],
    ['Manukau 2 to Swanson 2 Via Waitemata 4', 'swanson'],
    ['Sylvia Park 1 To Henderson 2 Via Waitemata 4', 'henderson'],
    ['Newmarket 2 Anti Clockwise To Pukekohe 1 Via NKT 4, PPK 1', 'pukekohe'],
    ['Pukekohe 3 To Newmarket 1 Via Papakura 3 Direct (No CRL)', 'newmarket'],
    ['Newmarket 2 To Otahuhu 2 Direct', 'otahuhu'],
    ['Otahuhu 2 To  Manukau 2', 'manukau'],
    ['Downtown Pier 14 To Waiheke 3', 'waiheke'],
    ['Britomart To Botany Via Panmure', 'botany'],
    ['Takapuna To Massey University Via Browns Bay', 'massey university'],
    ['Devonport', 'devonport'],
  ])('reads %s as %s', (headsign, key) => {
    expect(placeKey(headsign)).toBe(key);
  });

  it('is empty with no headsign', () => {
    expect(placeKey(null)).toBe('');
  });
});
