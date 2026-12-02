<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CitizenController;
use App\Http\Controllers\Api\IncidentController;
use App\Http\Controllers\Api\PatrolController;

/*
|--------------------------------------------------------------------------
| PNP EmergencyLink Central REST API Routes
|--------------------------------------------------------------------------
*/

// System Health Check
Route::get('/health', function () {
    return response()->json([
        'status' => 'healthy',
        'service' => 'PNP EmergencyLink API',
        'timestamp' => now()->toIso8601String(),
    ]);
});

// Public Evidence Media Retrieval (randomized filenames; Image/img tags do not send Bearer headers)
Route::get('/evidence/{folder}/{filename}', [IncidentController::class, 'getEvidenceFile'])
    ->where('folder', 'photos|videos');

// Public Custom Station Logo Retrieval
Route::get('/station-logos/{filename}', [\App\Http\Controllers\Api\StationController::class, 'getStationLogoFile']);

// Public Station Contact Directory (cached locally on mobile for offline native dialing)
Route::get('/stations/directory', [\App\Http\Controllers\Api\StationController::class, 'directory']);

// Public Authentication
Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
});

// In-App VoIP / WebRTC Emergency Call Signaling (Patrol <-> Citizen)
Route::prefix('call')->group(function () {
    // Call state machine (RINGING / CONNECTED / ENDED)
    Route::post('/signal', [\App\Http\Controllers\Api\CallController::class, 'signal']);
    Route::get('/signal', [\App\Http\Controllers\Api\CallController::class, 'getActiveCall']);
    Route::post('/end', [\App\Http\Controllers\Api\CallController::class, 'endCall']);
    Route::get('/agora-token', [\App\Http\Controllers\Api\CallController::class, 'getAgoraToken']);
    Route::post('/transport', [\App\Http\Controllers\Api\CallController::class, 'reportTransport']);
    Route::get('/transport', [\App\Http\Controllers\Api\CallController::class, 'getTransport']);

    // WebRTC SDP / ICE candidate relay (enables real two-way voice audio)
    Route::post('/webrtc-signal', [\App\Http\Controllers\Api\CallController::class, 'sendWebRTCSignal']);
    Route::get('/webrtc-signal', [\App\Http\Controllers\Api\CallController::class, 'getWebRTCSignals']);
    Route::post('/webrtc-clear', [\App\Http\Controllers\Api\CallController::class, 'clearWebRTCSignals']);

    // Real-Time Cross-Platform Voice Audio Bridge (Native Mobile & Web)
    Route::post('/voice-chunk', [\App\Http\Controllers\Api\CallController::class, 'uploadVoiceChunk']);
    Route::get('/voice-chunks', [\App\Http\Controllers\Api\CallController::class, 'getVoiceChunks']);
    Route::get('/voice-file/{filename}', [\App\Http\Controllers\Api\CallController::class, 'getVoiceFile']);
    Route::post('/voice-clear', [\App\Http\Controllers\Api\CallController::class, 'clearVoiceChunks']);
});

// Authenticated Routes (Requires Sanctum Token)
Route::middleware('auth:sanctum')->group(function () {

    // Common Auth Info
    Route::prefix('auth')->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/heartbeat', [AuthController::class, 'heartbeat']);
    });

    // ----------------------------------------------------
    // CITIZEN MOBILE APP ENDPOINTS
    // ----------------------------------------------------
    Route::middleware('role:CITIZEN')->group(function () {
        Route::get('/citizen/profile', [CitizenController::class, 'profile']);
        Route::put('/citizen/profile', [CitizenController::class, 'updateProfile']);
        Route::patch('/citizen/profile', [CitizenController::class, 'updateProfile']);
        Route::post('/incidents', [IncidentController::class, 'store']);
        Route::get('/citizen/incidents', [CitizenController::class, 'incidents']);
        Route::get('/citizen/active-incident', [CitizenController::class, 'activeIncident']);
    });

    // Common Incident Detail endpoint for all roles
    Route::get('/incidents/{incident}', [IncidentController::class, 'show']);

    // ----------------------------------------------------
    // PATROL OFFICER MOBILE APP ENDPOINTS
    // ----------------------------------------------------
    Route::middleware('role:PATROL_OFFICER,ADMIN,STATION_USER,CITIZEN')->group(function () {
        Route::get('/patrol/stats', [PatrolController::class, 'stats']);
        Route::get('/patrol/profile', [PatrolController::class, 'profile']);
        Route::patch('/patrol/status', [PatrolController::class, 'updateStatus']);
        Route::get('/patrol/active-incident', [PatrolController::class, 'activeIncident']);
        Route::get('/patrol/incidents', [PatrolController::class, 'incidents']);
        Route::get('/patrol/incidents/{incident}', [IncidentController::class, 'show']);
        Route::post('/patrol/incidents/{incident}/accept', [PatrolController::class, 'accept']);
        Route::post('/patrol/incidents/{incident}/decline', [PatrolController::class, 'decline']);
        Route::patch('/patrol/incidents/{incident}/status', [PatrolController::class, 'updateIncidentStatus']);
        Route::post('/patrol/incidents/{incident}/resolve', [PatrolController::class, 'resolve']);
        Route::post('/patrol/location', [PatrolController::class, 'updateLocation']);
        Route::post('/patrol/heartbeat', [AuthController::class, 'heartbeat']);
    });

    // ----------------------------------------------------
    // POLICE STATION DASHBOARD WEB ENDPOINTS
    // ----------------------------------------------------
    Route::middleware('role:STATION_USER,ADMIN')->group(function () {
        Route::get('/station/dashboard', [\App\Http\Controllers\Api\StationController::class, 'dashboard']);
        Route::get('/station/statistics', [\App\Http\Controllers\Api\StationController::class, 'dashboard']);
        Route::get('/station/incidents', [\App\Http\Controllers\Api\StationController::class, 'incidents']);
        Route::post('/station/incidents/phone-report', [\App\Http\Controllers\Api\StationController::class, 'storePhoneReport']);
        Route::get('/station/incidents/{incident}', [\App\Http\Controllers\Api\StationController::class, 'incidentDetail']);
        Route::get('/station/patrols', [\App\Http\Controllers\Api\StationController::class, 'patrols']);
        Route::post('/station/incidents/{incident}/dispatch', [\App\Http\Controllers\Api\StationController::class, 'dispatchPatrol']);
        Route::post('/station/incidents/{incident}/receive', [\App\Http\Controllers\Api\StationController::class, 'receiveIncident']);
        Route::get('/station/incoming-alerts', [\App\Http\Controllers\Api\StationController::class, 'incomingAlerts']);
        Route::get('/station/profile', [\App\Http\Controllers\Api\StationController::class, 'profile']);
        Route::put('/station/profile', [\App\Http\Controllers\Api\StationController::class, 'updateProfile']);
        Route::get('/station/reports/analytics', [\App\Http\Controllers\Api\AdminController::class, 'reportsAnalytics']);
        Route::get('/station/stations', [\App\Http\Controllers\Api\AdminController::class, 'stations']);

        // ── Station Patrol Unit Management (own station only) ──
        Route::get('/station/patrol-units', [\App\Http\Controllers\Api\PatrolUnitController::class, 'index']);
        Route::get('/station/patrol-units/{patrolUnit}', [\App\Http\Controllers\Api\PatrolUnitController::class, 'show']);
        Route::post('/station/patrol-units', [\App\Http\Controllers\Api\PatrolUnitController::class, 'store']);
        Route::put('/station/patrol-units/{patrolUnit}', [\App\Http\Controllers\Api\PatrolUnitController::class, 'update']);
        Route::patch('/station/patrol-units/{patrolUnit}', [\App\Http\Controllers\Api\PatrolUnitController::class, 'update']);
        Route::post('/station/patrol-units/{patrolUnit}/assign-unit', [\App\Http\Controllers\Api\PatrolUnitController::class, 'assignUnit']);
        Route::post('/station/patrol-units/{patrolUnit}/reassign', [\App\Http\Controllers\Api\PatrolUnitController::class, 'reassign']);
    });

    // ----------------------------------------------------
    // ADMIN COMMAND CENTER WEB ENDPOINTS
    // ----------------------------------------------------
    Route::middleware('role:ADMIN')->group(function () {
        Route::get('/admin/dashboard/stats', [\App\Http\Controllers\Api\AdminController::class, 'stats']);
        Route::get('/admin/incidents', [\App\Http\Controllers\Api\AdminController::class, 'incidents']);
        Route::get('/admin/incidents/{incident}', [\App\Http\Controllers\Api\AdminController::class, 'incidentDetail']);
        Route::post('/admin/incidents/{incident}/reassign', [\App\Http\Controllers\Api\AdminController::class, 'reassign']);
        Route::post('/admin/incidents/{incident}/cancel', [\App\Http\Controllers\Api\AdminController::class, 'cancel']);
        Route::post('/admin/incidents/{incident}/verify', [\App\Http\Controllers\Api\AdminController::class, 'verify']);
        Route::post('/admin/incidents/{incident}/request-assistance', [\App\Http\Controllers\Api\AdminController::class, 'requestAssistance']);
        Route::post('/admin/incidents/{incident}/archive', [\App\Http\Controllers\Api\AdminController::class, 'archiveIncident']);
        Route::delete('/admin/incidents/{incident}', [\App\Http\Controllers\Api\AdminController::class, 'destroy']);
        Route::get('/admin/incidents-archived', [\App\Http\Controllers\Api\AdminController::class, 'archivedIncidents']);
        Route::post('/admin/incidents/{id}/restore', [\App\Http\Controllers\Api\AdminController::class, 'restoreIncident']);
        Route::delete('/admin/incidents/{id}/force-delete', [\App\Http\Controllers\Api\AdminController::class, 'forceDeleteIncident']);
        Route::get('/admin/settings/command-center', [\App\Http\Controllers\Api\AdminController::class, 'getCommandCenterProfile']);
        Route::put('/admin/settings/command-center', [\App\Http\Controllers\Api\AdminController::class, 'updateCommandCenterProfile']);
        Route::patch('/admin/settings/command-center', [\App\Http\Controllers\Api\AdminController::class, 'updateCommandCenterProfile']);
        Route::get('/admin/patrols', [\App\Http\Controllers\Api\AdminController::class, 'patrols']);
        Route::get('/admin/stations', [\App\Http\Controllers\Api\AdminController::class, 'stations']);
        Route::post('/admin/stations', [\App\Http\Controllers\Api\AdminController::class, 'storeStation']);
        Route::get('/admin/reports/analytics', [\App\Http\Controllers\Api\AdminController::class, 'reportsAnalytics']);

        // ── Admin Patrol Unit Management (all stations) ──
        Route::get('/admin/patrol-units/stations', [\App\Http\Controllers\Api\PatrolUnitController::class, 'listStations']);
        Route::get('/admin/patrol-units', [\App\Http\Controllers\Api\PatrolUnitController::class, 'index']);
        Route::get('/admin/patrol-units/{patrolUnit}', [\App\Http\Controllers\Api\PatrolUnitController::class, 'show']);
        Route::post('/admin/patrol-units', [\App\Http\Controllers\Api\PatrolUnitController::class, 'store']);
        Route::put('/admin/patrol-units/{patrolUnit}', [\App\Http\Controllers\Api\PatrolUnitController::class, 'update']);
        Route::patch('/admin/patrol-units/{patrolUnit}', [\App\Http\Controllers\Api\PatrolUnitController::class, 'update']);
        Route::post('/admin/patrol-units/{patrolUnit}/assign-unit', [\App\Http\Controllers\Api\PatrolUnitController::class, 'assignUnit']);
        Route::post('/admin/patrol-units/{patrolUnit}/reassign', [\App\Http\Controllers\Api\PatrolUnitController::class, 'reassign']);
        Route::delete('/admin/patrol-units/{patrolUnit}', [\App\Http\Controllers\Api\PatrolUnitController::class, 'destroy']);
    });
});
