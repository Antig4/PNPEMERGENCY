import { api } from './api';
import { CommandCenterProfile } from '../types';
import { normalizeStationLogoUrl } from '../utils/stationLogo';

export const COMMAND_CENTER_UPDATED_EVENT = 'command-center-profile-updated';

export const settingsService = {
  async getCommandCenterProfile(): Promise<CommandCenterProfile> {
    const res = await api.get('/admin/settings/command-center');
    const profile = transformProfile(res.data.data);
    cacheLogo(profile.logoUrl);
    return profile;
  },

  async updateCommandCenterProfile(payload: {
    name: string;
    code: string;
    address: string;
    contactNumber: string;
    email: string;
    password?: string;
    logo?: string | null;
  }): Promise<CommandCenterProfile> {
    const res = await api.put('/admin/settings/command-center', {
      name: payload.name,
      code: payload.code,
      address: payload.address,
      contact_number: payload.contactNumber,
      email: payload.email,
      ...(payload.password ? { password: payload.password } : {}),
      ...(payload.logo ? { logo: payload.logo } : {}),
    });

    const profile = transformProfile(res.data.data);
    cacheLogo(profile.logoUrl);
    window.dispatchEvent(new CustomEvent(COMMAND_CENTER_UPDATED_EVENT, { detail: profile }));
    return profile;
  },
};

function transformProfile(raw: any): CommandCenterProfile {
  return {
    id: String(raw?.id || '1'),
    name: raw?.name || 'Butuan City Police Office - Command Center',
    code: raw?.code || 'BCPO-CC',
    address: raw?.address || 'J. Rosales Ave., Brgy. Libertad, Butuan City',
    contactNumber: raw?.contact_number || '09985987292',
    email: raw?.email || 'admin@emergencylink.ph',
    logoUrl: normalizeStationLogoUrl(raw?.logo_url) || null,
    updatedAt: raw?.updated_at || undefined,
  };
}

function cacheLogo(logoUrl?: string | null) {
  try {
    if (logoUrl) {
      localStorage.setItem('pnp_cc_logo_url', logoUrl);
    } else {
      localStorage.removeItem('pnp_cc_logo_url');
    }
  } catch {
    // Ignore storage access failures
  }
}
