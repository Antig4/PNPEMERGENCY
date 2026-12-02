import { Incident } from '../types';
import { normalizeWebEvidenceUrl } from './evidence';

/**
 * Shared transformer normalizing backend IncidentResource payloads across
 * Command Center and Station services.
 */
export function transformApiIncident(raw: any): Incident {
  const callMethod = raw.call_method === 'PHONE_CALL' ? 'PHONE_CALL' : 'VOICE_CALL';
  const fallbackCitizenName = callMethod === 'PHONE_CALL'
    ? (raw.caller_name || 'SIM Phone Caller')
    : 'Anonymous Citizen';
  const fallbackCitizenMobile = raw.caller_phone || 'N/A';

  return {
    id: String(raw.id),
    referenceNumber: raw.reference_number,
    citizenId: String(raw.citizen?.id || ''),
    citizenName: raw.citizen?.full_name || fallbackCitizenName,
    citizenMobile: raw.citizen?.mobile_number || fallbackCitizenMobile,
    callerName: raw.caller_name || undefined,
    callerPhone: raw.caller_phone || undefined,
    callMethod,
    emergencyType: raw.emergency_type,
    description: raw.description,
    locationDetails: raw.location_details || undefined,
    barangay: raw.barangay || undefined,
    photoUrl: normalizeWebEvidenceUrl(raw.photo_url),
    videoUrl: normalizeWebEvidenceUrl(raw.video_url),
    responderType: raw.responder_type || (raw.assigned_patrol?.id ? 'PATROL' : 'STATION'),
    declineReason: raw.decline_reason || undefined,
    latitude: Number(raw.latitude),
    longitude: Number(raw.longitude),
    locationAccuracy: raw.location_accuracy ? Number(raw.location_accuracy) : undefined,
    status: raw.status,
    reportedAt: raw.reported_at || raw.created_at,
    acceptedAt: raw.accepted_at,
    respondingAt: raw.responding_at,
    onSceneAt: raw.on_scene_at,
    resolvedAt: raw.resolved_at,
    assignedPatrolId: raw.assigned_patrol?.id ? String(raw.assigned_patrol.id) : undefined,
    assignedPatrolName: raw.assigned_patrol?.user?.full_name || raw.assigned_patrol?.patrol_unit_name,
    assignedPatrolBadge: raw.assigned_patrol?.badge_number,
    assignedStationId: raw.assigned_station?.id ? String(raw.assigned_station.id) : undefined,
    assignedStationName: raw.assigned_station?.station_name,
    assignedStationCode: raw.assigned_station?.station_code,
    flaggedForReview: Boolean(raw.flagged_for_review),
    reviewNote: raw.review_note,
    cancellationReason: raw.cancellation_reason,
    archivedAt: raw.archived_at || undefined,
    resolutionSummary: raw.resolution_summary,
    resolutionOutcome: raw.resolution_outcome,
    statusHistory: (raw.status_history || []).map((h: any) => ({
      id: String(h.id),
      oldStatus: h.old_status,
      newStatus: h.new_status,
      remarks: h.remarks,
      changedBy: h.changed_by?.full_name || 'System Dispatch',
      createdAt: h.created_at,
    })),
  };
}
