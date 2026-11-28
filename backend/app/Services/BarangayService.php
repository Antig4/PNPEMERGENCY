<?php

namespace App\Services;

class BarangayService
{
    public static array $barangays = [
        ['id' => 1, 'name' => 'Agao Pob.', 'cleanName' => 'Agao', 'lat' => 8.9470, 'lng' => 125.5390, 'aliases' => ['agao', 'agao pob']],
        ['id' => 2, 'name' => 'Agusan Pequeño', 'cleanName' => 'Agusan Pequeño', 'lat' => 8.9720, 'lng' => 125.5360, 'aliases' => ['agusan pequeno', 'agusan pequeño']],
        ['id' => 3, 'name' => 'Ambago', 'cleanName' => 'Ambago', 'lat' => 8.9650, 'lng' => 125.5200, 'aliases' => ['ambago']],
        ['id' => 4, 'name' => 'Amparo', 'cleanName' => 'Amparo', 'lat' => 8.8200, 'lng' => 125.5800, 'aliases' => ['amparo']],
        ['id' => 5, 'name' => 'Ampayon', 'cleanName' => 'Ampayon', 'lat' => 8.9570, 'lng' => 125.6055, 'aliases' => ['ampayon']],
        ['id' => 6, 'name' => 'Anticala', 'cleanName' => 'Anticala', 'lat' => 8.9250, 'lng' => 125.6800, 'aliases' => ['anticala']],
        ['id' => 7, 'name' => 'Antongalon', 'cleanName' => 'Antongalon', 'lat' => 8.9485, 'lng' => 125.6217, 'aliases' => ['antongalon']],
        ['id' => 8, 'name' => 'Aupagan', 'cleanName' => 'Aupagan', 'lat' => 8.9300, 'lng' => 125.6100, 'aliases' => ['aupagan']],
        ['id' => 9, 'name' => 'Baan KM 3', 'cleanName' => 'Baan KM 3', 'lat' => 8.9650, 'lng' => 125.5550, 'aliases' => ['baan km 3', 'baan km. 3', 'baan km3']],
        ['id' => 10, 'name' => 'Baan Riverside Pob.', 'cleanName' => 'Baan Riverside', 'lat' => 8.9580, 'lng' => 125.5470, 'aliases' => ['baan riverside', 'baan riverside pob']],
        ['id' => 11, 'name' => 'Babag', 'cleanName' => 'Babag', 'lat' => 8.9800, 'lng' => 125.5100, 'aliases' => ['babag']],
        ['id' => 12, 'name' => 'Bading Pob.', 'cleanName' => 'Bading', 'lat' => 8.9530, 'lng' => 125.5330, 'aliases' => ['bading', 'bading pob']],
        ['id' => 13, 'name' => 'Bancasi', 'cleanName' => 'Bancasi', 'lat' => 8.9480, 'lng' => 125.4850, 'aliases' => ['bancasi']],
        ['id' => 14, 'name' => 'Banza', 'cleanName' => 'Banza', 'lat' => 8.9750, 'lng' => 125.5600, 'aliases' => ['banza']],
        ['id' => 15, 'name' => 'Baobaoan', 'cleanName' => 'Baobaoan', 'lat' => 9.0185, 'lng' => 125.5839, 'aliases' => ['baobaoan', 'bao-baoan']],
        ['id' => 16, 'name' => 'Basag', 'cleanName' => 'Basag', 'lat' => 8.9450, 'lng' => 125.6700, 'aliases' => ['basag']],
        ['id' => 17, 'name' => 'Bayanihan Pob.', 'cleanName' => 'Bayanihan', 'lat' => 8.9403, 'lng' => 125.5247, 'aliases' => ['bayanihan', 'bayanihan pob']],
        ['id' => 18, 'name' => 'Bilay', 'cleanName' => 'Bilay', 'lat' => 8.8500, 'lng' => 125.5100, 'aliases' => ['bilay']],
        ['id' => 19, 'name' => 'Bit-os', 'cleanName' => 'Bit-os', 'lat' => 8.8150, 'lng' => 125.5450, 'aliases' => ['bit-os', 'bitos']],
        ['id' => 20, 'name' => 'Bitan-agan', 'cleanName' => 'Bitan-agan', 'lat' => 8.8483, 'lng' => 125.5276, 'aliases' => ['bitan-agan', 'bitanagan']],
        ['id' => 21, 'name' => 'Bobon', 'cleanName' => 'Bobon', 'lat' => 8.9892, 'lng' => 125.5609, 'aliases' => ['bobon']],
        ['id' => 22, 'name' => 'Bonbon', 'cleanName' => 'Bonbon', 'lat' => 8.9320, 'lng' => 125.5220, 'aliases' => ['bonbon']],
        ['id' => 23, 'name' => 'Bugabus', 'cleanName' => 'Bugabus', 'lat' => 8.8950, 'lng' => 125.5700, 'aliases' => ['bugabus']],
        ['id' => 24, 'name' => 'Bugsukan', 'cleanName' => 'Bugsukan', 'lat' => 8.9320, 'lng' => 125.6598, 'aliases' => ['bugsukan']],
        ['id' => 25, 'name' => 'Buhangin Pob.', 'cleanName' => 'Buhangin', 'lat' => 8.9450, 'lng' => 125.5490, 'aliases' => ['buhangin', 'buhangin pob']],
        ['id' => 26, 'name' => 'Cabcabon', 'cleanName' => 'Cabcabon', 'lat' => 8.9800, 'lng' => 125.6100, 'aliases' => ['cabcabon']],
        ['id' => 27, 'name' => 'Camayahan', 'cleanName' => 'Camayahan', 'lat' => 8.9400, 'lng' => 125.6500, 'aliases' => ['camayahan']],
        ['id' => 28, 'name' => 'Dagohoy Pob.', 'cleanName' => 'Dagohoy', 'lat' => 8.9460, 'lng' => 125.5410, 'aliases' => ['dagohoy', 'dagohoy pob']],
        ['id' => 29, 'name' => 'Dankias', 'cleanName' => 'Dankias', 'lat' => 8.9900, 'lng' => 125.5600, 'aliases' => ['dankias']],
        ['id' => 30, 'name' => 'De Oro', 'cleanName' => 'De Oro', 'lat' => 8.9100, 'lng' => 125.6100, 'aliases' => ['de oro']],
        ['id' => 31, 'name' => 'Diego Silang Pob.', 'cleanName' => 'Diego Silang', 'lat' => 8.9480, 'lng' => 125.5430, 'aliases' => ['diego silang', 'diego silang pob']],
        ['id' => 32, 'name' => 'Doongan', 'cleanName' => 'Doongan', 'lat' => 8.9515, 'lng' => 125.5405, 'aliases' => ['doongan']],
        ['id' => 33, 'name' => 'Don Francisco', 'cleanName' => 'Don Francisco', 'lat' => 8.8700, 'lng' => 125.5300, 'aliases' => ['don francisco']],
        ['id' => 34, 'name' => 'Dulag', 'cleanName' => 'Dulag', 'lat' => 8.8255, 'lng' => 125.5343, 'aliases' => ['dulag']],
        ['id' => 35, 'name' => 'Dumalagan', 'cleanName' => 'Dumalagan', 'lat' => 8.9400, 'lng' => 125.4950, 'aliases' => ['dumalagan']],
        ['id' => 36, 'name' => 'Florida', 'cleanName' => 'Florida', 'lat' => 8.9100, 'lng' => 125.6600, 'aliases' => ['florida']],
        ['id' => 37, 'name' => 'Golden Ribbon Pob.', 'cleanName' => 'Golden Ribbon', 'lat' => 8.9495, 'lng' => 125.5350, 'aliases' => ['golden ribbon', 'golden ribbon pob']],
        ['id' => 38, 'name' => 'Holy Redeemer Pob.', 'cleanName' => 'Holy Redeemer', 'lat' => 8.9583, 'lng' => 125.5342, 'aliases' => ['holy redeemer', 'holy redeemer pob']],
        ['id' => 39, 'name' => 'Humabon Pob.', 'cleanName' => 'Humabon', 'lat' => 8.9480, 'lng' => 125.5410, 'aliases' => ['humabon', 'humabon pob', 'rajah humabon']],
        ['id' => 40, 'name' => 'Imadejas Pob.', 'cleanName' => 'Imadejas', 'lat' => 8.9403, 'lng' => 125.5300, 'aliases' => ['imadejas', 'imadejas pob']],
        ['id' => 41, 'name' => 'Jose Rizal Pob.', 'cleanName' => 'Jose Rizal', 'lat' => 8.9408, 'lng' => 125.5375, 'aliases' => ['jose rizal', 'jose rizal pob', 'rizal pob']],
        ['id' => 42, 'name' => 'Kinamlutan', 'cleanName' => 'Kinamlutan', 'lat' => 8.9100, 'lng' => 125.5200, 'aliases' => ['kinamlutan']],
        ['id' => 43, 'name' => 'Lapu-lapu Pob.', 'cleanName' => 'Lapu-lapu', 'lat' => 8.9467, 'lng' => 125.5366, 'aliases' => ['lapu-lapu', 'lapulapu', 'lapu-lapu pob']],
        ['id' => 44, 'name' => 'Lemon', 'cleanName' => 'Lemon', 'lat' => 8.9450, 'lng' => 125.5050, 'aliases' => ['lemon']],
        ['id' => 45, 'name' => 'Leon Kilat Pob.', 'cleanName' => 'Leon Kilat', 'lat' => 8.9475, 'lng' => 125.5420, 'aliases' => ['leon kilat', 'leon kilat pob']],
        ['id' => 46, 'name' => 'Libertad', 'cleanName' => 'Libertad', 'lat' => 8.9350, 'lng' => 125.5150, 'aliases' => ['libertad']],
        ['id' => 47, 'name' => 'Limaha Pob.', 'cleanName' => 'Limaha', 'lat' => 8.9536, 'lng' => 125.5337, 'aliases' => ['limaha', 'limaha pob']],
        ['id' => 48, 'name' => 'Los Angeles', 'cleanName' => 'Los Angeles', 'lat' => 8.9950, 'lng' => 125.6350, 'aliases' => ['los angeles']],
        ['id' => 49, 'name' => 'Lumbocan', 'cleanName' => 'Lumbocan', 'lat' => 8.9950, 'lng' => 125.5000, 'aliases' => ['lumbocan']],
        ['id' => 50, 'name' => 'Maguinda', 'cleanName' => 'Maguinda', 'lat' => 8.9050, 'lng' => 125.4500, 'aliases' => ['maguinda']],
        ['id' => 51, 'name' => 'Mahay', 'cleanName' => 'Mahay', 'lat' => 8.9620, 'lng' => 125.5500, 'aliases' => ['mahay']],
        ['id' => 52, 'name' => 'Mahogany Pob.', 'cleanName' => 'Mahogany', 'lat' => 8.9610, 'lng' => 125.5400, 'aliases' => ['mahogany', 'mahogany pob']],
        ['id' => 53, 'name' => 'Maibu', 'cleanName' => 'Maibu', 'lat' => 8.8372, 'lng' => 125.6072, 'aliases' => ['maibu']],
        ['id' => 54, 'name' => 'Maon Pob.', 'cleanName' => 'Maon', 'lat' => 8.9338, 'lng' => 125.5466, 'aliases' => ['maon', 'maon pob']],
        ['id' => 55, 'name' => 'Mandamo', 'cleanName' => 'Mandamo', 'lat' => 8.7599, 'lng' => 125.6022, 'aliases' => ['mandamo']],
        ['id' => 56, 'name' => 'Manila de Bugabus', 'cleanName' => 'Manila de Bugabus', 'lat' => 8.8800, 'lng' => 125.5800, 'aliases' => ['manila de bugabus']],
        ['id' => 57, 'name' => 'Masao', 'cleanName' => 'Masao', 'lat' => 9.0100, 'lng' => 125.4900, 'aliases' => ['masao']],
        ['id' => 58, 'name' => 'Maug', 'cleanName' => 'Maug', 'lat' => 8.9850, 'lng' => 125.5500, 'aliases' => ['maug']],
        ['id' => 59, 'name' => 'New Society Village Pob.', 'cleanName' => 'New Society Village', 'lat' => 8.9465, 'lng' => 125.5399, 'aliases' => ['new society village', 'new society village pob', 'new society']],
        ['id' => 60, 'name' => 'Nong-nong', 'cleanName' => 'Nong-nong', 'lat' => 8.8600, 'lng' => 125.4900, 'aliases' => ['nong-nong', 'nongnong']],
        ['id' => 61, 'name' => 'Obrero Pob.', 'cleanName' => 'Obrero', 'lat' => 8.9540, 'lng' => 125.5490, 'aliases' => ['obrero', 'obrero pob']],
        ['id' => 62, 'name' => 'Ong Yiu Pob.', 'cleanName' => 'Ong Yiu', 'lat' => 8.9551, 'lng' => 125.5417, 'aliases' => ['ong yiu', 'ong yiu pob']],
        ['id' => 63, 'name' => 'Pagatpatan', 'cleanName' => 'Pagatpatan', 'lat' => 8.9850, 'lng' => 125.5320, 'aliases' => ['pagatpatan']],
        ['id' => 64, 'name' => 'Pangabugan', 'cleanName' => 'Pangabugan', 'lat' => 8.9280, 'lng' => 125.5320, 'aliases' => ['pangabugan']],
        ['id' => 65, 'name' => 'Pigdaulan', 'cleanName' => 'Pigdaulan', 'lat' => 8.9500, 'lng' => 125.4650, 'aliases' => ['pigdaulan']],
        ['id' => 66, 'name' => 'Pianing', 'cleanName' => 'Pianing', 'lat' => 8.9870, 'lng' => 125.6413, 'aliases' => ['pianing']],
        ['id' => 67, 'name' => 'Pinamanculan', 'cleanName' => 'Pinamanculan', 'lat' => 8.9250, 'lng' => 125.4800, 'aliases' => ['pinamanculan']],
        ['id' => 68, 'name' => 'Port Poyohon Pob.', 'cleanName' => 'Port Poyohon', 'lat' => 8.9430, 'lng' => 125.5450, 'aliases' => ['port poyohon', 'port poyohon pob', 'poyohon']],
        ['id' => 69, 'name' => 'Rajah Soliman Pob.', 'cleanName' => 'Rajah Soliman', 'lat' => 8.9452, 'lng' => 125.5448, 'aliases' => ['rajah soliman', 'rajah soliman pob', 'soliman']],
        ['id' => 70, 'name' => 'Salvacion', 'cleanName' => 'Salvacion', 'lat' => 8.8798, 'lng' => 125.5835, 'aliases' => ['salvacion']],
        ['id' => 71, 'name' => 'San Ignacio Pob.', 'cleanName' => 'San Ignacio', 'lat' => 8.9380, 'lng' => 125.5520, 'aliases' => ['san ignacio', 'san ignacio pob']],
        ['id' => 72, 'name' => 'San Mateo', 'cleanName' => 'San Mateo', 'lat' => 8.7978, 'lng' => 125.5716, 'aliases' => ['san mateo']],
        ['id' => 73, 'name' => 'San Vicente', 'cleanName' => 'San Vicente', 'lat' => 8.9285, 'lng' => 125.5440, 'aliases' => ['san vicente']],
        ['id' => 74, 'name' => 'Santo Niño', 'cleanName' => 'Santo Niño', 'lat' => 8.9500, 'lng' => 125.6400, 'aliases' => ['santo nino', 'santo niño']],
        ['id' => 75, 'name' => 'Sikatuna Pob.', 'cleanName' => 'Sikatuna', 'lat' => 8.9483, 'lng' => 125.5422, 'aliases' => ['sikatuna', 'sikatuna pob']],
        ['id' => 76, 'name' => 'Silongan Pob.', 'cleanName' => 'Silongan', 'lat' => 8.9466, 'lng' => 125.5449, 'aliases' => ['silongan', 'silongan pob']],
        ['id' => 77, 'name' => 'Sumile', 'cleanName' => 'Sumile', 'lat' => 8.8259, 'lng' => 125.6261, 'aliases' => ['sumile']],
        ['id' => 78, 'name' => 'Sumilihon', 'cleanName' => 'Sumilihon', 'lat' => 8.9700, 'lng' => 125.6400, 'aliases' => ['sumilihon']],
        ['id' => 79, 'name' => 'Tagabaca', 'cleanName' => 'Tagabaca', 'lat' => 8.8991, 'lng' => 125.5799, 'aliases' => ['tagabaca']],
        ['id' => 80, 'name' => 'Taguibo', 'cleanName' => 'Taguibo', 'lat' => 8.9780, 'lng' => 125.5800, 'aliases' => ['taguibo']],
        ['id' => 81, 'name' => 'Taligaman', 'cleanName' => 'Taligaman', 'lat' => 8.9400, 'lng' => 125.6200, 'aliases' => ['taligaman']],
        ['id' => 82, 'name' => 'Tandang Sora Pob.', 'cleanName' => 'Tandang Sora', 'lat' => 8.9455, 'lng' => 125.5385, 'aliases' => ['tandang sora', 'tandang sora pob']],
        ['id' => 83, 'name' => 'Tiniwisan', 'cleanName' => 'Tiniwisan', 'lat' => 8.9700, 'lng' => 125.5900, 'aliases' => ['tiniwisan']],
        ['id' => 84, 'name' => 'Tungao', 'cleanName' => 'Tungao', 'lat' => 8.7550, 'lng' => 125.5350, 'aliases' => ['tungao']],
        ['id' => 85, 'name' => 'Urduja Pob.', 'cleanName' => 'Urduja', 'lat' => 8.9490, 'lng' => 125.5415, 'aliases' => ['urduja', 'urduja pob']],
        ['id' => 86, 'name' => 'Villa Kananga', 'cleanName' => 'Villa Kananga', 'lat' => 8.9370, 'lng' => 125.5330, 'aliases' => ['villa kananga', 'kananga']],
    ];

    /**
     * Resolves the Barangay array matching the location.
     */
    public static function findBarangay(?float $lat, ?float $lng, ?string $desc = null): array
    {
        if ($desc) {
            $lower = strtolower($desc);
            foreach (self::$barangays as $b) {
                foreach ($b['aliases'] as $alias) {
                    if (str_contains($lower, $alias)) {
                        return $b;
                    }
                }
            }
        }

        if ($lat !== null && $lng !== null && $lat != 0.0 && $lng != 0.0) {
            $nearest = self::$barangays[53]; // Maon Pob. default
            $minDist = PHP_FLOAT_MAX;

            foreach (self::$barangays as $b) {
                $latDiff = ($lat - $b['lat']) * 111.0;
                $lngDiff = ($lng - $b['lng']) * 111.0 * cos(deg2rad($lat));
                $dist = sqrt(($latDiff * $latDiff) + ($lngDiff * $lngDiff));

                if ($dist < $minDist) {
                    $minDist = $dist;
                    $nearest = $b;
                }
            }

            return $nearest;
        }

        return self::$barangays[53];
    }

    /**
     * Returns formatted Barangay string e.g. "Brgy. Maon".
     */
    public static function getIncidentBarangay(?float $lat, ?float $lng, ?string $desc = null, bool $fullPob = false): string
    {
        $b = self::findBarangay($lat, $lng, $desc);
        $name = $fullPob ? $b['name'] : $b['cleanName'];
        return "Brgy. {$name}";
    }
}

