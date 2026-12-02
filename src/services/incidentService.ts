import { Incident, CreateIncidentDTO, EmergencyCategory } from '../types/incident';
import { api } from './api';
import {
  buildIncidentAttachments,
  prepareMediaPayloadForUpload,
  resolveMobileEvidenceUrl,
} from '../utils/evidence';
import { resolveIncidentCallerInfo } from '../utils/callerInfo';

const emergencyTypeToBackend: Record<string, string> = {
  'Crime / Police Emergency': 'CRIME_POLICE',
  'Medical Emergency': 'MEDICAL',
  'Fire / Rescue': 'FIRE_RESCUE',
  'Traffic Accident': 'CRIME_POLICE',
  'CRIME_POLICE': 'CRIME_POLICE',
  'MEDICAL': 'MEDICAL',
  'FIRE_RESCUE': 'FIRE_RESCUE',
};

const emergencyTypeToFrontend: Record<string, EmergencyCategory> = {
  'CRIME_POLICE': 'Crime / Police Emergency',
  'MEDICAL': 'Medical Emergency',
  'FIRE_RESCUE': 'Fire / Rescue',
  'TRAFFIC_ACCIDENT': 'Traffic Accident',
};

export const incidentService = {
  /**
   * Send rapid emergency request and create incident via Laravel REST API
   * Endpoint: POST /api/incidents
   */
  async createIncident(dto: CreateIncidentDTO): Promise<Incident> {
    try {
      const backendType = emergencyTypeToBackend[dto.emergencyType] || 'CRIME_POLICE';
      const [photoPayload, videoPayload] = await Promise.all([
        prepareMediaPayloadForUpload(dto.photoUrl, 'image'),
        prepareMediaPayloadForUpload(dto.videoUrl, 'video'),
      ]);

      const res = await api.request<{ success: boolean; data: any; dispatch_result?: any }>('/incidents', {
        method: 'POST',
        timeoutMs: 45000,
        body: JSON.stringify({
          emergency_type: backendType,
          latitude: dto.location.latitude,
          longitude: dto.location.longitude,
          location_accuracy: dto.location.accuracy || 10,
          description: dto.description || '',
          photo_url: photoPayload,
          video_url: videoPayload,
        }),
      });

      if (res.success && res.data) {
        if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem('pnp_last_dispatch_time', String(Date.now()));
          } catch (_) {}
        }
        const incident = this.transformIncident(res.data);
        if (res.dispatch_result) {
          incident.responderType = res.dispatch_result.responder_type;
          incident.responderName = res.dispatch_result.responder_name || incident.responderName;
          incident.responderContactNumber = res.dispatch_result.responder_contact_number || incident.responderContactNumber;
          if (res.dispatch_result.distance_km) {
            incident.distanceKm = res.dispatch_result.distance_km;
          }
        }
        return incident;
      }
      throw new Error('Failed to create incident on server.');
    } catch (error) {
      console.error('[incidentService] createIncident error:', error);
      throw error;
    }
  },

  /**
   * Fetch active incident reported by authenticated citizen
   * Endpoint: GET /api/citizen/active-incident
   */
  async getActiveIncident(): Promise<Incident | null> {
    try {
      const res = await api.request<{ success: boolean; data: any }>('/citizen/active-incident');
      if (res.success && res.data) {
        return this.transformIncident(res.data);
      }
      return null;
    } catch (e: any) {
      if (e?.status === 401 || e?.message?.includes('Unauthenticated')) {
        throw e;
      }
      console.warn('[incidentService] getActiveIncident error:', e);
      return null;
    }
  },

  /**
   * Fetch incident history for citizen
   * Endpoint: GET /api/citizen/incidents
   */
  async getIncidentHistory(): Promise<Incident[]> {
    try {
      const res = await api.request<{ success: boolean; data: any[] }>('/citizen/incidents');
      if (res.success && Array.isArray(res.data)) {
        return res.data.map((item) => this.transformIncident(item));
      }
      return [];
    } catch (e) {
      console.warn('[incidentService] getIncidentHistory error:', e);
      return [];
    }
  },

  /**
   * Get single incident details by ID
   * Endpoint: GET /api/incidents/{id}
   */
  async getIncidentById(id: string): Promise<Incident | null> {
    try {
      const res = await api.request<{ success: boolean; data: any }>(`/incidents/${id}`);
      if (res.success && res.data) {
        return this.transformIncident(res.data);
      }
      return null;
    } catch (e) {
      console.warn('[incidentService] getIncidentById error:', e);
      return null;
    }
  },

  /**
   * Update incident status (e.g. simulation or officer status transition)
   */
  async updateIncidentStatus(id: string, status: string, note?: string): Promise<Incident | null> {
    try {
      const res = await api.request<{ success: boolean; data: any }>(`/patrol/incidents/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note }),
      });
      if (res.success && res.data) {
        return this.transformIncident(res.data);
      }
      return this.getIncidentById(id);
    } catch (e) {
      console.warn('[incidentService] updateIncidentStatus error:', e);
      return this.getIncidentById(id);
    }
  },

  /**
   * Add extra description notes or image details to incident
   */
  async addIncidentDetails(id: string, description?: string, imageUri?: string): Promise<Incident | null> {
    try {
      const res = await api.request<{ success: boolean; data: any }>(`/incidents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ description, image_uri: imageUri }),
      });
      if (res.success && res.data) {
        return this.transformIncident(res.data);
      }
      return this.getIncidentById(id);
    } catch (e) {
      console.warn('[incidentService] addIncidentDetails error:', e);
      return this.getIncidentById(id);
    }
  },

  /**
   * Transform backend API response into frontend Incident model
   */
  transformIncident(data: any): Incident {
    const assignedPatrol = data.assigned_patrol || data.patrol_officer || {};
    const assignedStation = data.assigned_station || data.police_station || {};
    const citizen = data.citizen || {};

    const patrolId = assignedPatrol.id ? String(assignedPatrol.id) : (data.assigned_patrol_id ? String(data.assigned_patrol_id) : undefined);
    const patrolName = assignedPatrol.user?.full_name || assignedPatrol.patrol_unit_name || (data.responder_type === 'PATROL' ? data.responder_name : undefined);
    const patrolBadge = assignedPatrol.badge_number;
    const patrolMobile = assignedPatrol.user?.mobile_number || assignedPatrol.contact_number || (data.responder_type === 'PATROL' ? data.responder_contact_number : undefined);

    const stationId = assignedStation.id ? String(assignedStation.id) : (data.assigned_station_id ? String(data.assigned_station_id) : undefined);
    const stationName = assignedStation.station_name || (data.responder_type === 'STATION' ? data.responder_name : undefined);
    const stationPhone = assignedStation.contact_number || (data.responder_type === 'STATION' ? data.responder_contact_number : undefined);

    const responder = assignedPatrol.id || data.assigned_patrol_id
      ? {
          id: String(assignedPatrol.id || data.assigned_patrol_id),
          name: patrolName || 'Patrol Unit',
          code: patrolBadge || 'PATROL',
          type: 'Patrol Officer',
          stationName: stationName || 'Station Desk',
          contactNumber: patrolMobile || '09181112222',
          distanceKm: data.distance_km || 0.8,
          estimatedArrivalMins: 4,
          latitude: Number(assignedPatrol.current_latitude || data.latitude),
          longitude: Number(assignedPatrol.current_longitude || data.longitude),
          isAvailable: true,
        }
      : undefined;

    const frontendCategory = emergencyTypeToFrontend[data.emergency_type] || data.emergency_type || 'Crime / Police Emergency';
    const caller = resolveIncidentCallerInfo(data);

    return {
      id: String(data.id || data.reference_number),
      referenceNumber: data.reference_number || data.referenceNumber,
      emergencyType: frontendCategory as EmergencyCategory,
      callMethod: caller.callMethod,
      callerName: caller.callerName,
      callerPhone: caller.callerPhone,
      locationDetails: data.location_details || undefined,
      barangay: data.barangay || undefined,
      status: data.status || 'NEW',
      latitude: Number(data.latitude),
      longitude: Number(data.longitude),
      accuracy: data.location_accuracy ? Number(data.location_accuracy) : 10,
      description: data.description || '',
      photoUrl: resolveMobileEvidenceUrl(data.photo_url || data.photoUrl),
      videoUrl: resolveMobileEvidenceUrl(data.video_url || data.videoUrl),
      responderType: data.responder_type || (patrolId ? 'PATROL' : 'STATION'),
      responderName: data.responder_name || (data.responder_type === 'PATROL' ? patrolName : stationName),
      responderContactNumber: data.responder_contact_number || (data.responder_type === 'PATROL' ? patrolMobile : stationPhone),
      assignedPatrolId: patrolId,
      assignedPatrolName: patrolName,
      assignedPatrolBadge: patrolBadge,
      assignedPatrolMobile: patrolMobile,
      assignedStationId: stationId,
      assignedStationName: stationName,
      declineReason: data.decline_reason || data.declineReason || undefined,
      citizenId: String(citizen.id || data.citizen_id || ''),
      citizenName: caller.citizenName,
      contactNumber: caller.contactNumber,
      citizenMobile: caller.contactNumber,
      timestamp: data.reported_at || data.created_at || new Date().toISOString(),
      responderId: patrolId,
      responder,
      distanceKm: data.distance_km || 0.8,
      statusHistory: Array.isArray(data.status_history)
        ? data.status_history.map((h: any) => ({
            status: h.new_status || h.status,
            timestamp: h.created_at || h.timestamp,
            note: h.remarks || h.note,
          }))
        : [],
      attachments: buildIncidentAttachments(
        resolveMobileEvidenceUrl(data.photo_url || data.photoUrl),
        resolveMobileEvidenceUrl(data.video_url || data.videoUrl),
        data.reported_at || data.created_at || new Date().toISOString()
      ),
    } as Incident;
  }
};
