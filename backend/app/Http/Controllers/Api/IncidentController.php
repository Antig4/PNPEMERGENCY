<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Incident;
use App\Http\Resources\IncidentResource;
use App\Services\DispatchService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class IncidentController extends Controller
{
    protected DispatchService $dispatchService;

    public function __construct(DispatchService $dispatchService)
    {
        $this->dispatchService = $dispatchService;
    }

    /**
     * Create emergency incident and invoke GIS Dispatch.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'emergency_type' => 'required|string|in:CRIME_POLICE,MEDICAL,FIRE_RESCUE',
            'latitude' => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
            'location_accuracy' => 'nullable|numeric|min:0',
            'description' => 'nullable|string|max:2000',
            'photo_url' => 'nullable|string',
            'video_url' => 'nullable|string',
            'photo' => 'nullable',
            'video' => 'nullable',
        ]);

        $citizen = $request->user();

        // Process photo evidence file upload or string/data URI if present
        $photoUrl = $request->input('photo_url') ?: ($request->input('photo') && is_string($request->input('photo')) ? $request->input('photo') : null);
        if ($request->hasFile('photo')) {
            $path = $request->file('photo')->store('evidence/photos', 'public');
            $photoUrl = '/api/' . ltrim($path, '/');
        }

        // Process video evidence file upload or string/data URI if present
        $videoUrl = $request->input('video_url') ?: ($request->input('video') && is_string($request->input('video')) ? $request->input('video') : null);
        if ($request->hasFile('video')) {
            $path = $request->file('video')->store('evidence/videos', 'public');
            $videoUrl = '/api/' . ltrim($path, '/');
        }

        // Decode base64 image data URI if provided to persist as file on disk
        if ($photoUrl && preg_match('/^data:image\/([a-zA-Z0-9.+-]+);base64,/', $photoUrl, $matches)) {
            $imageType = strtolower($matches[1]);
            $ext = match ($imageType) {
                'jpeg', 'jpg', 'pjpeg' => 'jpg',
                'png' => 'png',
                'webp' => 'webp',
                'heic' => 'heic',
                'heif' => 'heif',
                'gif' => 'gif',
                default => preg_replace('/[^a-z0-9]/', '', $imageType) ?: 'jpg',
            };
            $encoded = preg_replace('/\s+/', '', substr($photoUrl, strpos($photoUrl, ',') + 1));
            $imageData = base64_decode($encoded, true);
            if ($imageData !== false && $imageData !== '') {
                $filename = 'evidence/photos/' . uniqid('photo_') . '.' . $ext;
                \Illuminate\Support\Facades\Storage::disk('public')->put($filename, $imageData);
                $photoUrl = '/api/' . $filename;
            }
        }

        // Decode base64 video data URI if provided to persist as file on disk
        if ($videoUrl && preg_match('/^data:video\/([a-zA-Z0-9.+-]+);base64,/', $videoUrl, $matches)) {
            $videoType = strtolower($matches[1]);
            $ext = match ($videoType) {
                'quicktime', 'mov' => 'mov',
                'mp4', 'm4v' => 'mp4',
                'webm' => 'webm',
                '3gpp', '3gp' => '3gp',
                default => preg_replace('/[^a-z0-9]/', '', $videoType) ?: 'mp4',
            };
            $encoded = preg_replace('/\s+/', '', substr($videoUrl, strpos($videoUrl, ',') + 1));
            $videoData = base64_decode($encoded, true);
            if ($videoData !== false && $videoData !== '') {
                $filename = 'evidence/videos/' . uniqid('video_') . '.' . $ext;
                \Illuminate\Support\Facades\Storage::disk('public')->put($filename, $videoData);
                $videoUrl = '/api/' . $filename;
            }
        }

        $description = trim($validated['description'] ?? '');
        $hasDescription = !empty($description);
        $hasEvidence = !empty($photoUrl) || !empty($videoUrl);

        // Validation: A report must have a description and/or valid captured evidence
        if (!$hasDescription && !$hasEvidence) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide an incident description or attach photo/video evidence.',
                'code' => 'DESCRIPTION_OR_EVIDENCE_REQUIRED',
            ], 422);
        }

        // 1. Duplicate report protection check (within 2 minutes)
        $recentIncident = Incident::where('citizen_id', $citizen->id)
            ->where('created_at', '>=', now()->subMinutes(2))
            ->latest()
            ->first();

        $flagged = false;
        $reviewNote = null;

        if ($recentIncident) {
            $flagged = true;
            $reviewNote = "Duplicate warning: Authenticated citizen submitted multiple emergency alerts within 2 minutes.";
        }

        return DB::transaction(function () use ($citizen, $validated, $photoUrl, $videoUrl, $flagged, $reviewNote) {
            // 2. Generate unique server reference number & create incident
            $refNumber = Incident::generateReferenceNumber();

            $incident = Incident::create([
                'reference_number' => $refNumber,
                'citizen_id' => $citizen->id,
                'emergency_type' => $validated['emergency_type'],
                'call_method' => Incident::CALL_METHOD_VOICE,
                'description' => $validated['description'] ?? null,
                'latitude' => $validated['latitude'],
                'longitude' => $validated['longitude'],
                'location_accuracy' => $validated['location_accuracy'] ?? null,
                'photo_url' => $photoUrl,
                'video_url' => $videoUrl,
                'reported_at' => now(),
                'status' => Incident::STATUS_NEW,
                'flagged_for_review' => $flagged,
                'review_note' => $reviewNote,
            ]);

            // 3. Server-authoritative GIS dispatch
            $dispatchResult = $this->dispatchService->dispatch($incident);

            $incident->load(['citizen', 'patrolOfficer.user', 'policeStation', 'assignedPatrol.user', 'assignedStation', 'statusHistory']);

            return response()->json([
                'success' => true,
                'message' => 'Emergency report created successfully.',
                'data' => new IncidentResource($incident),
                'dispatch_result' => $dispatchResult,
            ], 201);
        });
    }

    /**
     * Get specific incident details.
     */
    public function show(Incident $incident)
    {
        $incident->load(['citizen', 'assignedPatrol.user', 'assignedStation', 'statusHistory']);

        return response()->json([
            'success' => true,
            'data' => new IncidentResource($incident),
        ]);
    }

    /**
     * Serve uploaded citizen photo/video evidence cleanly across hosts and Vite proxy.
     */
    public function getEvidenceFile(string $folder, string $filename)
    {
        if (!in_array($folder, ['photos', 'videos'], true)) {
            abort(404);
        }

        $safeName = basename($filename);
        if ($safeName === '' || $safeName !== $filename || str_contains($safeName, '..')) {
            abort(404);
        }

        $relativePath = "evidence/{$folder}/{$safeName}";
        $disk = \Illuminate\Support\Facades\Storage::disk('public');

        if (!$disk->exists($relativePath)) {
            abort(404);
        }

        return response()->file($disk->path($relativePath), [
            'Cache-Control' => 'public, max-age=86400',
            'Access-Control-Allow-Origin' => '*',
        ]);
    }
}
