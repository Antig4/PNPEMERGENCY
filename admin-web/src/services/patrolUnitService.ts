import { api } from './api';

export interface PatrolOfficerDetail {
  id: string;
  userId: string;
  badgeNumber: string;
  officerName: string;
  email?: string;
  mobileNumber?: string;
  stationId: string;
  stationName?: string;
  stationCode?: string;
  unitName: string | null;
  availabilityStatus: string;
  currentLatitude?: number;
  currentLongitude?: number;
  locationUpdatedAt?: string;
  createdAt?: string;
}

export interface StationOption {
  id: string;
  station_name: string;
  station_code: string;
  address?: string;
  contact_number?: string;
}

export interface CreateOfficerPayload {
  full_name: string;
  email: string;
  mobile_number: string;
  password: string;
  badge_number: string;
  patrol_unit_name: string;
  availability_status?: string;
  police_station_id?: string | number;
}

export interface UpdateOfficerPayload {
  full_name?: string;
  email?: string;
  password?: string;
  mobile_number?: string;
  badge_number?: string;
  patrol_unit_name?: string;
  availability_status?: string;
  police_station_id?: string | number;
}

export interface AssignUnitPayload {
  patrol_unit_name: string;
  availability_status?: string;
}

export interface ReassignPayload {
  patrol_unit_name: string;
  police_station_id?: string | number;
  reason?: string;
}

function transformOfficer(raw: any): PatrolOfficerDetail {
  return {
    id: String(raw.id),
    userId: String(raw.user_id || ''),
    badgeNumber: raw.badge_number,
    officerName: raw.officer_name || raw.full_name || 'Unknown',
    email: raw.email,
    mobileNumber: raw.mobile_number,
    stationId: String(raw.police_station_id || ''),
    stationName: raw.police_station?.station_name,
    stationCode: raw.police_station?.station_code,
    unitName: raw.patrol_unit_name || null,
    availabilityStatus: raw.availability_status,
    currentLatitude: raw.current_latitude ? Number(raw.current_latitude) : undefined,
    currentLongitude: raw.current_longitude ? Number(raw.current_longitude) : undefined,
    locationUpdatedAt: raw.location_updated_at,
    createdAt: raw.created_at,
  };
}

/** Admin patrol unit service — uses /admin/patrol-units endpoints */
export const adminPatrolUnitService = {
  async getOfficers(params?: { station_id?: string; search?: string; status?: string }): Promise<PatrolOfficerDetail[]> {
    const res = await api.get('/admin/patrol-units', { params });
    return (res.data.data || []).map(transformOfficer);
  },

  async getOfficer(id: string): Promise<PatrolOfficerDetail> {
    const res = await api.get(`/admin/patrol-units/${id}`);
    return transformOfficer(res.data.data);
  },

  async getStations(): Promise<StationOption[]> {
    const res = await api.get('/admin/patrol-units/stations');
    return res.data.data || [];
  },

  async createOfficer(payload: CreateOfficerPayload): Promise<PatrolOfficerDetail> {
    const res = await api.post('/admin/patrol-units', payload);
    return transformOfficer(res.data.data);
  },

  async updateOfficer(id: string, payload: UpdateOfficerPayload): Promise<PatrolOfficerDetail> {
    const res = await api.patch(`/admin/patrol-units/${id}`, payload);
    return transformOfficer(res.data.data);
  },

  async assignUnit(id: string, payload: AssignUnitPayload): Promise<PatrolOfficerDetail> {
    const res = await api.post(`/admin/patrol-units/${id}/assign-unit`, payload);
    return transformOfficer(res.data.data);
  },

  async reassign(id: string, payload: ReassignPayload): Promise<PatrolOfficerDetail> {
    const res = await api.post(`/admin/patrol-units/${id}/reassign`, payload);
    return transformOfficer(res.data.data);
  },

  async deactivate(id: string): Promise<void> {
    await api.delete(`/admin/patrol-units/${id}`);
  },
};

/** Station patrol unit service — uses /station/patrol-units endpoints (own station only) */
export const stationPatrolUnitService = {
  async getOfficers(params?: { search?: string; status?: string }): Promise<PatrolOfficerDetail[]> {
    const res = await api.get('/station/patrol-units', { params });
    return (res.data.data || []).map(transformOfficer);
  },

  async createOfficer(payload: Omit<CreateOfficerPayload, 'police_station_id'>): Promise<PatrolOfficerDetail> {
    const res = await api.post('/station/patrol-units', payload);
    return transformOfficer(res.data.data);
  },

  async updateOfficer(id: string, payload: Omit<UpdateOfficerPayload, 'police_station_id'>): Promise<PatrolOfficerDetail> {
    const res = await api.patch(`/station/patrol-units/${id}`, payload);
    return transformOfficer(res.data.data);
  },

  async assignUnit(id: string, payload: AssignUnitPayload): Promise<PatrolOfficerDetail> {
    const res = await api.post(`/station/patrol-units/${id}/assign-unit`, payload);
    return transformOfficer(res.data.data);
  },

  async reassign(id: string, payload: Omit<ReassignPayload, 'police_station_id'>): Promise<PatrolOfficerDetail> {
    const res = await api.post(`/station/patrol-units/${id}/reassign`, payload);
    return transformOfficer(res.data.data);
  },
};
