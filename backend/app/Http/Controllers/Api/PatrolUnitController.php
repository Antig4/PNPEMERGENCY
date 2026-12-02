<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PatrolOfficer;
use App\Models\PoliceStation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

/**
 * PatrolUnitController
 *
 * Manages Patrol Officers (which represent patrol units in this system —
 * patrol_unit_name is the unit identifier on the patrol_officers table).
 *
 * Authorization:
 *  - ADMIN  : all stations
 *  - STATION_USER : own station only (enforced in every method)
 */
class PatrolUnitController extends Controller
{
    // ─── Helpers ─────────────────────────────────────────────────────────────

    /**
     * Resolve the caller's station scope.
     * STATION_USER → their own police_station_id (mandatory, cannot be overridden).
     * ADMIN         → optional ?station_id param, else null (means all stations).
     */
    private function resolveScope(Request $request): ?int
    {
        $user = $request->user();
        if ($user->isStationUser()) {
            return (int) $user->police_station_id;
        }
        if ($user->isAdmin() && $request->filled('station_id')) {
            return (int) $request->input('station_id');
        }
        return null; // admin → all stations
    }

    /**
     * Enforce that a given patrol officer belongs to the caller's station.
     * Returns 403 JSON response if unauthorized, null if ok.
     */
    private function authorizePatrol(Request $request, PatrolOfficer $patrol)
    {
        $user = $request->user();
        if ($user->isStationUser() && (int) $patrol->police_station_id !== (int) $user->police_station_id) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: This patrol unit belongs to another police station.',
            ], 403);
        }
        return null;
    }

    /** Serialize a patrol officer row for API responses. */
    private function serializeOfficer(PatrolOfficer $p): array
    {
        $p->loadMissing(['user', 'policeStation']);
        return [
            'id'                  => (string) $p->id,
            'user_id'             => (string) $p->user_id,
            'police_station_id'   => (string) $p->police_station_id,
            'badge_number'        => $p->badge_number,
            'patrol_unit_name'    => $p->patrol_unit_name,
            'availability_status' => $p->availability_status,
            'officer_name'        => $p->user?->full_name ?? 'Unknown',
            'mobile_number'       => $p->user?->mobile_number,
            'email'               => $p->user?->email,
            'police_station'      => $p->policeStation ? [
                'id'           => (string) $p->policeStation->id,
                'station_name' => $p->policeStation->station_name,
                'station_code' => $p->policeStation->station_code,
            ] : null,
            'current_latitude'    => $p->current_latitude ? (float) $p->current_latitude : null,
            'current_longitude'   => $p->current_longitude ? (float) $p->current_longitude : null,
            'location_updated_at' => $p->location_updated_at?->toISOString(),
            'created_at'          => $p->created_at?->toISOString(),
        ];
    }

    // ─── Patrol Officers ──────────────────────────────────────────────────────

    /**
     * GET /admin/patrol-units        (ADMIN — all or ?station_id=)
     * GET /station/patrol-units      (STATION_USER — own station only)
     */
    public function index(Request $request)
    {
        $scope = $this->resolveScope($request);

        $query = PatrolOfficer::with(['user', 'policeStation']);

        if ($scope) {
            $query->where('police_station_id', $scope);
        }

        // Optional search
        if ($request->filled('search')) {
            $s = '%' . $request->input('search') . '%';
            $query->where(function ($q) use ($s) {
                $q->where('badge_number', 'like', $s)
                  ->orWhere('patrol_unit_name', 'like', $s)
                  ->orWhereHas('user', fn($u) => $u->where('full_name', 'like', $s));
            });
        }

        // Optional status filter
        if ($request->filled('status')) {
            $query->where('availability_status', $request->input('status'));
        }

        $officers = $query->orderBy('patrol_unit_name')->get();

        return response()->json([
            'success' => true,
            'data'    => $officers->map(fn($p) => $this->serializeOfficer($p)),
        ]);
    }

    /**
     * GET /admin/patrol-units/{id}
     * GET /station/patrol-units/{id}
     */
    public function show(Request $request, PatrolOfficer $patrolUnit)
    {
        if ($err = $this->authorizePatrol($request, $patrolUnit)) return $err;
        return response()->json(['success' => true, 'data' => $this->serializeOfficer($patrolUnit)]);
    }

    /**
     * POST /admin/patrol-units
     * POST /station/patrol-units
     *
     * Creates a User (PATROL_OFFICER role) + linked PatrolOfficer row in one transaction.
     */
    public function store(Request $request)
    {
        $user  = $request->user();
        $scope = $this->resolveScope($request);

        // Determine police_station_id
        $stationId = $scope ?? (int) $request->input('police_station_id');

        if ($user->isStationUser()) {
            // Cannot choose a different station
            $stationId = (int) $user->police_station_id;
        }

        // Normalize credentials before uniqueness validation and persistence
        $request->merge([
            'full_name'        => trim((string) $request->input('full_name', '')),
            'email'            => strtolower(trim((string) $request->input('email', ''))),
            'mobile_number'    => $request->filled('mobile_number') ? trim((string) $request->input('mobile_number')) : null,
            'badge_number'     => strtoupper(trim((string) $request->input('badge_number', ''))),
            'patrol_unit_name' => $request->filled('patrol_unit_name') ? trim((string) $request->input('patrol_unit_name')) : null,
        ]);

        $validated = $request->validate([
            'full_name'           => 'required|string|max:150',
            'email'               => 'required|email|max:200|unique:users,email',
            'mobile_number'       => 'nullable|string|max:20',
            'password'            => 'required|string|min:8',
            'badge_number'        => 'required|string|max:50|unique:patrol_officers,badge_number',
            'patrol_unit_name'    => 'nullable|string|max:100',
            'availability_status' => ['nullable', Rule::in(['AVAILABLE', 'RESPONDING', 'ON_SCENE', 'OFF_DUTY', 'OFFLINE'])],
            'police_station_id'   => $user->isAdmin() ? 'required|exists:police_stations,id' : 'nullable',
        ]);

        if ($user->isAdmin() && !$stationId) {
            $stationId = (int) $validated['police_station_id'];
        }

        $station = PoliceStation::find($stationId);
        if (!$station) {
            return response()->json(['success' => false, 'message' => 'Police station not found.'], 404);
        }

        DB::beginTransaction();
        try {
            // 1. Create user account
            $newUser = User::create([
                'full_name'         => $validated['full_name'],
                'email'             => strtolower(trim($validated['email'])),
                'mobile_number'     => $validated['mobile_number'] ?? null,
                'password'          => Hash::make($validated['password']),
                'role'              => User::ROLE_PATROL_OFFICER,
                'status'            => User::STATUS_ACTIVE,
                'police_station_id' => $stationId,
            ]);

            // 2. Create patrol officer profile
            $patrol = PatrolOfficer::create([
                'user_id'             => $newUser->id,
                'police_station_id'   => $stationId,
                'badge_number'        => strtoupper(trim($validated['badge_number'])),
                'patrol_unit_name'    => $validated['patrol_unit_name'] ?? null,
                'availability_status' => $validated['availability_status'] ?? 'OFFLINE',
            ]);

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => "Patrol officer {$validated['full_name']} registered successfully.",
                'data'    => $this->serializeOfficer($patrol->fresh(['user', 'policeStation'])),
            ], 201);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => 'Failed to create patrol officer: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * PUT/PATCH /admin/patrol-units/{id}
     * PUT/PATCH /station/patrol-units/{id}
     *
     * Updates officer profile and/or patrol unit info. Does NOT change police_station_id
     * for station admins (enforced server-side).
     */
    public function update(Request $request, PatrolOfficer $patrolUnit)
    {
        if ($err = $this->authorizePatrol($request, $patrolUnit)) return $err;

        $user = $request->user();

        $mergeUpdates = [];
        if ($request->filled('full_name')) $mergeUpdates['full_name'] = trim((string) $request->input('full_name'));
        if ($request->filled('email')) $mergeUpdates['email'] = strtolower(trim((string) $request->input('email')));
        if ($request->filled('badge_number')) $mergeUpdates['badge_number'] = strtoupper(trim((string) $request->input('badge_number')));
        if ($request->has('mobile_number')) $mergeUpdates['mobile_number'] = $request->filled('mobile_number') ? trim((string) $request->input('mobile_number')) : null;
        if ($request->has('patrol_unit_name')) $mergeUpdates['patrol_unit_name'] = $request->filled('patrol_unit_name') ? trim((string) $request->input('patrol_unit_name')) : null;
        if ($mergeUpdates) {
            $request->merge($mergeUpdates);
        }

        $validated = $request->validate([
            'full_name'           => 'nullable|string|max:150',
            'email'               => ['nullable', 'email', 'max:200', Rule::unique('users', 'email')->ignore($patrolUnit->user_id)],
            'password'            => 'nullable|string|min:8',
            'mobile_number'       => 'nullable|string|max:20',
            'badge_number'        => ['nullable', 'string', 'max:50', Rule::unique('patrol_officers', 'badge_number')->ignore($patrolUnit->id)],
            'patrol_unit_name'    => 'nullable|string|max:100',
            'availability_status' => ['nullable', Rule::in(['AVAILABLE', 'RESPONDING', 'ON_SCENE', 'OFF_DUTY', 'OFFLINE'])],
            'police_station_id'   => $user->isAdmin() ? 'nullable|exists:police_stations,id' : 'prohibited',
        ]);

        DB::beginTransaction();
        try {
            // Update linked user record
            $userUpdates = array_filter([
                'full_name'     => $validated['full_name'] ?? null,
                'email'         => isset($validated['email']) ? strtolower(trim($validated['email'])) : null,
                'mobile_number' => $validated['mobile_number'] ?? null,
            ], fn($v) => $v !== null && $v !== '');
            if (!empty($validated['password'])) {
                $userUpdates['password'] = Hash::make($validated['password']);
            }
            if ($userUpdates && $patrolUnit->user) {
                $patrolUnit->user->update($userUpdates);
            }

            // Update patrol officer record
            $officerUpdates = array_filter([
                'badge_number'        => isset($validated['badge_number']) ? strtoupper(trim($validated['badge_number'])) : null,
                'patrol_unit_name'    => $validated['patrol_unit_name'] ?? null,
                'availability_status' => $validated['availability_status'] ?? null,
                'police_station_id'   => ($user->isAdmin() && isset($validated['police_station_id'])) ? $validated['police_station_id'] : null,
            ], fn($v) => $v !== null);
            if ($officerUpdates) {
                $patrolUnit->update($officerUpdates);
                // Sync user's station if admin changed station
                if ($user->isAdmin() && isset($validated['police_station_id']) && $patrolUnit->user) {
                    $patrolUnit->user->update(['police_station_id' => $validated['police_station_id']]);
                }
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Patrol officer updated successfully.',
                'data'    => $this->serializeOfficer($patrolUnit->fresh(['user', 'policeStation'])),
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => 'Update failed: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * POST /admin/patrol-units/{id}/assign-unit
     * POST /station/patrol-units/{id}/assign-unit
     *
     * Assigns or changes the patrol unit name (and optionally status) for an officer.
     * For station admins: the target officer must belong to their station.
     */
    public function assignUnit(Request $request, PatrolOfficer $patrolUnit)
    {
        if ($err = $this->authorizePatrol($request, $patrolUnit)) return $err;

        $validated = $request->validate([
            'patrol_unit_name'    => 'nullable|string|max:100',
            'availability_status' => ['nullable', Rule::in(['AVAILABLE', 'RESPONDING', 'ON_SCENE', 'OFF_DUTY', 'OFFLINE'])],
        ]);

        $patrolUnit->patrol_unit_name = $validated['patrol_unit_name'] ?? null;
        if (isset($validated['availability_status'])) {
            $patrolUnit->availability_status = $validated['availability_status'];
        }
        $patrolUnit->save();

        $msg = $patrolUnit->patrol_unit_name
            ? "Officer assigned to unit '{$patrolUnit->patrol_unit_name}' successfully."
            : "Officer unassigned from unit successfully.";

        return response()->json([
            'success' => true,
            'message' => $msg,
            'data'    => $this->serializeOfficer($patrolUnit->fresh(['user', 'policeStation'])),
        ]);
    }

    /**
     * POST /admin/patrol-units/{id}/reassign
     * POST /station/patrol-units/{id}/reassign
     *
     * Moves an officer to a different patrol unit name, or (admin only) to a different station.
     */
    public function reassign(Request $request, PatrolOfficer $patrolUnit)
    {
        if ($err = $this->authorizePatrol($request, $patrolUnit)) return $err;

        $user = $request->user();

        $validated = $request->validate([
            'patrol_unit_name'  => 'required|string|max:100',
            'police_station_id' => $user->isAdmin() ? 'nullable|exists:police_stations,id' : 'prohibited',
            'reason'            => 'nullable|string|max:500',
        ]);

        DB::beginTransaction();
        try {
            $patrolUnit->patrol_unit_name = $validated['patrol_unit_name'];

            if ($user->isAdmin() && !empty($validated['police_station_id'])) {
                $patrolUnit->police_station_id = $validated['police_station_id'];
                if ($patrolUnit->user) {
                    $patrolUnit->user->update(['police_station_id' => $validated['police_station_id']]);
                }
            }

            $patrolUnit->save();
            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Patrol officer reassigned successfully.',
                'data'    => $this->serializeOfficer($patrolUnit->fresh(['user', 'policeStation'])),
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => 'Reassignment failed: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * GET /admin/patrol-units/stations
     * Returns all police stations (for admin dropdowns).
     */
    public function listStations(Request $request)
    {
        $stations = PoliceStation::where('status', 'ACTIVE')
            ->orderBy('station_name')
            ->get(['id', 'station_name', 'station_code', 'address', 'contact_number']);

        return response()->json([
            'success' => true,
            'data'    => $stations->map(fn($s) => [
                'id'           => (string) $s->id,
                'station_name' => $s->station_name,
                'station_code' => $s->station_code,
                'address'      => $s->address,
                'contact_number' => $s->contact_number,
            ]),
        ]);
    }

    /**
     * DELETE /admin/patrol-units/{id}   (admin only)
     * Soft-disables by setting status OFFLINE & deactivating the user account.
     * Does not hard-delete to preserve incident history.
     */
    public function destroy(Request $request, PatrolOfficer $patrolUnit)
    {
        if (!$request->user()->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Only admins can delete patrol officers.'], 403);
        }

        DB::beginTransaction();
        try {
            $patrolUnit->availability_status = PatrolOfficer::STATUS_OFFLINE;
            $patrolUnit->save();

            if ($patrolUnit->user) {
                $patrolUnit->user->update(['status' => User::STATUS_INACTIVE]);
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Patrol officer deactivated. Incident history is preserved.',
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }
}
