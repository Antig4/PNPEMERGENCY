<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\PatrolOfficer;
use App\Http\Resources\UserResource;
use App\Http\Resources\PatrolOfficerResource;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * Register a new citizen account.
     */
    public function register(Request $request)
    {
        $validated = $request->validate([
            'full_name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'mobile_number' => ['required', 'string', 'regex:/^(09|\+639)\d{9}$/'],
            'password' => 'required|string|min:8',
        ]);

        $user = User::create([
            'full_name' => $validated['full_name'],
            'email' => strtolower($validated['email']),
            'mobile_number' => $validated['mobile_number'],
            'password' => Hash::make($validated['password']),
            'role' => User::ROLE_CITIZEN,
            'status' => User::STATUS_ACTIVE,
        ]);

        $token = $user->createToken('citizen_token')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Citizen account registered successfully.',
            'data' => [
                'token' => $token,
                'user' => new UserResource($user),
            ],
        ], 201);
    }

    /**
     * Authenticate citizen or patrol officer.
     */
    public function login(Request $request)
    {
        $validated = $request->validate([
            'email_or_badge' => 'required|string',
            'password' => 'required|string',
        ]);

        $input = trim($validated['email_or_badge']);
        $user = null;

        // Check if input matches email (case-insensitive for SQLite/PostgreSQL compatibility)
        if (filter_var($input, FILTER_VALIDATE_EMAIL)) {
            $user = User::whereRaw('LOWER(TRIM(email)) = ?', [strtolower($input)])->first();
        } else {
            // Check if input matches Patrol Officer badge number (case-insensitive)
            $officer = PatrolOfficer::whereRaw('UPPER(TRIM(badge_number)) = ?', [strtoupper($input)])->first();
            if ($officer) {
                $user = $officer->user;
            } else {
                $user = User::whereRaw('LOWER(TRIM(email)) = ?', [strtolower($input)])->first();
            }
        }

        if (!$user || !Hash::check($validated['password'], $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid credentials provided.',
                'errors' => ['credentials' => ['Invalid badge number/email or password.']],
            ], 401);
        }

        if ($user->status !== User::STATUS_ACTIVE) {
            return response()->json([
                'success' => false,
                'message' => "Account is currently {$user->status}. Contact police administrator.",
            ], 403);
        }

        $tokenName = $user->isPatrolOfficer() ? 'patrol_token' : ($user->isStationUser() ? 'station_token' : ($user->isAdmin() ? 'admin_token' : 'citizen_token'));
        $token = $user->createToken($tokenName)->plainTextToken;

        $user->load('policeStation');

        $userData = new UserResource($user);
        $officerData = null;

        if ($user->isPatrolOfficer()) {
            if ($user->patrolOfficer) {
                // Prune any previous stale tokens on fresh login
                $user->tokens()->delete();
                $token = $user->createToken('patrol_token')->plainTextToken;

                // On login, restore to AVAILABLE unless the officer has an active incident
                $activeIncident = $user->patrolOfficer->activeIncident();
                if (!$activeIncident) {
                    $user->patrolOfficer->update([
                        'availability_status' => \App\Models\PatrolOfficer::STATUS_AVAILABLE,
                        'location_updated_at' => now(),
                    ]);
                } else {
                    $user->patrolOfficer->update([
                        'location_updated_at' => now(),
                    ]);
                }
            }
            $user->load('patrolOfficer.policeStation');
            $officerData = new PatrolOfficerResource($user->patrolOfficer);
        }

        return response()->json([
            'success' => true,
            'message' => 'Login successful.',
            'data' => [
                'token' => $token,
                'user' => $userData,
                'patrol_officer' => $officerData,
            ],
        ]);
    }

    /**
     * Patrol officer heartbeat — called periodically by the mobile app to prove it is still running.
     * If the app is killed / crashes, heartbeats stop and the officer is auto-offlined
     * by the console command patrol:auto-offline (runs via scheduler every minute).
     */
    public function heartbeat(Request $request)
    {
        $user = $request->user();

        if ($user && $user->isPatrolOfficer() && $user->patrolOfficer) {
            // Just touch location_updated_at so we know the app is alive
            $user->patrolOfficer->update([
                'location_updated_at' => now(),
            ]);
        }

        return response()->json(['success' => true, 'ts' => now()->toISOString()]);
    }

    /**
     * Revoke current access token.
     */
    public function logout(Request $request)
    {
        $user = $request->user();
        if ($user && $user->isPatrolOfficer() && $user->patrolOfficer) {
            $user->patrolOfficer->update([
                'availability_status' => \App\Models\PatrolOfficer::STATUS_OFFLINE,
            ]);
            $user->tokens()->delete();
        } else {
            $request->user()->currentAccessToken()->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'Logged out successfully.',
        ]);
    }

    /**
     * Get currently authenticated user details.
     */
    public function me(Request $request)
    {
        $user = $request->user();
        $user->load('policeStation');
        $officerData = null;

        if ($user->isPatrolOfficer()) {
            if ($user->patrolOfficer) {
                // Only mark AVAILABLE if the officer is not in a special active state.
                // Never override RESPONDING or ON_SCENE with AVAILABLE via /me.
                // Also never bring back an OFFLINE/OFF_DUTY officer to AVAILABLE
                // just because they have a valid token — they must explicitly log in.
                $currentStatus = $user->patrolOfficer->availability_status;
                $stuckStatuses = [
                    \App\Models\PatrolOfficer::STATUS_OFFLINE,
                    \App\Models\PatrolOfficer::STATUS_OFF_DUTY,
                ];
                if (!in_array($currentStatus, $stuckStatuses)) {
                    // Already AVAILABLE / RESPONDING / ON_SCENE — keep as-is, just touch heartbeat
                    $user->patrolOfficer->touch();
                }
            }
            $user->load('patrolOfficer.policeStation');
            $officerData = new PatrolOfficerResource($user->patrolOfficer);
        }

        return response()->json([
            'success' => true,
            'data' => [
                'user' => new UserResource($user),
                'patrol_officer' => $officerData,
            ],
        ]);
    }
}
