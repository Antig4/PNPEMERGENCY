<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('police_stations', 'logo_url')) {
            Schema::table('police_stations', function (Blueprint $table) {
                $table->string('logo_url')->nullable()->after('contact_number');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('police_stations', 'logo_url')) {
            Schema::table('police_stations', function (Blueprint $table) {
                $table->dropColumn('logo_url');
            });
        }
    }
};
