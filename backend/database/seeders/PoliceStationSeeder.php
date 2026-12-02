<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\PoliceStation;

class PoliceStationSeeder extends Seeder
{
    public function run(): void
    {
        $stations = [
            [
                'station_name' => 'CTOC, HQ',
                'station_code' => 'BCPO-HQ',
                'address' => 'Malvar Circle, Holy Redeemer, Butuan City',
                'latitude' => 8.95468,
                'longitude' => 125.53125,
                'contact_number' => '09985987292',
                'status' => 'ACTIVE',
            ],
            [
                'station_name' => 'BCPS1',
                'station_code' => 'BCPO-PS1',
                'address' => 'J.C Aquino Ave., cor A.D Curato St., Butuan City',
                'latitude' => 8.94701,
                'longitude' => 125.54318,
                'contact_number' => '09985987294',
                'status' => 'ACTIVE',
            ],
            [
                'station_name' => 'BCPS2',
                'station_code' => 'BCPO-PS2',
                'address' => 'J. Satorre St. Brgy. Holy Redeemer., Butuan City',
                'latitude' => 8.95828,
                'longitude' => 125.53415,
                'contact_number' => '09985987295',
                'status' => 'ACTIVE',
            ],
            [
                'station_name' => 'BCPS3',
                'station_code' => 'BCPO-PS3',
                'address' => 'Brgy. Bayanihan., Butuan City',
                'latitude' => 8.9402500,
                'longitude' => 125.5247222,
                'contact_number' => '09985987297',
                'status' => 'ACTIVE',
            ],
            [
                'station_name' => 'BCPS4',
                'station_code' => 'BCPO-PS4',
                'address' => 'Brgy. Ampayon, Butuan City',
                'latitude' => 8.9569519,
                'longitude' => 125.6055299,
                'contact_number' => '09985987299',
                'status' => 'ACTIVE',
            ],
            [
                'station_name' => 'BCPS5',
                'station_code' => 'BCPO-PS5',
                'address' => 'P-10 Brgy. San Mateo., Butuan City',
                'latitude' => 8.7847472,   // 8°47'04.9"N (exact GPS)
                'longitude' => 125.5633889, // 125°33'48.2"E (exact GPS)
                'contact_number' => '09985987301',
                'status' => 'ACTIVE',
            ],
            [
                'station_name' => 'BCPS6',
                'station_code' => 'BCPO-PS6',
                'address' => 'P-10 Brgy. Los Angeles, Butuan City',
                'latitude' => 9.014455,
                'longitude' => 125.609472,
                'contact_number' => '09641324263',
                'status' => 'ACTIVE',
            ],
        ];

        foreach ($stations as $data) {
            PoliceStation::updateOrCreate(['station_code' => $data['station_code']], $data);
        }
    }
}
