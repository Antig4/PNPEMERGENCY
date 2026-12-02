<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Incident;
use App\Models\PatrolOfficer;
use App\Models\PoliceStation;
use App\Models\IncidentStatusHistory;
use App\Http\Resources\IncidentResource;
use App\Http\Resources\PatrolOfficerResource;
use App\Http\Resources\PoliceStationResource;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StationController extends Controller
{
    /**
     * Resolve the station ID for the authenticated user.
     * For STATION_USER: strictly derived from $user->police_station_id.
     * For ADMIN: uses user's station or optional query param or defaults to first station.
     */
    private function resolveStationId(Request $request): ?int
    {
        $user = $request->user();

        if ($user->isStationUser()) {
            return $user->police_station_id;
        }

        if ($user->isAdmin()) {
            if ($request->has('station_id')) {
                return (int) $request->input('station_id');
            }
            return $user->police_station_id ?? PoliceStation::first()?->id;
        }

        return null;
    }

    /**
     * Get Station Dashboard Summary & Statistics.
     */
    public function dashboard(Request $request)
    {
        PatrolOfficer::autoOfflineStale();
        $stationId = $this->resolveStationId($request);

        if (!$stationId) {
            return response()->json([
                'success' => false,
                'message' => 'No assigned police station found for your account.',
            ], 403);
        }

        $station = PoliceStation::find($stationId);

        if (!$station) {
            return response()->json([
                'success' => false,
                'message' => 'Police station record not found.',
            ], 404);
        }

        // Incident counts for this station only
        $baseQuery = Incident::where('assigned_station_id', $stationId);

        $activeIncidents = (clone $baseQuery)
            ->whereIn('status', ['NEW', 'NOTIFIED', 'ACCEPTED', 'RESPONDING', 'ON_SCENE'])
            ->count();

        $newReports = (clone $baseQuery)
            ->whereIn('status', ['NEW', 'NOTIFIED'])
            ->count();

        $responding = (clone $baseQuery)
            ->where('status', 'RESPONDING')
            ->count();

        $onScene = (clone $baseQuery)
            ->where('status', 'ON_SCENE')
            ->count();

        $resolvedToday = (clone $baseQuery)
            ->where('status', 'RESOLVED')
            ->whereDate('resolved_at', now()->toDateString())
            ->count();

        $totalIncidents = (clone $baseQuery)->count();

        // Patrol officer counts for this station only
        $availablePatrols = PatrolOfficer::where('police_station_id', $stationId)
            ->where('availability_status', PatrolOfficer::STATUS_AVAILABLE)
            ->count();

        $totalPatrols = PatrolOfficer::where('police_station_id', $stationId)->count();

        return response()->json([
            'success' => true,
            'data' => [
                'station' => new PoliceStationResource($station),
                'stats' => [
                    'active_incidents' => $activeIncidents,
                    'new_reports' => $newReports,
                    'responding' => $responding,
                    'on_scene' => $onScene,
                    'resolved_today' => $resolvedToday,
                    'total_incidents' => $totalIncidents,
                    'available_patrols' => $availablePatrols,
                    'total_patrols' => $totalPatrols,
                ],
            ],
        ]);
    }

    /**
     * Get incidents assigned to the authenticated user's station only.
     */
    public function incidents(Request $request)
    {
        $stationId = $this->resolveStationId($request);

        if (!$stationId) {
            return response()->json([
                'success' => false,
                'message' => 'No assigned police station found for your account.',
            ], 403);
        }

        $query = Incident::with([
            'citizen',
            'assignedPatrol.user',
            'assignedStation',
            'statusHistory.changedBy'
        ]);

        if ($request->user()->isStationUser()) {
            $query->where(function($q) use ($stationId) {
                $q->where('assigned_station_id', $stationId)
                  ->orWhereNull('assigned_station_id');
            });
        }

        // Optional status filter
        if ($request->has('status') && !empty($request->input('status'))) {
            $query->where('status', $request->input('status'));
        }

        $incidents = $query->orderBy('reported_at', 'desc')->get();

        return response()->json([
            'success' => true,
            'data' => IncidentResource::collection($incidents),
        ]);
    }

    /**
     * Get detailed info for a single incident assigned to this station.
     */
    public function incidentDetail(Request $request, $id)
    {
        $user = $request->user();
        $stationId = $this->resolveStationId($request);

        $incident = Incident::with([
            'citizen',
            'assignedPatrol.user',
            'assignedStation',
            'statusHistory.changedBy'
        ])->find($id);

        if (!$incident) {
            return response()->json([
                'success' => false,
                'message' => 'Incident record not found.',
            ], 404);
        }

        // Backend Authorization: Ensure station user can view assigned or unassigned station incidents
        if ($user->isStationUser() && $incident->assigned_station_id !== null && (int)$incident->assigned_station_id !== (int)$stationId) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized access: Incident belongs to another police station.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'data' => new IncidentResource($incident),
        ]);
    }

    /**
     * Get patrol officers belonging to the authenticated user's station only.
     */
    public function patrols(Request $request)
    {
        PatrolOfficer::autoOfflineStale();
        $stationId = $this->resolveStationId($request);

        if (!$stationId) {
            return response()->json([
                'success' => false,
                'message' => 'No assigned police station found for your account.',
            ], 403);
        }

        $patrols = PatrolOfficer::with(['user', 'policeStation', 'incidents' => function($q) {
            $q->whereIn('status', ['NOTIFIED', 'ACCEPTED', 'RESPONDING', 'ON_SCENE']);
        }])
        ->where('police_station_id', $stationId)
        ->get();

        return response()->json([
            'success' => true,
            'data' => PatrolOfficerResource::collection($patrols),
        ]);
    }

    /**
     * Get station profile info for authenticated station user.
     */
    public function profile(Request $request)
    {
        $stationId = $this->resolveStationId($request);

        if (!$stationId) {
            return response()->json([
                'success' => false,
                'message' => 'No assigned police station found for your account.',
            ], 403);
        }

        $station = PoliceStation::find($stationId);

        return response()->json([
            'success' => true,
            'data' => [
                'user' => new \App\Http\Resources\UserResource($request->user()->fresh('policeStation')),
                'station' => $station ? new PoliceStationResource($station) : null,
            ],
        ]);
    }

    /**
     * Update station details, coordinates, and custom insignia logo for the authenticated station.
     */
    public function updateProfile(Request $request)
    {
        $stationId = $this->resolveStationId($request);
        if (!$stationId) {
            return response()->json([
                'success' => false,
                'message' => 'No assigned police station found for your account.',
            ], 403);
        }

        $station = PoliceStation::find($stationId);
        if (!$station) {
            return response()->json([
                'success' => false,
                'message' => 'Police station record not found.',
            ], 404);
        }

        $validated = $request->validate([
            'station_name'   => 'required|string|max:150',
            'station_code'   => [
                'required',
                'string',
                'max:20',
                'regex:/^[A-Za-z0-9\-_]+$/',
                \Illuminate\Validation\Rule::unique('police_stations', 'station_code')->ignore($station->id),
            ],
            'address'        => 'required|string|max:255',
            'email'          => 'nullable|string|max:150',
            'password'       => 'nullable|string|min:6|max:100',
            'contact_number' => 'required|string|max:30',
            'latitude'       => 'required|numeric|between:-90,90',
            'longitude'      => 'required|numeric|between:-180,180',
            'logo_data'      => 'nullable|string',
            'logo'           => 'nullable|image|max:5120',
        ]);

        $user = $request->user();

        DB::transaction(function () use ($request, $station, $user, $validated) {
            if ($user && array_key_exists('email', $validated) && trim((string) $validated['email']) !== '') {
                $user->updateLoginCredentials(
                    (string) $validated['email'],
                    $validated['password'] ?? null
                );
            } elseif ($user && !empty($validated['password'])) {
                $user->updateLoginCredentials(
                    $user->email,
                    $validated['password']
                );
            }

            $station->station_name = trim($validated['station_name']);
            $station->station_code = strtoupper(trim($validated['station_code']));
            $station->address = trim($validated['address']);
            $station->contact_number = trim($validated['contact_number']);
            $station->latitude = (float) $validated['latitude'];
            $station->longitude = (float) $validated['longitude'];

            if ($request->hasFile('logo')) {
                $path = $request->file('logo')->store('stations/custom', 'public');
                $station->logo_url = '/api/station-logos/' . basename($path);
            } elseif (!empty($validated['logo_data'])) {
                $logoPath = PoliceStation::saveBase64Logo($validated['logo_data'], $station->id);
                if ($logoPath) {
                    $station->logo_url = $logoPath;
                }
            }

            $station->save();
        });

        if ($user) {
            $user = $user->fresh('policeStation');
        }

        return response()->json([
            'success' => true,
            'message' => 'Station profile updated successfully.',
            'data' => [
                'user' => new \App\Http\Resources\UserResource($user),
                'station' => new PoliceStationResource($station->fresh()),
            ],
        ]);
    }

    /**
     * Public station contact directory for Citizen Home Screen offline caching.
     */
    public function directory(Request $request)
    {
        $stations = PoliceStation::where('status', 'ACTIVE')
            ->orderBy('station_code')
            ->get()
            ->map(fn ($s) => [
                'id' => (string) $s->id,
                'station_name' => $s->station_name,
                'station_code' => $s->station_code,
                'address' => $s->address,
                'contact_number' => $s->contact_number,
                'logo_url' => PoliceStation::resolveLogoUrl($s->logo_url, $request),
            ]);

        return response()->json([
            'success' => true,
            'data' => $stations,
        ]);
    }

    /**
     * Serve uploaded custom station logo images cleanly across Vite proxy and LAN hosts.
     */
    public function getStationLogoFile(string $filename)
    {
        $safeName = basename($filename);
        if ($safeName === '' || $safeName !== $filename || str_contains($safeName, '..')) {
            abort(404);
        }

        $relativePath = "stations/custom/{$safeName}";
        $disk = \Illuminate\Support\Facades\Storage::disk('public');

        if (!$disk->exists($relativePath)) {
            abort(404);
        }

        return response()->file($disk->path($relativePath), [
            'Cache-Control' => 'public, max-age=86400',
            'Access-Control-Allow-Origin' => '*',
        ]);
    }
    /**
     * Dispatch an available patrol officer to an incident from the Station Dashboard.
     */
    public function dispatchPatrol(Request $request, $id)
    {
        $validated = $request->validate([
            'patrol_id' => 'required|integer|exists:patrol_officers,id',
        ]);

        $stationId = $this->resolveStationId($request);
        $incident = Incident::find($id);

        if (!$incident) {
            return response()->json(['success' => false, 'message' => 'Incident not found.'], 404);
        }

        if ($request->user()->isStationUser() && $incident->assigned_station_id !== null && (int)$incident->assigned_station_id !== (int)$stationId) {
            return response()->json(['success' => false, 'message' => 'Unauthorized access: Incident belongs to another police station.'], 403);
        }

        $patrol = PatrolOfficer::find($validated['patrol_id']);
        if (!$patrol) {
            return response()->json(['success' => false, 'message' => 'Selected patrol officer was not found.'], 404);
        }

        $oldStatus = $incident->status;
        $incident->assigned_patrol_id = $patrol->id;
        $incident->responder_type = 'PATROL';
        $incident->status = Incident::STATUS_NOTIFIED;
        $incident->save();

        $patrol->availability_status = PatrolOfficer::STATUS_RESPONDING;
        $patrol->save();

        IncidentStatusHistory::create([
            'incident_id' => $incident->id,
            'changed_by_user_id' => $request->user()->id,
            'old_status' => $oldStatus,
            'new_status' => Incident::STATUS_NOTIFIED,
            'remarks' => "Station Officer dispatched Patrol Unit: {$patrol->badge_number} ({$patrol->patrol_unit_name}).",
            'created_at' => now(),
        ]);

        $incident->load(['citizen', 'assignedPatrol.user', 'assignedStation', 'statusHistory']);

        return response()->json([
            'success' => true,
            'message' => 'Patrol officer successfully dispatched.',
            'data' => new IncidentResource($incident),
        ]);
    }

    /**
     * Get INCOMING (unacknowledged) incidents for the station alert system.
     * Returns NEW or NOTIFIED incidents that have NOT been explicitly received
     * by the station desk (i.e. accepted_at IS NULL and no patrol has accepted).
     */
    public function incomingAlerts(Request $request)
    {
        $user = $request->user();
        $stationId = $this->resolveStationId($request);

        $query = Incident::with(['citizen', 'assignedPatrol.user', 'assignedStation'])
            ->whereIn('status', [Incident::STATUS_NEW, Incident::STATUS_NOTIFIED])
            ->whereNull('accepted_at');

        if ($user->isStationUser()) {
            if (!$stationId) {
                return response()->json(['success' => false, 'message' => 'No station assigned to this account.'], 403);
            }
            $query->where(function ($q) use ($stationId) {
                $q->where('assigned_station_id', $stationId)
                  ->orWhereNull('assigned_station_id');
            });
        } elseif ($user->isAdmin()) {
            if ($request->has('station_id') && $request->input('station_id')) {
                $sId = (int) $request->input('station_id');
                $query->where(function ($q) use ($sId) {
                    $q->where('assigned_station_id', $sId)
                      ->orWhereNull('assigned_station_id');
                });
            }
            // If no station_id specified, admin sees all incoming unaccepted alerts
        }

        $incidents = $query->orderBy('reported_at', 'desc')->get();

        return response()->json([
            'success' => true,
            'data' => IncidentResource::collection($incidents),
        ]);
    }

    /**
     * Mark an incident as received and acknowledged by the police station desk.
     */
    public function receiveIncident(Request $request, $id)
    {
        $stationId = $this->resolveStationId($request);
        $incident = Incident::find($id);

        if (!$incident) {
            return response()->json(['success' => false, 'message' => 'Incident not found.'], 404);
        }

        if ($request->user()->isStationUser() && $incident->assigned_station_id !== null && (int)$incident->assigned_station_id !== (int)$stationId) {
            return response()->json(['success' => false, 'message' => 'Unauthorized access: Incident belongs to another police station.'], 403);
        }

        $oldStatus = $incident->status;

        // If status is NEW, update to NOTIFIED (acknowledged by station desk)
        if ($incident->status === Incident::STATUS_NEW) {
            $incident->status = Incident::STATUS_NOTIFIED;
        }

        // Stamp accepted_at so it no longer appears in the alert queue
        if (!$incident->accepted_at) {
            $incident->accepted_at = now();
        }

        // Assign station if not already assigned
        if (!$incident->assigned_station_id) {
            $incident->assigned_station_id = $stationId;
        }

        $incident->save();

        if ($oldStatus !== $incident->status) {
            IncidentStatusHistory::create([
                'incident_id' => $incident->id,
                'changed_by_user_id' => $request->user()->id,
                'old_status' => $oldStatus,
                'new_status' => $incident->status,
                'remarks' => 'Emergency report officially received and acknowledged by Police Station Desk.',
                'created_at' => now(),
            ]);
        }

        $incident->load(['citizen', 'assignedPatrol.user', 'assignedStation', 'statusHistory']);

        return response()->json([
            'success' => true,
            'message' => 'Emergency report officially received and acknowledged.',
            'data' => new IncidentResource($incident),
        ]);
    }

    /**
     * Record a manual Phone Call incident report received via cellular SIM call at a Police Station Desk.
     */
    public function storePhoneReport(Request $request)
    {
        $stationId = $this->resolveStationId($request);
        if (!$stationId) {
            return response()->json([
                'success' => false,
                'message' => 'No assigned police station found for your account.',
            ], 403);
        }

        $station = PoliceStation::find($stationId);
        if (!$station) {
            return response()->json([
                'success' => false,
                'message' => 'Assigned police station record not found.',
            ], 404);
        }

        $validated = $request->validate([
            'caller_name'    => 'nullable|string|max:255',
            'caller_phone'   => 'nullable|string|max:50',
            'emergency_type' => 'required|string|in:CRIME_POLICE,MEDICAL,FIRE_RESCUE',
            'barangay'       => 'nullable|string|max:150',
            'landmark'       => 'nullable|string|max:350',
            'latitude'       => 'required|numeric|between:-90,90',
            'longitude'      => 'required|numeric|between:-180,180',
            'description'    => 'required|string|max:2000',
            'reported_at'    => 'nullable|date',
            'patrol_id'      => 'nullable|integer|exists:patrol_officers,id',
        ]);

        $patrol = null;
        if (!empty($validated['patrol_id'])) {
            $patrol = PatrolOfficer::find($validated['patrol_id']);
            if (!$patrol) {
                return response()->json([
                    'success' => false,
                    'message' => 'Selected patrol officer was not found.',
                ], 404);
            }
            if ($request->user()->isStationUser() && (int) $patrol->police_station_id !== (int) $station->id) {
                return response()->json([
                    'success' => false,
                    'message' => 'Selected patrol officer belongs to another police station.',
                ], 403);
            }
        }

        $incident = DB::transaction(function () use ($request, $station, $patrol, $validated) {
            $refNumber = Incident::generateReferenceNumber();
            $reportedAt = !empty($validated['reported_at'])
                ? \Illuminate\Support\Carbon::parse($validated['reported_at'])
                : now();

            $locationParts = array_filter([
                trim((string) ($validated['barangay'] ?? '')),
                trim((string) ($validated['landmark'] ?? '')),
            ]);
            $locationDetails = implode(' — ', $locationParts) ?: null;

            $incident = Incident::create([
                'reference_number' => $refNumber,
                'citizen_id' => null,
                'caller_name' => !empty(trim((string) ($validated['caller_name'] ?? '')))
                    ? trim((string) $validated['caller_name'])
                    : null,
                'caller_phone' => !empty(trim((string) ($validated['caller_phone'] ?? '')))
                    ? trim((string) $validated['caller_phone'])
                    : null,
                'emergency_type' => $validated['emergency_type'],
                'call_method' => Incident::CALL_METHOD_PHONE,
                'description' => trim($validated['description']),
                'latitude' => (float) $validated['latitude'],
                'longitude' => (float) $validated['longitude'],
                'location_details' => $locationDetails,
                'reported_at' => $reportedAt,
                'accepted_at' => now(),
                'assigned_station_id' => $station->id,
                'assigned_patrol_id' => $patrol?->id,
                'responder_type' => $patrol ? 'PATROL' : 'STATION',
                'status' => Incident::STATUS_NOTIFIED,
            ]);

            if ($patrol) {
                $patrol->availability_status = PatrolOfficer::STATUS_RESPONDING;
                $patrol->save();
            }

            $remarks = "Phone Call emergency report logged at {$station->station_code} Station Desk.";
            if ($patrol) {
                $remarks .= " Dispatched Patrol Unit: {$patrol->badge_number} ({$patrol->patrol_unit_name}).";
            }

            IncidentStatusHistory::create([
                'incident_id' => $incident->id,
                'changed_by_user_id' => $request->user()->id,
                'old_status' => null,
                'new_status' => $incident->status,
                'remarks' => $remarks,
                'created_at' => now(),
            ]);

            return $incident;
        });

        $incident->load(['citizen', 'assignedPatrol.user', 'assignedStation', 'statusHistory']);

        return response()->json([
            'success' => true,
            'message' => "Phone Call report {$incident->reference_number} recorded successfully.",
            'data' => new IncidentResource($incident),
        ], 201);
    }
}

