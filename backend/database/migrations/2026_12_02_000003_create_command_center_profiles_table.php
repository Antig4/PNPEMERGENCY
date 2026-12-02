<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('command_center_profiles', function (Blueprint $table) {
            $table->id();
            $table->string('name')->default('Butuan City Police Office - Command Center');
            $table->string('code')->default('BCPO-CC');
            $table->string('address')->default('J. Rosales Ave., Brgy. Libertad, Butuan City');
            $table->string('contact_number')->default('09985987292');
            $table->decimal('latitude', 10, 7)->default(8.9475000);
            $table->decimal('longitude', 10, 7)->default(125.5406000);
            $table->string('logo_url')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('command_center_profiles');
    }
};
