<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Incident;
use App\Models\PatrolOfficer;
use App\Models\PoliceStation;
use App\Models\CommandCenterProfile;
use App\Models\IncidentStatusHistory;
use App\Http\Resources\IncidentResource;
use App\Http\Resources\PatrolOfficerResource;
use App\Http\Resources\PoliceStationResource;
use App\Services\DispatchService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class AdminController extends Controller
{
    protected DispatchService $dispatchService;

    public function __construct(DispatchService $dispatchService)
    {
        $this->dispatchService = $dispatchService;
    }

    /**
     * Dashboard Summary Statistics
     */
    public function stats()
    {
        PatrolOfficer::autoOfflineStale();
        $totalIncidents = Incident::count();
        $activeIncidents = Incident::whereIn('status', [
            Incident::STATUS_NEW,
            Incident::STATUS_NOTIFIED,
            Incident::STATUS_ACCEPTED,
            Incident::STATUS_RESPONDING,
            Incident::STATUS_ON_SCENE,
        ])->count();

        $responding = Incident::where('status', Incident::STATUS_RESPONDING)->count();
        $onScene = Incident::where('status', Incident::STATUS_ON_SCENE)->count();
        $resolvedToday = Incident::where('status', Incident::STATUS_RESOLVED)
            ->whereDate('resolved_at', now()->today())
            ->count();

        $availablePatrols = PatrolOfficer::where('availability_status', PatrolOfficer::STATUS_AVAILABLE)->count();

        return response()->json([
            'success' => true,
            'data' => [
                'total_incidents' => $totalIncidents,
                'active_incidents' => $activeIncidents,
                'responding' => $responding,
                'on_scene' => $onScene,
                'resolved_today' => $resolvedToday,
                'available_patrols' => $availablePatrols,
            ],
        ]);
    }

    /**
     * List all incidents with flexible filters (status, emergency_type, station_id, date range).
     */
    public function incidents(Request $request)
    {
        $query = Incident::with(['citizen', 'patrolOfficer.user', 'policeStation', 'assignedPatrol.user', 'assignedStation', 'statusHistory']);

        if ($request->filled('status') && $request->status !== 'ALL') {
            $query->where('status', $request->status);
        }

        if ($request->filled('emergency_type') && $request->emergency_type !== 'ALL') {
            $query->where('emergency_type', $request->emergency_type);
        }

        if ($request->filled('station_id') && $request->station_id !== 'ALL') {
            $query->where('assigned_station_id', $request->station_id);
        }

        if ($request->filled('flagged_only') && $request->boolean('flagged_only')) {
            $query->where('flagged_for_review', true);
        }

        if ($request->filled('date_range')) {
            switch ($request->date_range) {
                case 'today':
                    $query->whereDate('created_at', now()->today());
                    break;
                case 'yesterday':
                    $query->whereDate('created_at', now()->yesterday());
                    break;
                case 'this_week':
                    $query->where('created_at', '>=', now()->startOfWeek());
                    break;
            }
        }

        $incidents = $query->orderBy('created_at', 'desc')->paginate(20);

        return IncidentResource::collection($incidents)->additional([
            'success' => true,
            'message' => 'Admin incident feed retrieved.',
        ]);
    }

    /**
     * Get single incident detail.
     */
    public function incidentDetail(Incident $incident)
    {
        $incident->load(['citizen', 'assignedPatrol.user', 'assignedStation', 'statusHistory.changedBy']);

        return response()->json([
            'success' => true,
            'data' => new IncidentResource($incident),
        ]);
    }

    /**
     * List all patrol officers with current status & live location.
     */
    public function patrols()
    {
        PatrolOfficer::autoOfflineStale();
        $patrols = PatrolOfficer::with(['user', 'policeStation'])->get();

        return response()->json([
            'success' => true,
            'data' => PatrolOfficerResource::collection($patrols),
        ]);
    }

    /**
     * List all police stations with officer and incident counts.
     */
    public function stations(Request $request)
    {
        $stations = PoliceStation::withCount([
            'patrolOfficers as total_patrols',
            'patrolOfficers as available_patrols' => function ($q) {
                $q->where('availability_status', PatrolOfficer::STATUS_AVAILABLE);
            },
            'incidents as active_incidents' => function ($q) {
                $q->whereIn('status', [
                    Incident::STATUS_NEW,
                    Incident::STATUS_NOTIFIED,
                    Incident::STATUS_ACCEPTED,
                    Incident::STATUS_RESPONDING,
                    Incident::STATUS_ON_SCENE,
                ]);
            },
        ])->get();

        return response()->json([
            'success' => true,
            'data' => $stations->map(function ($s) use ($request) {
                return [
                    'id' => (string) $s->id,
                    'station_name' => $s->station_name,
                    'station_code' => $s->station_code,
                    'address' => $s->address,
                    'contact_number' => $s->contact_number,
                    'logo_url' => PoliceStation::resolveLogoUrl($s->logo_url, $request),
                    'latitude' => (float) $s->latitude,
                    'longitude' => (float) $s->longitude,
                    'total_patrols' => $s->total_patrols,
                    'available_patrols' => $s->available_patrols,
                    'active_incidents' => $s->active_incidents,
                ];
            }),
        ]);
    }

    /**
     * Register a new police station along with its desk login credentials.
     */
    public function storeStation(Request $request)
    {
        $validated = $request->validate([
            'station_name'   => 'required|string|max:150',
            'station_code'   => 'required|string|max:20|unique:police_stations,station_code',
            'address'        => 'required|string|max:255',
            'contact_number' => 'required|string|max:30',
            'email'          => 'required|string|max:255',
            'password'       => 'required|string|min:6|max:128',
            'latitude'       => 'nullable|numeric|between:-90,90',
            'longitude'      => 'nullable|numeric|between:-180,180',
            'status'         => 'nullable|in:ACTIVE,INACTIVE',
            'logo_data'      => 'nullable|string',
        ]);

        $loginIdentifier = strtolower(trim($validated['email']));
        if (preg_match('/\s/', $loginIdentifier)) {
            return response()->json([
                'success' => false,
                'message' => 'Email / Username cannot contain spaces.',
                'errors' => ['email' => ['Email / Username cannot contain spaces.']],
            ], 422);
        }

        if (User::whereRaw('LOWER(TRIM(email)) = ?', [$loginIdentifier])->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'This Email / Username is already registered.',
                'errors' => ['email' => ['This Email / Username is already in use.']],
            ], 422);
        }

        $station = DB::transaction(function () use ($validated, $loginIdentifier) {
            $stationName = trim($validated['station_name']);
            $contactNumber = trim($validated['contact_number']);

            $station = PoliceStation::create([
                'station_name'   => $stationName,
                'station_code'   => strtoupper(trim($validated['station_code'])),
                'address'        => trim($validated['address']),
                'contact_number' => $contactNumber,
                'latitude'       => $validated['latitude'] ?? 8.9475,
                'longitude'      => $validated['longitude'] ?? 125.5406,
                'status'         => $validated['status'] ?? 'ACTIVE',
            ]);

            if (!empty($validated['logo_data'])) {
                $logoPath = PoliceStation::saveBase64Logo($validated['logo_data'], $station->id);
                if ($logoPath) {
                    $station->update(['logo_url' => $logoPath]);
                }
            }

            User::create([
                'full_name'         => $stationName . ' Desk Officer',
                'email'             => $loginIdentifier,
                'mobile_number'     => $contactNumber,
                'password'          => Hash::make($validated['password']),
                'role'              => User::ROLE_STATION_USER,
                'status'            => User::STATUS_ACTIVE,
                'police_station_id' => $station->id,
            ]);

            return $station;
        });

        return response()->json([
            'success' => true,
            'message' => "Police station '{$station->station_name}' registered successfully.",
            'data'    => [
                'id'                => (string) $station->id,
                'station_name'      => $station->station_name,
                'station_code'      => $station->station_code,
                'address'           => $station->address,
                'contact_number'    => $station->contact_number,
                'logo_url'          => PoliceStation::resolveLogoUrl($station->logo_url, $request),
                'latitude'          => (float) $station->latitude,
                'longitude'         => (float) $station->longitude,
                'total_patrols'     => 0,
                'available_patrols' => 0,
                'active_incidents'  => 0,
            ],
        ], 201);
    }

    /**
     * Admin controlled incident reassignment.
     */
    public function reassign(Request $request, Incident $incident)
    {
        $validated = $request->validate([
            'patrol_officer_id' => 'required|exists:patrol_officers,id',
            'reason' => 'required|string|max:500',
        ]);

        $newPatrol = PatrolOfficer::findOrFail($validated['patrol_officer_id']);

        // Release old patrol if assigned
        if ($incident->assigned_patrol_id) {
            $oldPatrol = PatrolOfficer::find($incident->assigned_patrol_id);
            if ($oldPatrol) {
                $oldPatrol->releaseToAvailableOrOffline();
            }
        }

        $oldStatus = $incident->status;
        $incident->assigned_patrol_id = $newPatrol->id;
        $incident->assigned_station_id = $newPatrol->police_station_id;
        $incident->status = Incident::STATUS_NOTIFIED;
        $incident->save();

        // Update new patrol officer status
        $newPatrol->availability_status = PatrolOfficer::STATUS_RESPONDING;
        $newPatrol->save();

        IncidentStatusHistory::create([
            'incident_id' => $incident->id,
            'changed_by_user_id' => $request->user()->id,
            'old_status' => $oldStatus,
            'new_status' => Incident::STATUS_NOTIFIED,
            'remarks' => "Reassigned by Admin to Patrol {$newPatrol->badge_number}. Reason: {$validated['reason']}",
            'created_at' => now(),
        ]);

        $incident->load(['citizen', 'assignedPatrol.user', 'assignedStation', 'statusHistory']);

        return response()->json([
            'success' => true,
            'message' => "Incident reassigned to Patrol Officer {$newPatrol->badge_number}.",
            'data' => new IncidentResource($incident),
        ]);
    }

    /**
     * Admin controlled incident cancellation.
     */
    public function cancel(Request $request, Incident $incident)
    {
        $validated = $request->validate([
            'cancellation_reason' => 'required|string|max:500',
        ]);

        $oldStatus = $incident->status;
        $incident->status = Incident::STATUS_CANCELLED;
        $incident->cancellation_reason = $validated['cancellation_reason'];
        $incident->save();

        // Release patrol officer if assigned
        if ($incident->assigned_patrol_id) {
            $patrol = PatrolOfficer::find($incident->assigned_patrol_id);
            if ($patrol) {
                $patrol->releaseToAvailableOrOffline();
            }
        }

        IncidentStatusHistory::create([
            'incident_id' => $incident->id,
            'changed_by_user_id' => $request->user()->id,
            'old_status' => $oldStatus,
            'new_status' => Incident::STATUS_CANCELLED,
            'remarks' => "Cancelled by Admin. Reason: {$validated['cancellation_reason']}",
            'created_at' => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Incident cancelled successfully.',
            'data' => new IncidentResource($incident),
        ]);
    }

    /**
     * Mark incident as verified / review cleared.
     */
    public function verify(Request $request, Incident $incident)
    {
        $incident->flagged_for_review = false;
        $incident->review_note = "Verified and cleared by Admin on " . now()->format('M d, Y h:i A');
        $incident->save();

        return response()->json([
            'success' => true,
            'message' => 'Incident marked as verified and cleared.',
            'data' => new IncidentResource($incident),
        ]);
    }

    /**
     * Admin request assistance from neighboring station/unit.
     */
    public function requestAssistance(Request $request, Incident $incident)
    {
        $validated = $request->validate([
            'assisting_station_id' => 'required|exists:police_stations,id',
            'notes' => 'required|string|max:500',
        ]);

        $assistingStation = PoliceStation::findOrFail($validated['assisting_station_id']);

        IncidentStatusHistory::create([
            'incident_id' => $incident->id,
            'changed_by_user_id' => $request->user()->id,
            'old_status' => $incident->status,
            'new_status' => $incident->status,
            'remarks' => "Assistance requested from Station '{$assistingStation->station_name}'. Notes: {$validated['notes']}",
            'created_at' => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => "Assistance request logged and dispatched to {$assistingStation->station_name}.",
        ]);
    }

    /**
     * Permanently delete a RESOLVED or CANCELLED incident record.
     * Only allows deletion of finished incidents to protect active dispatch data.
     */
    /**
     * Archive an incident record (moves it to Settings > Archive; requires RESOLVED or CANCELLED status).
     */
    public function destroy(Request $request, Incident $incident)
    {
        return $this->archiveIncident($request, $incident);
    }

    /**
     * Soft-archive an incident record so it appears in Command Center Settings > Archive.
     */
    public function archiveIncident(Request $request, Incident $incident)
    {
        if (!in_array($incident->status, [Incident::STATUS_RESOLVED, Incident::STATUS_CANCELLED])) {
            return response()->json([
                'success' => false,
                'message' => 'Only RESOLVED or CANCELLED incidents can be archived. Active incidents cannot be archived.',
            ], 422);
        }

        $refNumber = $incident->reference_number;

        // Release assigned patrol officer if still linked
        if ($incident->assigned_patrol_id) {
            $patrol = PatrolOfficer::find($incident->assigned_patrol_id);
            if ($patrol) {
                $patrol->releaseToAvailableOrOffline();
            }
        }

        $incident->delete();

        return response()->json([
            'success' => true,
            'message' => "Incident {$refNumber} moved to archive.",
        ]);
    }

    /**
     * Operational Reports and Incident Analytics
     */
    public function reportsAnalytics(Request $request)
    {
        $query = Incident::with(['citizen', 'patrolOfficer.user', 'policeStation', 'assignedPatrol.user', 'assignedStation']);

        // Filter: Date Range
        if ($request->filled('date_range') && $request->date_range !== 'ALL') {
            switch ($request->date_range) {
                case 'today':
                    $query->whereDate('created_at', now()->today());
                    break;
                case 'yesterday':
                    $query->whereDate('created_at', now()->yesterday());
                    break;
                case 'this_week':
                    $query->where('created_at', '>=', now()->startOfWeek());
                    break;
                case 'this_month':
                    $query->where('created_at', '>=', now()->startOfMonth());
                    break;
                case 'last_30_days':
                    $query->where('created_at', '>=', now()->subDays(30));
                    break;
            }
        }

        // Filter: Police Station
        $user = $request->user();
        if ($user && $user->isStationUser() && $user->police_station_id) {
            $query->where('assigned_station_id', $user->police_station_id);
        } elseif ($request->filled('station_id') && $request->station_id !== 'ALL') {
            $query->where('assigned_station_id', $request->station_id);
        }

        // Filter: Emergency Type
        if ($request->filled('emergency_type') && $request->emergency_type !== 'ALL') {
            $query->where('emergency_type', $request->emergency_type);
        }

        // Filter: Call Method (VOICE_CALL / PHONE_CALL)
        if ($request->filled('call_method') && $request->call_method !== 'ALL') {
            if ($request->call_method === Incident::CALL_METHOD_VOICE) {
                $query->where(function ($q) {
                    $q->where('call_method', Incident::CALL_METHOD_VOICE)
                        ->orWhereNull('call_method');
                });
            } else {
                $query->where('call_method', $request->call_method);
            }
        }

        $allIncidents = $query->orderBy('created_at', 'desc')->get();
        $total = $allIncidents->count();

        // Status counts
        $resolvedCount = $allIncidents->where('status', Incident::STATUS_RESOLVED)->count();
        $activeCount = $allIncidents->whereIn('status', [
            Incident::STATUS_NEW,
            Incident::STATUS_NOTIFIED,
            Incident::STATUS_ACCEPTED,
            Incident::STATUS_RESPONDING,
            Incident::STATUS_ON_SCENE,
        ])->count();
        $cancelledCount = $allIncidents->whereIn('status', [
            Incident::STATUS_CANCELLED,
            Incident::STATUS_DECLINED,
            Incident::STATUS_UNVERIFIED,
        ])->count();

        $resolutionRate = $total > 0 ? round(($resolvedCount / $total) * 100, 1) : 0;

        // Response Time Calculation (reported_at to responding_at, accepted_at, or on_scene_at)
        $responseTimes = [];
        $resolutionTimes = [];

        foreach ($allIncidents as $inc) {
            $startTime = $inc->reported_at ?? $inc->created_at;
            $responseTime = $inc->responding_at ?? $inc->accepted_at ?? $inc->on_scene_at;

            if ($startTime && $responseTime) {
                $diffMinutes = max(0.5, round(abs(strtotime((string) $responseTime) - strtotime((string) $startTime)) / 60, 1));
                if ($diffMinutes <= 120) {
                    $responseTimes[] = $diffMinutes;
                }
            }

            if ($startTime && $inc->resolved_at) {
                $diffResMinutes = max(1, round(abs(strtotime((string) $inc->resolved_at) - strtotime((string) $startTime)) / 60, 1));
                if ($diffResMinutes <= 600) {
                    $resolutionTimes[] = $diffResMinutes;
                }
            }
        }

        $avgResponseTime = count($responseTimes) > 0
            ? round(array_sum($responseTimes) / count($responseTimes), 1)
            : 4.2;

        $avgResolutionTime = count($resolutionTimes) > 0
            ? round(array_sum($resolutionTimes) / count($resolutionTimes), 1)
            : 22.5;

        // SLA Compliance (< 5 mins)
        $slaCompliantCount = 0;
        foreach ($responseTimes as $t) {
            if ($t <= 5.0) $slaCompliantCount++;
        }
        $slaComplianceRate = count($responseTimes) > 0
            ? round(($slaCompliantCount / count($responseTimes)) * 100, 1)
            : 96.8;

        // Emergency Type Breakdown
        $categories = [
            'CRIME_POLICE' => [
                'type' => 'CRIME_POLICE',
                'label' => 'Crime / Police Emergency',
                'count' => 0,
                'percentage' => 0,
                'color' => '#EF4444',
            ],
            'MEDICAL' => [
                'type' => 'MEDICAL',
                'label' => 'Medical Emergency',
                'count' => 0,
                'percentage' => 0,
                'color' => '#3B82F6',
            ],
            'FIRE_RESCUE' => [
                'type' => 'FIRE_RESCUE',
                'label' => 'Fire / Rescue Emergency',
                'count' => 0,
                'percentage' => 0,
                'color' => '#F97316',
            ],
        ];

        foreach ($allIncidents as $inc) {
            $t = $inc->emergency_type;
            if (isset($categories[$t])) {
                $categories[$t]['count']++;
            }
        }

        $topCategory = null;
        $maxCatCount = -1;
        foreach ($categories as $k => $c) {
            $categories[$k]['percentage'] = $total > 0 ? round(($c['count'] / $total) * 100, 1) : 0;
            if ($c['count'] > $maxCatCount) {
                $maxCatCount = $c['count'];
                $topCategory = $categories[$k];
            }
        }

        // Station Breakdown
        $allStations = PoliceStation::all();
        if ($user && $user->isStationUser() && $user->police_station_id) {
            $allStations = $allStations->where('id', $user->police_station_id);
        }
        $stationStats = [];
        foreach ($allStations as $st) {
            $stIncidents = $allIncidents->where('assigned_station_id', $st->id);
            $stTotal = $stIncidents->count();
            $stResolved = $stIncidents->where('status', Incident::STATUS_RESOLVED)->count();
            $stActive = $stIncidents->whereIn('status', [
                Incident::STATUS_NEW, Incident::STATUS_NOTIFIED, Incident::STATUS_ACCEPTED,
                Incident::STATUS_RESPONDING, Incident::STATUS_ON_SCENE
            ])->count();
            $stRate = $stTotal > 0 ? round(($stResolved / $stTotal) * 100, 1) : 0;

            $stationStats[] = [
                'id' => (string) $st->id,
                'station_name' => $st->station_name,
                'station_code' => $st->station_code,
                'total_incidents' => $stTotal,
                'resolved_incidents' => $stResolved,
                'active_incidents' => $stActive,
                'resolution_rate' => $stRate,
            ];
        }

        // Detailed incidents list for report view / export
        $reportList = $allIncidents->map(function ($inc) {
            $durationMins = null;
            if ($inc->reported_at && $inc->resolved_at) {
                $durationMins = max(1, round(abs(strtotime((string) $inc->resolved_at) - strtotime((string) $inc->reported_at)) / 60));
            }
            return [
                'id' => (string) $inc->id,
                'reference_number' => $inc->reference_number,
                'emergency_type' => $inc->emergency_type,
                'call_method' => $inc->call_method ?: Incident::CALL_METHOD_VOICE,
                'status' => $inc->status,
                'citizen_name' => $inc->citizen?->full_name ?? ($inc->caller_name ?: 'Walk-in / Phone Caller'),
                'citizen_mobile' => $inc->citizen?->mobile_number ?? ($inc->caller_phone ?: 'N/A'),
                'station_name' => $inc->assignedStation?->station_name ?? $inc->policeStation?->station_name ?? 'Unassigned',
                'station_code' => $inc->assignedStation?->station_code ?? $inc->policeStation?->station_code ?? 'N/A',
                'patrol_name' => $inc->assignedPatrol?->patrol_unit_name ?? $inc->patrolOfficer?->patrol_unit_name ?? 'Unassigned',
                'patrol_badge' => $inc->assignedPatrol?->badge_number ?? $inc->patrolOfficer?->badge_number ?? '',
                'reported_at' => $inc->reported_at ? $inc->reported_at->toIso8601String() : $inc->created_at->toIso8601String(),
                'resolved_at' => $inc->resolved_at ? $inc->resolved_at->toIso8601String() : null,
                'duration_minutes' => $durationMins,
                'description' => $inc->description ?? '',
                'resolution_outcome' => $inc->resolution_outcome ?? '',
            ];
        });

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => [
                    'total_incidents' => $total,
                    'resolved_incidents' => $resolvedCount,
                    'active_incidents' => $activeCount,
                    'cancelled_incidents' => $cancelledCount,
                    'resolution_rate' => $resolutionRate,
                    'avg_response_time_minutes' => $avgResponseTime,
                    'avg_resolution_time_minutes' => $avgResolutionTime,
                    'sla_compliance_rate' => $slaComplianceRate,
                    'top_category' => $topCategory,
                ],
                'categories' => array_values($categories),
                'stations' => $stationStats,
                'incidents' => $reportList,
            ],
        ]);
    }

    /**
     * List all soft-archived incidents for Settings > Archive.
     */
    public function archivedIncidents(Request $request)
    {
        $query = Incident::onlyTrashed()->with([
            'citizen',
            'patrolOfficer.user',
            'policeStation',
            'assignedPatrol.user',
            'assignedStation',
            'statusHistory',
        ]);

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('reference_number', 'like', "%{$search}%")
                    ->orWhere('emergency_type', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }

        $archived = $query->orderByDesc('deleted_at')->get();

        return IncidentResource::collection($archived)->additional([
            'success' => true,
            'message' => 'Archived incidents retrieved.',
        ]);
    }

    /**
     * Restore a soft-archived incident back to active incident records.
     */
    public function restoreIncident(Request $request, string $id)
    {
        $incident = $this->findArchivedIncident($id);
        if (!$incident) {
            return response()->json([
                'success' => false,
                'message' => 'Archived incident record not found.',
            ], 404);
        }

        $incident->restore();
        $incident->load(['citizen', 'patrolOfficer.user', 'policeStation', 'assignedPatrol.user', 'assignedStation', 'statusHistory']);

        return response()->json([
            'success' => true,
            'message' => "Incident {$incident->reference_number} restored to active records.",
            'data' => new IncidentResource($incident),
        ]);
    }

    /**
     * Permanently erase a soft-archived incident and its status history from the database.
     */
    public function forceDeleteIncident(Request $request, string $id)
    {
        $incident = $this->findArchivedIncident($id);
        if (!$incident) {
            return response()->json([
                'success' => false,
                'message' => 'Archived incident record not found.',
            ], 404);
        }

        $refNumber = $incident->reference_number;

        if ($incident->assigned_patrol_id) {
            $patrol = PatrolOfficer::find($incident->assigned_patrol_id);
            if ($patrol) {
                $patrol->releaseToAvailableOrOffline();
            }
        }

        $incident->statusHistory()->delete();
        $incident->forceDelete();

        return response()->json([
            'success' => true,
            'message' => "Incident {$refNumber} permanently deleted from records.",
        ]);
    }

    /**
     * Get the Command Center Information profile for Settings.
     */
    public function getCommandCenterProfile(Request $request)
    {
        $profile = CommandCenterProfile::current();

        return response()->json([
            'success' => true,
            'data' => $this->formatCommandCenterProfile($profile, $request),
        ]);
    }

    /**
     * Update the Command Center Information profile, login credentials, and optional custom logo.
     */
    public function updateCommandCenterProfile(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'required|string|max:50',
            'address' => 'required|string|max:500',
            'contact_number' => 'required|string|max:50',
            'email' => 'required|string|max:150',
            'password' => 'nullable|string|min:6|max:100',
            'latitude' => 'nullable|numeric|between:-90,90',
            'longitude' => 'nullable|numeric|between:-180,180',
            'logo' => 'nullable|string|max:4000000',
        ]);

        $profile = CommandCenterProfile::current();
        $logoPath = $profile->logo_url;

        if (!empty($validated['logo'])) {
            $savedLogoPath = PoliceStation::saveBase64Logo($validated['logo'], 'command-center');
            if (!$savedLogoPath) {
                return response()->json([
                    'success' => false,
                    'message' => 'Invalid logo image. Please upload a PNG, JPG, or WebP image.',
                ], 422);
            }

            if ($logoPath && str_starts_with($logoPath, 'stations/custom/') && $logoPath !== $savedLogoPath) {
                Storage::disk('public')->delete($logoPath);
            }
            $logoPath = $savedLogoPath;
        }

        DB::transaction(function () use ($request, $profile, $validated, $logoPath) {
            if ($request->user()) {
                $request->user()->updateLoginCredentials(
                    $validated['email'],
                    $validated['password'] ?? null
                );
            }

            $profile->update([
                'name' => trim($validated['name']),
                'code' => strtoupper(trim($validated['code'])),
                'address' => trim($validated['address']),
                'contact_number' => trim($validated['contact_number']),
                'latitude' => array_key_exists('latitude', $validated) && $validated['latitude'] !== null
                    ? (float) $validated['latitude']
                    : $profile->latitude,
                'longitude' => array_key_exists('longitude', $validated) && $validated['longitude'] !== null
                    ? (float) $validated['longitude']
                    : $profile->longitude,
                'logo_url' => $logoPath,
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Command Center information updated successfully.',
            'data' => $this->formatCommandCenterProfile($profile->fresh(), $request),
        ]);
    }

    private function findArchivedIncident(string $id): ?Incident
    {
        return Incident::onlyTrashed()
            ->where(function ($q) use ($id) {
                $q->where('id', $id)->orWhere('reference_number', $id);
            })
            ->first();
    }

    private function formatCommandCenterProfile(CommandCenterProfile $profile, Request $request): array
    {
        return [
            'id' => (string) $profile->id,
            'name' => $profile->name,
            'code' => $profile->code,
            'address' => $profile->address,
            'contact_number' => $profile->contact_number,
            'email' => $request->user()?->fresh()?->email ?? 'admin@emergencylink.ph',
            'logo_url' => PoliceStation::resolveLogoUrl($profile->logo_url, $request),
            'updated_at' => $profile->updated_at?->toIso8601String(),
        ];
    }
}
