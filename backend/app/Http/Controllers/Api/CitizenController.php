<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Http\Resources\IncidentResource;
use App\Models\Incident;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CitizenController extends Controller
{
    /**
     * Get authenticated citizen profile.
     */
    public function profile(Request $request)
    {
        return response()->json([
            'success' => true,
            'data' => new UserResource($request->user()),
        ]);
    }

    /**
     * Update authenticated citizen profile (full name, email, mobile contact, optional password).
     */
    public function updateProfile(Request $request)
    {
        $rawMobile = preg_replace('/[\s\-]+/', '', (string) $request->input('mobile_number', ''));
        $request->merge(['mobile_number' => $rawMobile]);

        $validated = $request->validate([
            'full_name' => 'required|string|min:2|max:255',
            'email' => 'required|string|email|max:255',
            'mobile_number' => ['required', 'string', 'regex:/^(09|\+639)\d{9}$/'],
            'password' => 'nullable|string|min:6|max:100',
        ]);

        $user = $request->user();

        DB::transaction(function () use ($user, $validated) {
            $user->full_name = trim($validated['full_name']);
            $user->mobile_number = $validated['mobile_number'];
            $user->updateLoginCredentials(
                strtolower(trim($validated['email'])),
                $validated['password'] ?? null
            );
        });

        return response()->json([
            'success' => true,
            'message' => 'Citizen profile updated successfully.',
            'data' => new UserResource($user->fresh()),
        ]);
    }

    /**
     * Get incident history reported by this citizen.
     */
    public function incidents(Request $request)
    {
        $incidents = Incident::with(['assignedPatrol.user', 'assignedStation', 'statusHistory'])
            ->where('citizen_id', $request->user()->id)
            ->orderBy('created_at', 'desc')
            ->paginate(15);

        return IncidentResource::collection($incidents)->additional([
            'success' => true,
            'message' => 'Citizen incident history retrieved.',
        ]);
    }

    /**
     * Get citizen's current active incident (if any).
     */
    public function activeIncident(Request $request)
    {
        $activeIncident = Incident::where('citizen_id', $request->user()->id)
            ->whereIn('status', ['NEW', 'NOTIFIED', 'ACCEPTED', 'RESPONDING', 'ON_SCENE'])
            ->latest('id')
            ->first();

        if ($activeIncident) {
            $activeIncident->load(['citizen', 'patrolOfficer.user', 'policeStation', 'assignedPatrol.user', 'assignedStation', 'statusHistory']);
        }

        return response()->json([
            'success' => true,
            'data' => $activeIncident ? new IncidentResource($activeIncident) : null,
        ]);
    }
}
