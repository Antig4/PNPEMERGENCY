<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\PatrolOfficer;

class AutoOfflinePatrols extends Command
{
    /**
     * Mark patrol officers as OFFLINE if their heartbeat (location_updated_at)
     * has not been updated in the last 3 minutes.
     *
     * This handles the case where the mobile app was force-closed or crashed
     * without calling the logout endpoint, leaving the officer stuck as AVAILABLE.
     *
     * Run via scheduler every minute:
     *   $schedule->command('patrol:auto-offline')->everyMinute()->withoutOverlapping();
     */
    protected $signature   = 'patrol:auto-offline {--minutes=3 : Inactivity threshold in minutes}';
    protected $description = 'Mark patrol officers as OFFLINE if their last heartbeat is older than the threshold';

    public function handle(): int
    {
        $threshold = (int) $this->option('minutes');
        $cutoff    = now()->subMinutes($threshold);

        // Only offline officers who are AVAILABLE (not mid-incident RESPONDING/ON_SCENE)
        $stale = PatrolOfficer::whereIn('availability_status', [
                PatrolOfficer::STATUS_AVAILABLE,
            ])
            ->where(function ($q) use ($cutoff) {
                $q->whereNull('location_updated_at')
                  ->orWhere('location_updated_at', '<', $cutoff);
            })
            ->get();

        if ($stale->isEmpty()) {
            $this->info('[patrol:auto-offline] No stale patrol officers found.');
            return self::SUCCESS;
        }

        foreach ($stale as $officer) {
            $officer->update(['availability_status' => PatrolOfficer::STATUS_OFFLINE]);
            $this->line(sprintf(
                '[patrol:auto-offline] Set OFFLINE: %s (%s) — last heartbeat: %s',
                $officer->badge_number,
                $officer->patrol_unit_name,
                $officer->location_updated_at?->toISOString() ?? 'never'
            ));
        }

        $this->info(sprintf('[patrol:auto-offline] Offlined %d stale patrol officer(s).', $stale->count()));
        return self::SUCCESS;
    }
}

