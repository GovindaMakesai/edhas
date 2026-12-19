<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('items', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->string('name');
            $table->unsignedInteger('quantity');
            $table->unsignedInteger('minimum_quantity');
            $table->timestamps();
        });

        Schema::create('material_issues', function (Blueprint $table) {
            $table->id();
            $table->string('reference')->unique();
            $table->foreignId('item_id')->constrained('items');
            $table->unsignedInteger('quantity');
            $table->string('department');
            $table->string('employee_name');
            $table->text('remarks')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('material_issues');
        Schema::dropIfExists('items');
    }
};
