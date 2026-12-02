<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class IncidentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'reference_number' => $this->reference_number,
            'citizen_id' => $this->citizen_id,
            'caller_name' => $this->caller_name,
            'caller_phone' => $this->caller_phone,
            'emergency_type' => $this->emergency_type,
            'call_method' => $this->call_method ?: \App\Models\Incident::CALL_METHOD_VOICE,
            'description' => $this->description,
            'latitude' => (float) $this->latitude,
            'longitude' => (float) $this->longitude,
            'barangay' => \App\Services\BarangayService::getIncidentBarangay(
                (float) $this->latitude,
                (float) $this->longitude,
                $this->location_details ?: $this->description
            ),
            'location_accuracy' => $this->location_accuracy !== null ? (float) $this->location_accuracy : null,
            'location_details' => $this->location_details,
            'reported_at' => $this->reported_at?->toIso8601String(),
            'status' => $this->status,
            'assigned_patrol_id' => $this->assigned_patrol_id,
            'assigned_station_id' => $this->assigned_station_id,
            'accepted_at' => $this->accepted_at?->toIso8601String(),
            'responding_at' => $this->responding_at?->toIso8601String(),
            'on_scene_at' => $this->on_scene_at?->toIso8601String(),
            'resolved_at' => $this->resolved_at?->toIso8601String(),
            'resolution_summary' => $this->resolution_summary,
            'resolution_outcome' => $this->resolution_outcome,
            'cancellation_reason' => $this->cancellation_reason,
            'archived_at' => $this->deleted_at?->toIso8601String(),
            'flagged_for_review' => (bool) $this->flagged_for_review,
            'responder_type' => $this->responder_type,
            'decline_reason' => $this->decline_reason,
            'photo_url' => $this->resolveEvidenceUrl($this->photo_url, $request),
            'video_url' => $this->resolveEvidenceUrl($this->video_url, $request),
            'responder_name' => $this->assigned_patrol_id && $this->relationLoaded('assignedPatrol') && $this->assignedPatrol
                ? ($this->assignedPatrol->user?->full_name ?? $this->assignedPatrol->patrol_unit_name)
                : ($this->assigned_station_id && $this->relationLoaded('assignedStation') && $this->assignedStation
                    ? $this->assignedStation->station_name
                    : null),
            'responder_contact_number' => $this->assigned_patrol_id && $this->relationLoaded('assignedPatrol') && $this->assignedPatrol
                ? ($this->assignedPatrol->user?->mobile_number ?? $this->assignedPatrol->contact_number ?? '09181112222')
                : ($this->assigned_station_id && $this->relationLoaded('assignedStation') && $this->assignedStation
                    ? $this->assignedStation->contact_number
                    : null),
            'citizen' => $this->whenLoaded('citizen', fn () => $this->citizen ? new UserResource($this->citizen) : null),
            'assigned_patrol' => $this->when(
                $this->relationLoaded('patrolOfficer') || $this->relationLoaded('assignedPatrol'),
                fn() => new PatrolOfficerResource(
                    $this->relationLoaded('patrolOfficer') ? $this->patrolOfficer : $this->assignedPatrol
                )
            ),
            'assigned_station' => $this->when(
                $this->relationLoaded('policeStation') || $this->relationLoaded('assignedStation'),
                fn() => new PoliceStationResource(
                    $this->relationLoaded('policeStation') ? $this->policeStation : $this->assignedStation
                )
            ),
            'status_history' => IncidentStatusHistoryResource::collection($this->whenLoaded('statusHistory')),
        ];
    }

    private function resolveEvidenceUrl(?string $value, $request): ?string
    {
        if (!$value) {
            return null;
        }

        if (
            str_starts_with($value, 'file://') ||
            str_starts_with($value, 'content://') ||
            str_starts_with($value, 'ph://') ||
            str_starts_with($value, 'data:')
        ) {
            return $value;
        }

        if (preg_match('~(?:^|/)(?:api/evidence|storage/evidence)/(photos|videos)/([^/?#]+)~', $value, $matches)) {
            $baseUrl = $request ? rtrim($request->getSchemeAndHttpHost(), '/') : rtrim((string) config('app.url'), '/');
            return "{$baseUrl}/api/evidence/{$matches[1]}/{$matches[2]}";
        }

        return $value;
    }
}
