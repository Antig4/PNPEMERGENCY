<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CommandCenterProfile extends Model
{
    protected $fillable = [
        'name',
        'code',
        'address',
        'contact_number',
        'latitude',
        'longitude',
        'logo_url',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
        ];
    }

    /**
     * Get the singleton Command Center profile row, seeding defaults if empty.
     */
    public static function current(): self
    {
        $profile = self::query()->first();
        if ($profile) {
            return $profile;
        }

        return self::create([
            'name' => 'Butuan City Police Office - Command Center',
            'code' => 'BCPO-CC',
            'address' => 'J. Rosales Ave., Brgy. Libertad, Butuan City',
            'contact_number' => '09985987292',
            'latitude' => 8.9475000,
            'longitude' => 125.5406000,
            'logo_url' => null,
        ]);
    }
}
