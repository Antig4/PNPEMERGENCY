/**
 * PNP EmergencyLink — Mobile Station Insignia & Logo Resolver
 *
 * Maps official station codes & names to local bundled image assets.
 */

export function getStationLogoAsset(stationCode?: string, stationName?: string) {
  const code = (stationCode || '').toUpperCase().trim();
  const name = (stationName || '').toUpperCase().trim();

  if (code.includes('HQ') || name.includes('HQ') || name.includes('CTOC') || name.includes('COMMAND CENTER')) {
    return require('../../assets/images/stations/bcpo-hq.png');
  }
  if (code.includes('PS1') || name.includes('BCPS1') || name.includes('STATION 1') || name.includes('STATION-1')) {
    return require('../../assets/images/stations/bcps1.png');
  }
  if (code.includes('PS2') || name.includes('BCPS2') || name.includes('STATION 2') || name.includes('STATION-2')) {
    return require('../../assets/images/stations/bcps2.png');
  }
  if (code.includes('PS3') || name.includes('BCPS3') || name.includes('STATION 3') || name.includes('STATION-3') || name.includes('BAYANIHAN')) {
    return require('../../assets/images/stations/bcps3.png');
  }
  if (code.includes('PS4') || name.includes('BCPS4') || name.includes('STATION 4') || name.includes('STATION-4') || name.includes('AMPAYON')) {
    return require('../../assets/images/stations/bcps4.png');
  }
  if (code.includes('PS5') || name.includes('BCPS5') || name.includes('STATION 5') || name.includes('STATION-5') || name.includes('SAN MATEO')) {
    return require('../../assets/images/stations/bcps5.png');
  }

  return require('../../assets/images/stations/command-center.png');
}

