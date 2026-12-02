<?php

namespace App\Http\Resources;

use App\Models\PoliceStation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PoliceStationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'station_name' => $this->station_name,
            'station_code' => $this->station_code,
            'address' => $this->address,
            'latitude' => (float) $this->latitude,
            'longitude' => (float) $this->longitude,
            'contact_number' => $this->contact_number,
            'logo_url' => PoliceStation::resolveLogoUrl($this->logo_url, $request),
            'status' => $this->status,
        ];
    }
}
