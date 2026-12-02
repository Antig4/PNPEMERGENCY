/**
 * PNP EmergencyLink — Police Station Insignia & Logo Resolver
 *
 * Prioritizes custom uploaded station logos persisted in backend storage,
 * falling back to built-in official BCPO / BCPS1–BCPS6 station seals.
 */
import { API_ORIGIN } from './apiUrl';

const CUSTOM_LOGO_REGEX = /(?:^|\/)(?:api\/station-logos|storage\/stations\/custom)\/([^/?#]+)/i;

export function normalizeStationLogoUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('data:')) {
    return trimmed;
  }

  const match = trimmed.match(CUSTOM_LOGO_REGEX);
  if (match) {
    return `${API_ORIGIN}/api/station-logos/${match[1]}`;
  }

  return trimmed;
}

export function getStationLogo(
  stationCode?: string,
  stationName?: string,
  customLogoUrl?: string | null
): string {
  const custom = normalizeStationLogoUrl(customLogoUrl);
  if (custom) {
    return custom;
  }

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
  if (code.includes('PS6') || name.includes('BCPS6') || name.includes('STATION 6') || name.includes('STATION-6') || name.includes('LOS ANGELES')) {
    return '/stations/bcps6.png';
  }

  return '/stations/command-center.png';
}
