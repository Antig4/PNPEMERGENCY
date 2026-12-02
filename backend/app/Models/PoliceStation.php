<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

class PoliceStation extends Model
{
    use HasFactory;

    protected $fillable = [
        'station_name',
        'station_code',
        'address',
        'latitude',
        'longitude',
        'contact_number',
        'logo_url',
        'status',
    ];

    protected $casts = [
        'latitude' => 'float',
        'longitude' => 'float',
    ];

    public static function saveBase64Logo(string $dataUri, int|string $stationId = 'new'): ?string
    {
        if (!preg_match('/^data:image\/([a-zA-Z0-9.+-]+);base64,/', $dataUri, $matches)) {
            return null;
        }

        $imageType = strtolower($matches[1]);
        $ext = match ($imageType) {
            'jpeg', 'jpg', 'pjpeg' => 'jpg',
            'png' => 'png',
            'webp' => 'webp',
            'gif' => 'gif',
            default => null,
        };
        if (!$ext) {
            return null;
        }

        $encoded = preg_replace('/\s+/', '', substr($dataUri, strpos($dataUri, ',') + 1));
        $bytes = base64_decode($encoded, true);
        if ($bytes === false || $bytes === '' || strlen($bytes) > 5 * 1024 * 1024) {
            return null;
        }

        $fileName = 'logo_' . preg_replace('/[^a-zA-Z0-9_-]/', '', (string) $stationId) . '_' . uniqid() . '.' . $ext;
        Storage::disk('public')->put('stations/custom/' . $fileName, $bytes);

        return '/api/station-logos/' . $fileName;
    }

    public static function resolveLogoUrl(?string $value, $request = null): ?string
    {
        if (!$value) {
            return null;
        }

        if (str_starts_with($value, 'data:')) {
            return $value;
        }

        if (preg_match('~(?:^|/)(?:api/station-logos|storage/stations/custom)/([^/?#]+)~', $value, $matches)) {
            $baseUrl = $request ? rtrim($request->getSchemeAndHttpHost(), '/') : rtrim((string) config('app.url'), '/');
            return "{$baseUrl}/api/station-logos/{$matches[1]}";
        }

        return $value;
    }

    public function patrolOfficers(): HasMany
    {
        return $this->hasMany(PatrolOfficer::class);
    }

    public function incidents(): HasMany
    {
        return $this->hasMany(Incident::class, 'assigned_station_id');
    }
}
