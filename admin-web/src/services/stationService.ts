import { api } from './api';
import { normalizeStationLogoUrl } from '../utils/stationLogo';
import { transformApiIncident } from '../utils/incidentTransform';
import { Incident, PatrolOfficer, PoliceStation, StationDashboardStats } from '../types';

export interface StationDashboardData {
  station: PoliceStation;
  stats: StationDashboardStats;
}

// Transform raw API patrol officer
function transformPatrol(raw: any): PatrolOfficer {
  return {
    id: String(raw.id),
    userId: String(raw.user_id || ''),
    badgeNumber: raw.badge_number,
    officerName: raw.officer_name || raw.user?.full_name || 'Officer',
    mobileNumber: raw.user?.mobile_number,
    stationId: String(raw.police_station_id || ''),
    stationName: raw.police_station?.station_name || 'Station',
    unitName: raw.patrol_unit_name,
    availabilityStatus: raw.availability_status,
    currentLatitude: raw.current_latitude ? Number(raw.current_latitude) : undefined,
    currentLongitude: raw.current_longitude ? Number(raw.current_longitude) : undefined,
    locationAccuracy: raw.location_accuracy ? Number(raw.location_accuracy) : undefined,
    locationUpdatedAt: raw.location_updated_at,
  };
}

// Transform raw station to PoliceStation
function transformStation(raw: any): PoliceStation {
  return {
    id: String(raw.id),
    stationName: raw.station_name || raw.name || '',
    stationCode: raw.station_code || '',
    address: raw.address || '',
    contactNumber: raw.contact_number || '',
    logoUrl: normalizeStationLogoUrl(raw.logo_url) || null,
    latitude: Number(raw.latitude || 0),
    longitude: Number(raw.longitude || 0),
    totalPatrols: raw.total_patrols || 0,
    availablePatrols: raw.available_patrols || 0,
    activeIncidents: raw.active_incidents || 0,
  };
}

export const stationService = {
  async getDashboard(): Promise<StationDashboardData> {
    const res = await api.get('/station/dashboard');
    const data = res.data.data;
    return {
      station: transformStation(data.station),
      stats: data.stats as StationDashboardStats,
    };
  },

  async getIncidents(status?: string): Promise<Incident[]> {
    const params: Record<string, string> = {};
    if (status) params.status = status;
    const res = await api.get('/station/incidents', { params });
    const items = res.data.data || [];
    return items.map(transformApiIncident);
  },

  async getIncidentDetail(id: string): Promise<Incident> {
    const res = await api.get(`/station/incidents/${id}`);
    return transformApiIncident(res.data.data);
  },

  async createPhoneReport(payload: CreatePhoneReportPayload): Promise<Incident> {
    const res = await api.post('/station/incidents/phone-report', payload);
    return transformApiIncident(res.data.data);
  },

  async getPatrols(): Promise<PatrolOfficer[]> {
    const res = await api.get('/station/patrols');
    const items = res.data.data || [];
    return items.map(transformPatrol);
  },

  async getProfile() {
    const res = await api.get('/station/profile');
    return res.data.data;
  },

  async updateProfile(payload: UpdateStationProfilePayload) {
    const res = await api.put('/station/profile', payload);
    return res.data.data;
  },

  async dispatchPatrol(incidentId: string, patrolId: number | string): Promise<Incident> {
    const res = await api.post(`/station/incidents/${incidentId}/dispatch`, { patrol_id: patrolId });
    return transformApiIncident(res.data.data);
  },

  async receiveIncident(incidentId: string): Promise<Incident> {
    const res = await api.post(`/station/incidents/${incidentId}/receive`);
    return transformApiIncident(res.data.data);
  },

  /** Fetch incoming unacknowledged alerts (NEW + NOTIFIED with accepted_at = null). */
  async getIncomingAlerts(): Promise<Incident[]> {
    const res = await api.get('/station/incoming-alerts');
    const items = res.data.data || [];
    return items.map(transformApiIncident);
  },

  // Used by Admin and Station pages
  async getStations(): Promise<PoliceStation[]> {
    const isStation = typeof window !== 'undefined' && window.location.pathname.startsWith('/station');
    const endpoint = isStation ? '/station/stations' : '/admin/stations';
    const res = await api.get(endpoint);
    const items = res.data.data || [];
    return items.map(transformStation);
  },

  async createStation(payload: CreateStationPayload): Promise<PoliceStation> {
    const res = await api.post('/admin/stations', payload);
    return transformStation(res.data.data);
  },
};

export interface CreateStationPayload {
  station_name: string;
  station_code: string;
  address: string;
  contact_number: string;
  email: string;
  password: string;
  latitude?: number;
  longitude?: number;
  status?: string;
  logo_data?: string;
}

export interface UpdateStationProfilePayload {
  station_name: string;
  station_code: string;
  address: string;
  email?: string;
  password?: string;
  contact_number: string;
  latitude: number;
  longitude: number;
  logo_data?: string;
}

export interface CreatePhoneReportPayload {
  caller_name?: string;
  caller_phone?: string;
  emergency_type: 'CRIME_POLICE' | 'MEDICAL' | 'FIRE_RESCUE';
  barangay?: string;
  landmark?: string;
  latitude: number;
  longitude: number;
  description: string;
  reported_at?: string;
  patrol_id?: number;
}
