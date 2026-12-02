<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('incidents', function (Blueprint $table) {
            if (Schema::hasColumn('incidents', 'citizen_id')) {
                $table->unsignedBigInteger('citizen_id')->nullable()->change();
            }
            if (!Schema::hasColumn('incidents', 'call_method')) {
                $table->string('call_method', 30)->default('VOICE_CALL')->after('emergency_type');
                $table->index('call_method');
            }
            if (!Schema::hasColumn('incidents', 'caller_name')) {
                $table->string('caller_name', 255)->nullable()->after('citizen_id');
            }
            if (!Schema::hasColumn('incidents', 'caller_phone')) {
                $table->string('caller_phone', 50)->nullable()->after('caller_name');
            }
            if (!Schema::hasColumn('incidents', 'location_details')) {
                $table->string('location_details', 500)->nullable()->after('location_accuracy');
            }
        });
    }

    public function down(): void
    {
        Schema::table('incidents', function (Blueprint $table) {
            foreach (['call_method', 'caller_name', 'caller_phone', 'location_details'] as $col) {
                if (Schema::hasColumn('incidents', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
