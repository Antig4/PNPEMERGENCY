import { api } from './api';
import { Incident, IncidentFilters } from '../types';
import { transformApiIncident } from '../utils/incidentTransform';

export const incidentService = {
  async getIncidents(filters?: IncidentFilters): Promise<Incident[]> {
    const params: Record<string, any> = {};
    if (filters?.status && filters.status !== 'ALL') params.status = filters.status;
    if (filters?.emergencyType && filters.emergencyType !== 'ALL') params.emergency_type = filters.emergencyType;
    if (filters?.stationId && filters.stationId !== 'ALL') params.station_id = filters.stationId;
    if (filters?.dateRange && filters.dateRange !== 'ALL') params.date_range = filters.dateRange;
    if (filters?.flaggedOnly) params.flagged_only = true;

    const res = await api.get('/admin/incidents', { params });
    const items = res.data.data || [];
    return items.map(transformApiIncident);
  },

  async getIncident(id: string): Promise<Incident> {
    const res = await api.get(`/admin/incidents/${id}`);
    return transformApiIncident(res.data.data);
  },

  async verifyIncident(id: string): Promise<Incident> {
    const res = await api.post(`/admin/incidents/${id}/verify`);
    return transformApiIncident(res.data.data);
  },

  async cancelIncident(id: string, reason: string): Promise<Incident> {
    const res = await api.post(`/admin/incidents/${id}/cancel`, { cancellation_reason: reason });
    return transformApiIncident(res.data.data);
  },

  async reassignIncident(id: string, patrolOfficerId: string, reason: string): Promise<Incident> {
    const res = await api.post(`/admin/incidents/${id}/reassign`, {
      patrol_officer_id: patrolOfficerId,
      reason: reason,
    });
    return transformApiIncident(res.data.data);
  },

  async requestAssistance(id: string, assistingStationId: string, notes: string): Promise<void> {
    await api.post(`/admin/incidents/${id}/request-assistance`, {
      assisting_station_id: assistingStationId,
      notes: notes,
    });
  },

  async archiveIncident(id: string): Promise<void> {
    await api.post(`/admin/incidents/${id}/archive`);
  },

  async deleteIncident(id: string): Promise<void> {
    await api.post(`/admin/incidents/${id}/archive`);
  },

  async getArchivedIncidents(search?: string): Promise<Incident[]> {
    const params: Record<string, any> = {};
    if (search && search.trim()) params.search = search.trim();
    const res = await api.get('/admin/incidents-archived', { params });
    const items = res.data.data || [];
    return items.map(transformApiIncident);
  },

  async restoreIncident(id: string): Promise<Incident> {
    const res = await api.post(`/admin/incidents/${id}/restore`);
    return transformApiIncident(res.data.data);
  },

  async forceDeleteIncident(id: string): Promise<void> {
    await api.delete(`/admin/incidents/${id}/force-delete`);
  },
};
