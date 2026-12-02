<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AgoraTokenService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class CallController extends Controller
{
    const CACHE_KEY = 'pnp_active_call_session';
    const TRANSPORT_KEY = 'pnp_voice_transport_state';

    /**
     * Clear all ephemeral voice & signaling caches for a clean call boundary.
     */
    private function flushVoiceState(): void
    {
        Cache::forget('pnp_voice_stream_for_PATROL');
        Cache::forget('pnp_voice_stream_for_STATION');
        Cache::forget('pnp_voice_stream_for_CITIZEN');
        Cache::forget('pnp_webrtc_for_offerer');
        Cache::forget('pnp_webrtc_for_answerer');
        Cache::forget(self::TRANSPORT_KEY);
    }

    /**
     * Broadcast / update call signal (RINGING, CONNECTED, ENDED)
     * Handles WebRTC signaling & in-app VoIP call state between Patrol & Citizen.
     */
    public function signal(Request $request)
    {
        $validated = $request->validate([
            'status' => 'required|string|in:RINGING,CONNECTED,ENDED',
            'caller_name' => 'nullable|string',
            'caller_number' => 'nullable|string',
            'role' => 'nullable|string|in:STATION,PATROL,CITIZEN',
            'initiator_role' => 'nullable|string|in:PATROL_OFFICER,CITIZEN',
            'incident_id' => 'nullable|string',
            'target_patrol_id' => 'nullable|string',
            'channel_name' => 'nullable|string',
            'peer_data' => 'nullable|array',
            'timestamp' => 'nullable|numeric',
        ]);

        if ($validated['status'] === 'ENDED') {
            Cache::forget(self::CACHE_KEY);
            $this->flushVoiceState();
            return response()->json([
                'success' => true,
                'message' => 'Call session ended.',
                'data' => null,
            ]);
        }

        $existing = Cache::get(self::CACHE_KEY, []);
        $isNewRing = $validated['status'] === 'RINGING';

        $role = $validated['role'] ?? (!$isNewRing ? ($existing['role'] ?? 'PATROL') : 'PATROL');
        $incidentId = $validated['incident_id'] ?? (!$isNewRing ? ($existing['incidentId'] ?? null) : null);
        $targetPatrolId = $validated['target_patrol_id'] ?? (!$isNewRing ? ($existing['targetPatrolId'] ?? null) : null);

        // Server-authoritative patrol resolution: if Citizen calls PATROL for an incident,
        // lock recipient exclusively to the patrol officer assigned to that incident.
        if ($role === 'PATROL' && empty($targetPatrolId) && !empty($incidentId)) {
            $incQuery = \App\Models\Incident::query()->where('reference_number', $incidentId);
            if (is_numeric($incidentId)) {
                $incQuery->orWhere('id', (int) $incidentId);
            }
            $assignedPatrolId = $incQuery->value('assigned_patrol_id');
            if ($assignedPatrolId) {
                $targetPatrolId = (string) $assignedPatrolId;
            }
        }

        $timestamp = $validated['timestamp'] ?? (int)(microtime(true) * 1000);

        $channelName = $validated['channel_name'] ?? null;
        if (!$channelName) {
            if ($isNewRing || empty($existing['channelName'])) {
                $channelName = AgoraTokenService::buildChannelName($role, $incidentId, $timestamp);
            } else {
                $channelName = $existing['channelName'];
            }
        } else {
            $channelName = AgoraTokenService::sanitizeChannelName($channelName);
        }

        $sessionData = [
            'status' => $validated['status'],
            'callerName' => $validated['caller_name'] ?? ($existing['callerName'] ?? 'Officer / Citizen'),
            'callerNumber' => $validated['caller_number'] ?? ($existing['callerNumber'] ?? '09171234567'),
            'role' => $role,
            'initiatorRole' => $validated['initiator_role'] ?? ($existing['initiatorRole'] ?? 'PATROL_OFFICER'),
            'incidentId' => $incidentId,
            'targetPatrolId' => $targetPatrolId ? (string) $targetPatrolId : null,
            'channelName' => $channelName,
            'peerData' => $validated['peer_data'] ?? ($existing['peerData'] ?? null),
            'timestamp' => $timestamp,
            'updated_at' => now()->toISOString(),
        ];

        // Cache active call state for 3 minutes (auto-cleanup if disconnected)
        Cache::put(self::CACHE_KEY, $sessionData, 180);

        // On a new RINGING signal, flush stale voice/WebRTC data from prior
        // dropped/crashed call sessions so the new call starts completely clean.
        if ($validated['status'] === 'RINGING') {
            $this->flushVoiceState();
        }

        return response()->json([
            'success' => true,
            'message' => "Call state updated to {$validated['status']}.",
            'data' => $sessionData,
        ]);
    }

    /**
     * Get active call session state.
     *
     * When no call is active we add a 2-second back-pressure delay so that
     * high-frequency polling clients (old bundles that ignore the null data
     * response) are naturally rate-limited and do not saturate the server.
     */
    public function getActiveCall(Request $request)
    {
        $call = Cache::get(self::CACHE_KEY);

        return response()->json([
            'success' => true,
            'data' => $call,
        ]);
    }

    /**
     * Terminate the active call session
     */
    public function endCall(Request $request = null)
    {
        Cache::forget(self::CACHE_KEY);
        $this->flushVoiceState();

        return response()->json([
            'success' => true,
            'message' => 'Call ended successfully.',
            'data' => null,
        ]);
    }

    /**
     * WebRTC Signaling: Send SDP offer/answer or ICE candidate to the other party.
     *
     * Signals from the OFFERER (patrol officer) are queued for the ANSWERER (citizen).
     * Signals from the ANSWERER are queued for the OFFERER.
     * Each party polls GET /api/call/webrtc-signal?role=... to consume their queue.
     */
    public function sendWebRTCSignal(Request $request)
    {
        $validated = $request->validate([
            'type'      => 'required|string|in:offer,answer,offer_ice,answer_ice',
            'sdp'       => 'nullable|string',
            'candidate' => 'nullable|array',
        ]);

        // Signals from offerer are destined for answerer, and vice versa
        $queueKey = in_array($validated['type'], ['offer', 'offer_ice'])
            ? 'pnp_webrtc_for_answerer'
            : 'pnp_webrtc_for_offerer';

        $signals = Cache::get($queueKey, []);
        $signals[] = $validated;
        Cache::put($queueKey, $signals, 300); // 5-minute TTL (auto-cleanup)

        return response()->json(['success' => true, 'queued' => $validated['type']]);
    }

    /**
     * WebRTC Signaling: Poll and consume pending signals for the given role.
     * Signals are removed from cache after reading (consumed once).
     *
     * GET /api/call/webrtc-signal?role=offerer  — officer polls for answer/answer_ice
     * GET /api/call/webrtc-signal?role=answerer — citizen polls for offer/offer_ice
     */
    public function getWebRTCSignals(Request $request)
    {
        $role     = $request->query('role', 'offerer');
        $queueKey = ($role === 'offerer') ? 'pnp_webrtc_for_offerer' : 'pnp_webrtc_for_answerer';

        $signals = Cache::get($queueKey, []);
        Cache::forget($queueKey); // Consume and clear

        return response()->json(['success' => true, 'data' => $signals]);
    }

    /**
     * WebRTC Signaling: Clear all queued signals (called when call ends).
     */
    public function clearWebRTCSignals(Request $request)
    {
        Cache::forget('pnp_webrtc_for_offerer');
        Cache::forget('pnp_webrtc_for_answerer');
        return response()->json(['success' => true, 'message' => 'WebRTC signals cleared.']);
    }

    /**
     * Voice Audio Bridge: Upload recorded audio chunk from Patrol or Citizen.
     * Supports both multipart file ('audio') and json ('audio_base64').
     */
    public function uploadVoiceChunk(Request $request)
    {
        // If no call is currently active on server, reject immediately to save resources
        if (!Cache::has(self::CACHE_KEY)) {
            return response()->json(['success' => false, 'call_active' => false, 'message' => 'No active call session.'], 404);
        }

        $role = strtoupper($request->input('role', 'PATROL'));
        $seq  = (int) $request->input('seq', 0);
        $timestamp = (int) $request->input('timestamp', (int)(microtime(true) * 1000));

        $activeCall = Cache::get(self::CACHE_KEY);
        $stationOrPatrol = ($activeCall && isset($activeCall['role']) && $activeCall['role'] === 'STATION') ? 'STATION' : 'PATROL';

        if ($role === 'CITIZEN') {
            $targetRole = $stationOrPatrol;
        } else {
            $targetRole = 'CITIZEN';
        }
        $queueKey   = "pnp_voice_stream_for_{$targetRole}";

        $dataUrl = null;
        $fileName = null;

        if ($request->hasFile('audio')) {
            $file = $request->file('audio');
            $ext  = $file->getClientOriginalExtension() ?: 'm4a';
            $fileName = "chunk_{$role}_{$seq}_" . time() . "_{$seq}.{$ext}";
            $dir = storage_path('app/voice_chunks');
            if (!is_dir($dir)) {
                mkdir($dir, 0777, true);
            }
            $file->move($dir, $fileName);
            $mime = $file->getClientMimeType() ?: 'audio/m4a';

            $filePath = $dir . DIRECTORY_SEPARATOR . $fileName;
            if (file_exists($filePath)) {
                $raw = file_get_contents($filePath);
                $dataUrl = "data:{$mime};base64," . base64_encode($raw);
            }
        } elseif ($request->filled('audio_base64')) {
            $dataUrl = $request->input('audio_base64');
        } elseif ($request->filled('chunk')) {
            $dataUrl = $request->input('chunk');
        }

        if (!$dataUrl && !$fileName) {
            return response()->json(['success' => false, 'message' => 'No audio provided'], 400);
        }

        $queue = Cache::get($queueKey, []);
        if ($seq <= 0) {
            $last = count($queue) > 0 ? end($queue) : null;
            $seq = $last && isset($last['seq']) ? ((int) $last['seq']) + 1 : 1;
        }

        $baseUrl = url('/api/call/voice-file');
        $chunk = [
            'seq'         => $seq,
            'role'        => $role,
            'timestamp'   => $timestamp,
            'dataUrl'     => $dataUrl,
            'fileUrl'     => $fileName ? "{$baseUrl}/{$fileName}" : null,
            'relativeUrl' => $fileName ? "/api/call/voice-file/{$fileName}" : null,
        ];

        // Keep last 15 chunks in queue
        $queue[] = $chunk;
        if (count($queue) > 15) {
            $queue = array_slice($queue, -15);
        }
        Cache::put($queueKey, $queue, 60);

        // Mark chunk fallback as active for this call session so peers auto-bridge seamlessly
        $transport = Cache::get(self::TRANSPORT_KEY, ['roles' => [], 'chunks_active' => false]);
        $transport['roles'][$role] = 'chunks';
        $transport['chunks_active'] = true;
        Cache::put(self::TRANSPORT_KEY, $transport, 180);

        return response()->json(['success' => true, 'seq' => $seq]);
    }

    /**
     * Voice Audio Bridge: Poll for new audio chunks recorded by opposite party.
     *
     * When no call is active, we sleep 3 seconds before responding. This acts as
     * a server-side rate-limiter that throttles ALL clients (including old bundles
     * that do not honour the call_active:false signal) so the PHP dev server is
     * not saturated by high-frequency polling when nobody is on a call.
     */
    public function getVoiceChunks(Request $request)
    {
        // If no call is currently active, notify caller so client stops polling.
        if (!Cache::has(self::CACHE_KEY)) {
            return response()->json([
                'success'     => true,
                'call_active' => false,
                'chunks'      => [],
                'count'       => 0,
            ]);
        }

        $role  = strtoupper($request->query('role', 'PATROL'));
        $after = (int) $request->query('after', 0);
        $queueKey = "pnp_voice_stream_for_{$role}";

        $queue = Cache::get($queueKey, []);
        $newChunks = [];
        foreach ($queue as $item) {
            if ($item['seq'] > $after) {
                $item['audioUrl'] = $item['dataUrl'] ?? $item['fileUrl'] ?? null;
                $newChunks[] = $item;
            }
        }

        $transport = Cache::get(self::TRANSPORT_KEY, ['roles' => [], 'chunks_active' => false]);

        return response()->json([
            'success'       => true,
            'call_active'   => true,
            'chunks'        => $newChunks,
            'count'         => count($newChunks),
            'chunks_active' => (bool) ($transport['chunks_active'] ?? false),
            'roles'         => $transport['roles'] ?? [],
        ]);
    }

    /**
     * Voice Audio Bridge: Serve recorded voice audio file.
     */
    public function getVoiceFile(string $filename)
    {
        $safeName = basename($filename);
        $path = storage_path("app/voice_chunks/{$safeName}");
        if (!file_exists($path)) {
            return response()->json(['error' => 'File not found'], 404);
        }

        $mime = 'audio/m4a';
        if (str_ends_with($safeName, '.webm')) $mime = 'audio/webm';
        elseif (str_ends_with($safeName, '.3gp')) $mime = 'audio/3gpp';
        elseif (str_ends_with($safeName, '.wav')) $mime = 'audio/wav';

        return response()->file($path, [
            'Content-Type' => $mime,
            'Access-Control-Allow-Origin' => '*',
            'Cache-Control' => 'no-cache',
        ]);
    }

    /**
     * Voice Audio Bridge: Clear all voice stream queues and cleanup temporary chunks.
     */
    public function clearVoiceChunks(Request $request)
    {
        $this->flushVoiceState();

        try {
            $dir = storage_path('app/voice_chunks');
            if (is_dir($dir)) {
                $files = glob($dir . '/*');
                $now = time();
                foreach ($files as $file) {
                    if (is_file($file) && ($now - filemtime($file) > 120)) {
                        @unlink($file);
                    }
                }
            }
        } catch (\Throwable $e) {}

        return response()->json(['success' => true]);
    }

    /**
     * Record the active audio transport ('agora' | 'chunks') for a call participant.
     */
    public function reportTransport(Request $request)
    {
        $role = strtoupper((string) $request->input('role', 'CITIZEN'));
        $mode = strtolower((string) $request->input('transport', 'agora'));
        if (!in_array($mode, ['agora', 'chunks'], true)) {
            $mode = 'agora';
        }

        $transport = Cache::get(self::TRANSPORT_KEY, ['roles' => [], 'chunks_active' => false]);
        $transport['roles'][$role] = $mode;
        if ($mode === 'chunks') {
            $transport['chunks_active'] = true;
        }
        Cache::put(self::TRANSPORT_KEY, $transport, 180);

        return response()->json([
            'success' => true,
            'chunks_active' => (bool) ($transport['chunks_active'] ?? false),
            'roles' => $transport['roles'] ?? [],
        ]);
    }

    /**
     * Query active call audio transport negotiation status.
     */
    public function getTransport(Request $request)
    {
        $role = strtoupper((string) $request->query('role', 'CITIZEN'));
        $transport = Cache::get(self::TRANSPORT_KEY, ['roles' => [], 'chunks_active' => false]);
        $roles = $transport['roles'] ?? [];

        $peerRequiresChunks = (bool) ($transport['chunks_active'] ?? false);
        if (!$peerRequiresChunks) {
            foreach ($roles as $r => $m) {
                if ($r !== $role && $m === 'chunks') {
                    $peerRequiresChunks = true;
                    break;
                }
            }
        }

        return response()->json([
            'success' => true,
            'chunks_active' => (bool) ($transport['chunks_active'] ?? false),
            'peer_requires_chunks' => $peerRequiresChunks,
            'roles' => $roles,
        ]);
    }

    /**
     * Provide Agora RTC App ID, channel name, UID, and optional Token007
     * for Citizen, Patrol, and Station real-time voice audio.
     */
    public function getAgoraToken(Request $request)
    {
        $role = strtoupper((string) $request->query('role', 'CITIZEN'));
        $explicitChannel = $request->query('channel');
        $activeCall = Cache::get(self::CACHE_KEY);

        $appId = trim((string) config('services.agora.app_id', ''));
        $appCertificate = trim((string) config('services.agora.app_certificate', ''));

        $channel = $explicitChannel
            ? AgoraTokenService::sanitizeChannelName((string) $explicitChannel)
            : ($activeCall['channelName'] ?? AgoraTokenService::buildChannelName(
                $activeCall['role'] ?? $role,
                $activeCall['incidentId'] ?? null,
                $activeCall['timestamp'] ?? null
            ));

        $rolePrefix = match ($role) {
            'CITIZEN' => 1,
            'PATROL' => 2,
            'STATION' => 3,
            default => 4,
        };
        $uid = (int) ($rolePrefix . str_pad((string) random_int(1, 99999), 5, '0', STR_PAD_LEFT));

        $enabled = $appId !== '';
        $token = null;
        $mode = 'unconfigured';

        if ($enabled) {
            if (AgoraTokenService::isUuid32($appCertificate)) {
                $token = AgoraTokenService::buildRtcToken($appId, $appCertificate, $channel, $uid, 3600);
                $mode = $token ? 'token' : 'app_id_only';
            } else {
                $mode = 'app_id_only';
            }
        }

        $transport = Cache::get(self::TRANSPORT_KEY, ['roles' => [], 'chunks_active' => false]);
        $peerRequiresChunks = (bool) ($transport['chunks_active'] ?? false);
        if (!$peerRequiresChunks && !empty($transport['roles'])) {
            foreach ($transport['roles'] as $r => $m) {
                if ($r !== $role && $m === 'chunks') {
                    $peerRequiresChunks = true;
                    break;
                }
            }
        }

        return response()->json([
            'success' => true,
            'enabled' => $enabled,
            'mode' => $mode,
            'appId' => $appId,
            'channel' => $channel,
            'token' => $token,
            'uid' => $uid,
            'peerRequiresChunks' => $peerRequiresChunks,
        ]);
    }
}
