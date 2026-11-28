/**
 * PNP EmergencyLink — Police Station Insignia & Logo Resolver
 *
 * Maps official station codes & names to their corresponding seals:
 *   - CTOC, HQ & Command Center: Butuan City Police Office Official Seal
 *   - BCPS1: Butuan City Police Station 1 Seal
 *   - BCPS2: Butuan City Police Station 2 Seal
 *   - BCPS3: Butuan City Police Station 3 (Brgy. Bayanihan) Seal
 *   - BCPS4: Butuan City Police Station 4 Seal
 *   - BCPS5: Butuan City Police Station 5 (Brgy. San Mateo) Seal
 */

export function getStationLogo(stationCode?: string, stationName?: string): string {
  const code = (stationCode || '').toUpperCase().trim();
  const name = (stationName || '').toUpperCase().trim();

  if (code.includes('HQ') || name.includes('HQ') || name.includes('CTOC') || name.includes('COMMAND CENTER')) {
    return '/stations/bcpo-hq.png';
  }
  if (code.includes('PS1') || name.includes('BCPS1') || name.includes('STATION 1') || name.includes('STATION-1')) {
    return '/stations/bcps1.png';
  }
  if (code.includes('PS2') || name.includes('BCPS2') || name.includes('STATION 2') || name.includes('STATION-2')) {
    return '/stations/bcps2.png';
  }
  if (code.includes('PS3') || name.includes('BCPS3') || name.includes('STATION 3') || name.includes('STATION-3') || name.includes('BAYANIHAN')) {
    return '/stations/bcps3.png';
  }
  if (code.includes('PS4') || name.includes('BCPS4') || name.includes('STATION 4') || name.includes('STATION-4') || name.includes('AMPAYON')) {
    return '/stations/bcps4.png';
  }
  if (code.includes('PS5') || name.includes('BCPS5') || name.includes('STATION 5') || name.includes('STATION-5') || name.includes('SAN MATEO')) {
    return '/stations/bcps5.png';
  }

  return '/stations/command-center.png';
}

