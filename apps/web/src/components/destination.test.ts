import { describe, expect, it } from 'vitest';
import { destination } from './destination.ts';

describe('destination', () => {
  it.each([
    ['Britomart (Lower Albert St) To Hibiscus Coast Station', 'Hibiscus Coast Station'],
    ['Red Hill to Papakura Shops', 'Papakura Shops'],
    ['Takapuna To Massey University Via Browns Bay', 'Massey University Via Browns Bay'],
    ['Devonport', 'Devonport'],
    ['Manukau 1 To Swanson 1 Via Waitemata 4', 'Swanson Via Waitemata'],
    ['Otahuhu 2 To  Manukau 2', 'Manukau'],
    ['Newmarket 2 Anti Clockwise To Pukekohe 1 Via NKT 4, PPK 1', 'Pukekohe Via NKT, PPK'],
    ['Waiheke Island 1 To Downtown Pier 11 Via Devonport 2', 'Downtown Pier 11 Via Devonport'],
    ['Half Moon Bay To Downtown Pier 5', 'Downtown Pier 5'],
    ['Papakura 3 Clockwise To Newmarket 2 Via NKT1', 'Newmarket Via NKT1'],
  ])('reads %s as %s', (headsign, to) => {
    expect(destination(headsign)).toBe(to);
  });

  it('says Unknown with no headsign', () => {
    expect(destination(null)).toBe('Unknown');
  });
});
