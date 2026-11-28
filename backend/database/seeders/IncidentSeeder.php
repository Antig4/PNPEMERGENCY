<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Incident;
use App\Models\User;
use App\Models\PoliceStation;
use App\Models\PatrolOfficer;
use App\Models\IncidentStatusHistory;
use Illuminate\Support\Facades\Hash;

class IncidentSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Ensure Citizen Accounts exist
        $citizens = [
            [
                'email' => 'citizen@emergencylink.ph',
                'full_name' => 'Juan dela Cruz',
                'mobile_number' => '09171234567',
                'password' => Hash::make('citizenpass123'),
                'role' => User::ROLE_CITIZEN,
                'status' => User::STATUS_ACTIVE,
            ],
            [
                'email' => 'maria.santos@emergencylink.ph',
                'full_name' => 'Maria Santos',
                'mobile_number' => '09175558899',
                'password' => Hash::make('citizenpass123'),
                'role' => User::ROLE_CITIZEN,
                'status' => User::STATUS_ACTIVE,
            ],
            [
                'email' => 'roberto.lim@emergencylink.ph',
                'full_name' => 'Roberto Lim',
                'mobile_number' => '09176667788',
                'password' => Hash::make('citizenpass123'),
                'role' => User::ROLE_CITIZEN,
                'status' => User::STATUS_ACTIVE,
            ],
            [
                'email' => 'elena.gomez@emergencylink.ph',
                'full_name' => 'Elena Gomez',
                'mobile_number' => '09179991122',
                'password' => Hash::make('citizenpass123'),
                'role' => User::ROLE_CITIZEN,
                'status' => User::STATUS_ACTIVE,
            ],
        ];

        $citizenModels = [];
        foreach ($citizens as $c) {
            $citizenModels[] = User::updateOrCreate(['email' => $c['email']], $c);
        }

        // 2. Fetch Police Stations
        $hq = PoliceStation::where('station_code', 'BCPO-HQ')->first();
        $ps1 = PoliceStation::where('station_code', 'BCPO-PS1')->first();
        $ps2 = PoliceStation::where('station_code', 'BCPO-PS2')->first();
        $ps3 = PoliceStation::where('station_code', 'BCPO-PS3')->first();
        $ps4 = PoliceStation::where('station_code', 'BCPO-PS4')->first();
        $ps5 = PoliceStation::where('station_code', 'BCPO-PS5')->first();

        // 3. Fetch Patrol Officers
        $patrols = PatrolOfficer::with('policeStation')->get()->keyBy('badge_number');

        // Reference incident dataset across all stations
        $incidentsData = [
            // ─── CTOC, HQ (Malvar Circle, Holy Redeemer) ───
            [
                'ref' => 'INC-000101',
                'station_id' => $hq?->id,
                'patrol_id' => $patrols->get('BCPO-99428')?->id ?? $patrols->first()?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'RESOLVED',
                'desc' => 'Multi-vehicle collision and traffic congestion along Montilla Blvd. intersection. Command center CCTV dispatch.',
                'lat' => 8.9535,
                'lng' => 125.5305,
                'offset_hours' => 3, // Today
                'response_mins' => 4.5,
                'resolve_mins' => 28,
                'outcome' => 'Resolved on scene with traffic re-routing and amicable settlement between motorists.',
            ],
            [
                'ref' => 'INC-000102',
                'station_id' => $hq?->id,
                'patrol_id' => $patrols->get('BCPO-99428')?->id ?? $patrols->first()?->id,
                'type' => 'MEDICAL',
                'status' => 'RESOLVED',
                'desc' => 'Elderly pedestrian experienced heat exhaustion and collapsed near Butuan City Hall perimeter.',
                'lat' => 8.9560,
                'lng' => 125.5320,
                'offset_hours' => 26, // Yesterday
                'response_mins' => 5.2,
                'resolve_mins' => 22,
                'outcome' => 'First aid triage administered; patient stabilized and transported via CDRRMO ambulance.',
            ],
            [
                'ref' => 'INC-000103',
                'station_id' => $hq?->id,
                'patrol_id' => $patrols->get('BCPO-99428')?->id ?? $patrols->first()?->id,
                'type' => 'FIRE_RESCUE',
                'status' => 'RESOLVED',
                'desc' => 'Transformer short-circuit spark with heavy smoke along Malvar Circle commercial post.',
                'lat' => 8.9542,
                'lng' => 125.5310,
                'offset_hours' => 72, // This week
                'response_mins' => 3.8,
                'resolve_mins' => 35,
                'outcome' => 'Area cordoned; ANECO emergency power crew repaired short circuit; BFP declared all clear.',
            ],

            // ─── BCPS1 (J.C. Aquino Ave cor A.D. Curato St.) ───
            [
                'ref' => 'INC-000104',
                'station_id' => $ps1?->id,
                'patrol_id' => $patrols->get('BCPO-99421')?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'RESOLVED',
                'desc' => 'Shoplifting and physical altercation apprehended by security inside downtown shopping center.',
                'lat' => 8.9465,
                'lng' => 125.5425,
                'offset_hours' => 5, // Today
                'response_mins' => 4.0,
                'resolve_mins' => 25,
                'outcome' => 'Suspect processed at BCPS1 desk, merchandise recovered intact.',
            ],
            [
                'ref' => 'INC-000105',
                'station_id' => $ps1?->id,
                'patrol_id' => $patrols->get('BCPO-99422')?->id,
                'type' => 'MEDICAL',
                'status' => 'RESOLVED',
                'desc' => 'Motorcycle rider collided with pavement at J.C. Aquino junction; minor abrasions and contusions.',
                'lat' => 8.9475,
                'lng' => 125.5440,
                'offset_hours' => 28, // Yesterday
                'response_mins' => 4.8,
                'resolve_mins' => 18,
                'outcome' => 'Patrol officer rendered first aid; victim assisted to Butuan Medical Center.',
            ],
            [
                'ref' => 'INC-000106',
                'station_id' => $ps1?->id,
                'patrol_id' => $patrols->get('BCPO-99421')?->id,
                'type' => 'FIRE_RESCUE',
                'status' => 'RESPONDING',
                'desc' => 'Smoke observed coming from second-floor electrical box in commercial building along Curato St.',
                'lat' => 8.9468,
                'lng' => 125.5435,
                'offset_hours' => 1, // Active today
                'response_mins' => 3.5,
                'resolve_mins' => null,
                'outcome' => null,
            ],

            // ─── BCPS2 (J. Satorre St. Brgy. Holy Redeemer) ───
            [
                'ref' => 'INC-000107',
                'station_id' => $ps2?->id,
                'patrol_id' => $patrols->get('BCPO-99423')?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'RESOLVED',
                'desc' => 'Attempted residential burglary along J. Satorre St. Resident alarmed by noise at perimeter gate.',
                'lat' => 8.9580,
                'lng' => 125.5338,
                'offset_hours' => 8, // Today
                'response_mins' => 3.9,
                'resolve_mins' => 20,
                'outcome' => 'Perimeter secured by Patrol Unit 3; suspect fled on foot; CCTV recorded for blotter.',
            ],
            [
                'ref' => 'INC-000108',
                'station_id' => $ps2?->id,
                'patrol_id' => $patrols->get('BCPO-99423')?->id,
                'type' => 'MEDICAL',
                'status' => 'RESOLVED',
                'desc' => 'Senior citizen in respiratory distress inside residence in Holy Redeemer. Family requested emergency dispatch.',
                'lat' => 8.9590,
                'lng' => 125.5345,
                'offset_hours' => 30, // Yesterday
                'response_mins' => 4.2,
                'resolve_mins' => 16,
                'outcome' => 'Oxygen support coordinated with medical responders; patient safely transferred to hospital.',
            ],
            [
                'ref' => 'INC-000109',
                'station_id' => $ps2?->id,
                'patrol_id' => $patrols->get('BCPO-99424')?->id ?? $patrols->get('BCPO-99423')?->id,
                'type' => 'FIRE_RESCUE',
                'status' => 'RESOLVED',
                'desc' => 'Open grass fire burning near unoccupied lot adjacent to Holy Redeemer residential compound.',
                'lat' => 8.9575,
                'lng' => 125.5350,
                'offset_hours' => 96, // This week
                'response_mins' => 5.0,
                'resolve_mins' => 40,
                'outcome' => 'Fire extinguished by BFP with BCPS2 crowd control; zero casualties or structural damage.',
            ],
            [
                'ref' => 'INC-000110',
                'station_id' => $ps2?->id,
                'patrol_id' => $patrols->get('BCPO-99423')?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'ON_SCENE',
                'desc' => 'Loud domestic altercation reported by adjacent neighbors along Satorre St.',
                'lat' => 8.9585,
                'lng' => 125.5340,
                'offset_hours' => 1, // Active now
                'response_mins' => 4.1,
                'resolve_mins' => null,
                'outcome' => null,
            ],

            // ─── BCPS3 (Brgy. Bayanihan., Butuan City) ───
            [
                'ref' => 'INC-000111',
                'station_id' => $ps3?->id,
                'patrol_id' => $patrols->get('BCPO-99425')?->id ?? $patrols->first()?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'RESOLVED',
                'desc' => 'Drunk and disorderly conduct causing alarm near Bayanihan public wet market area.',
                'lat' => 8.9405,
                'lng' => 125.5245,
                'offset_hours' => 12, // Today
                'response_mins' => 4.3,
                'resolve_mins' => 22,
                'outcome' => 'Individual pacified and escorted to BCPS3 precinct for protective custody.',
            ],
            [
                'ref' => 'INC-000112',
                'station_id' => $ps3?->id,
                'patrol_id' => $patrols->get('BCPO-99425')?->id ?? $patrols->first()?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'RESOLVED',
                'desc' => 'Vehicular accident between tricycle and private sedan along Capitol-Bonbon Road.',
                'lat' => 8.9412,
                'lng' => 125.5255,
                'offset_hours' => 48, // This week
                'response_mins' => 5.5,
                'resolve_mins' => 30,
                'outcome' => 'Traffic investigation conducted; both drivers agreed on repair restitution.',
            ],
            [
                'ref' => 'INC-000113',
                'station_id' => $ps3?->id,
                'patrol_id' => $patrols->get('BCPO-99425')?->id ?? $patrols->first()?->id,
                'type' => 'MEDICAL',
                'status' => 'RESOLVED',
                'desc' => 'Player suffered heat cramp and loss of consciousness at Bayanihan barangay gymnasium.',
                'lat' => 8.9398,
                'lng' => 125.5238,
                'offset_hours' => 70, // This week
                'response_mins' => 4.0,
                'resolve_mins' => 15,
                'outcome' => 'Patient rehydrated and provided emergency medical assistance by responders.',
            ],
            [
                'ref' => 'INC-000114',
                'station_id' => $ps3?->id,
                'patrol_id' => $patrols->get('BCPO-99425')?->id ?? $patrols->first()?->id,
                'type' => 'FIRE_RESCUE',
                'status' => 'ACCEPTED',
                'desc' => 'Smoke detected from auto repair shop exhaust vent along Capitol-Bonbon Rd.',
                'lat' => 8.9408,
                'lng' => 125.5242,
                'offset_hours' => 2, // Active today
                'response_mins' => 3.8,
                'resolve_mins' => null,
                'outcome' => null,
            ],

            // ─── BCPS4 (Brgy. Ampayon, Butuan City) ───
            [
                'ref' => 'INC-000115',
                'station_id' => $ps4?->id,
                'patrol_id' => $patrols->get('BCPO-99426')?->id ?? $patrols->first()?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'RESOLVED',
                'desc' => 'Highway vehicular accident involving dump truck and pickup truck at Ampayon national highway junction.',
                'lat' => 8.9575,
                'lng' => 125.6060,
                'offset_hours' => 6, // Today
                'response_mins' => 5.8,
                'resolve_mins' => 38,
                'outcome' => 'Highway traffic cleared by Mobile Patrol Unit 6; drivers brought to BCPS4 for blotter.',
            ],
            [
                'ref' => 'INC-000116',
                'station_id' => $ps4?->id,
                'patrol_id' => $patrols->get('BCPO-99426')?->id ?? $patrols->first()?->id,
                'type' => 'MEDICAL',
                'status' => 'RESOLVED',
                'desc' => 'Elderly female tripped and injured ankle near Ampayon Public Market terminal.',
                'lat' => 8.9562,
                'lng' => 125.6048,
                'offset_hours' => 32, // Yesterday
                'response_mins' => 4.6,
                'resolve_mins' => 20,
                'outcome' => 'Triage administered; assisted into CDRRMO response vehicle.',
            ],
            [
                'ref' => 'INC-000117',
                'station_id' => $ps4?->id,
                'patrol_id' => null,
                'type' => 'CRIME_POLICE',
                'status' => 'CANCELLED',
                'desc' => 'Burglar alarm triggered at gas station store along Pan-Philippine Highway. Determined false alarm.',
                'lat' => 8.9580,
                'lng' => 125.6065,
                'offset_hours' => 80, // This week
                'response_mins' => null,
                'resolve_mins' => null,
                'outcome' => 'Cancelled by store manager upon verifying technical sensor fault.',
            ],
            [
                'ref' => 'INC-000118',
                'station_id' => $ps4?->id,
                'patrol_id' => $patrols->get('BCPO-99426')?->id ?? $patrols->first()?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'RESPONDING',
                'desc' => 'Suspicious motorcycle riders without plate numbers observed near Ampayon bank branch.',
                'lat' => 8.9570,
                'lng' => 125.6052,
                'offset_hours' => 1, // Active today
                'response_mins' => 3.2,
                'resolve_mins' => null,
                'outcome' => null,
            ],

            // ─── BCPS5 (P-10 Brgy. San Mateo., Butuan City) ───
            [
                'ref' => 'INC-000119',
                'station_id' => $ps5?->id,
                'patrol_id' => $patrols->get('BCPO-99427')?->id ?? $patrols->first()?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'RESOLVED',
                'desc' => 'Boundary agricultural land boundary dispute causing commotion between neighbors in Purok 10 San Mateo.',
                'lat' => 8.7845,
                'lng' => 125.5630,
                'offset_hours' => 4, // Today
                'response_mins' => 4.8,
                'resolve_mins' => 32,
                'outcome' => 'BCPS5 responded and pacified disputing parties; referred to Barangay Lupon settlement.',
            ],
            [
                'ref' => 'INC-000120',
                'station_id' => $ps5?->id,
                'patrol_id' => $patrols->get('BCPO-99427')?->id ?? $patrols->first()?->id,
                'type' => 'MEDICAL',
                'status' => 'RESOLVED',
                'desc' => 'Farm worker sustained hand cut from agricultural machinery in Purok 10 San Mateo.',
                'lat' => 8.7850,
                'lng' => 125.5640,
                'offset_hours' => 24, // Yesterday
                'response_mins' => 4.2,
                'resolve_mins' => 19,
                'outcome' => 'Tourniquet and emergency bandaging performed; rushed to health center for stitches.',
            ],
            [
                'ref' => 'INC-000121',
                'station_id' => $ps5?->id,
                'patrol_id' => $patrols->get('BCPO-99427')?->id ?? $patrols->first()?->id,
                'type' => 'FIRE_RESCUE',
                'status' => 'RESOLVED',
                'desc' => 'Kitchen stove fire contained by residents; BCPS5 desk verified structural safety with BFP.',
                'lat' => 8.7842,
                'lng' => 125.5628,
                'offset_hours' => 90, // This week
                'response_mins' => 5.1,
                'resolve_mins' => 25,
                'outcome' => 'Fire hazard cleared; kitchen thoroughly ventilated; declared fire-safe by responder.',
            ],
            [
                'ref' => 'INC-000122',
                'station_id' => $ps5?->id,
                'patrol_id' => $patrols->get('BCPO-99427')?->id ?? $patrols->first()?->id,
                'type' => 'CRIME_POLICE',
                'status' => 'ACCEPTED',
                'desc' => 'Noise disturbance and minor curfew violation reported around San Mateo barangay plaza.',
                'lat' => 8.7849,
                'lng' => 125.5638,
                'offset_hours' => 2, // Active today
                'response_mins' => 3.9,
                'resolve_mins' => null,
                'outcome' => null,
            ],
        ];

        // Seed each incident with exact timestamps and relationship links
        foreach ($incidentsData as $index => $item) {
            if (!$item['station_id']) continue;

            $citizen = $citizenModels[$index % count($citizenModels)];
            $reportedAt = now()->subHours($item['offset_hours']);
            $respondingAt = $item['response_mins'] ? (clone $reportedAt)->addMinutes((int)$item['response_mins']) : null;
            $onSceneAt = $item['response_mins'] ? (clone $reportedAt)->addMinutes((int)($item['response_mins'] + 4)) : null;
            $resolvedAt = $item['resolve_mins'] ? (clone $reportedAt)->addMinutes((int)$item['resolve_mins']) : null;

            $incident = Incident::updateOrCreate(
                ['reference_number' => $item['ref']],
                [
                    'citizen_id' => $citizen->id,
                    'emergency_type' => $item['type'],
                    'status' => $item['status'],
                    'description' => $item['desc'],
                    'latitude' => $item['lat'],
                    'longitude' => $item['lng'],
                    'location_accuracy' => 5.0,
                    'assigned_station_id' => $item['station_id'],
                    'assigned_patrol_id' => $item['patrol_id'],
                    'reported_at' => $reportedAt,
                    'accepted_at' => $respondingAt,
                    'responding_at' => $respondingAt,
                    'on_scene_at' => $onSceneAt,
                    'resolved_at' => $resolvedAt,
                    'resolution_summary' => $item['outcome'],
                    'resolution_outcome' => $item['outcome'] ? 'RESOLVED' : null,
                    'cancellation_reason' => $item['status'] === 'CANCELLED' ? 'False alarm verified by reporting party' : null,
                    'created_at' => $reportedAt,
                    'updated_at' => $resolvedAt ?? now(),
                ]
            );

            // Seed status history for complete audit trail
            IncidentStatusHistory::firstOrCreate(
                [
                    'incident_id' => $incident->id,
                    'new_status' => 'NEW',
                ],
                [
                    'changed_by_user_id' => $citizen->id,
                    'old_status' => null,
                    'remarks' => 'Emergency report submitted via PNP EmergencyLink Mobile Citizen App.',
                    'created_at' => $reportedAt,
                ]
            );

            if ($item['status'] !== 'NEW') {
                IncidentStatusHistory::firstOrCreate(
                    [
                        'incident_id' => $incident->id,
                        'new_status' => $item['status'],
                    ],
                    [
                        'changed_by_user_id' => $citizen->id,
                        'old_status' => 'NEW',
                        'remarks' => "Status transitioned to {$item['status']} - " . ($item['outcome'] ?? 'Operations active'),
                        'created_at' => $resolvedAt ?? $respondingAt ?? $reportedAt,
                    ]
                );
            }
        }
    }
}
