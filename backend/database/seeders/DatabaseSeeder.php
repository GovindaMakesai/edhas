<?php

namespace Database\Seeders;

use App\Models\Item;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $items = [
            ['code' => 'ITM001', 'name' => 'Cutting inserts', 'quantity' => 100, 'minimum_quantity' => 20],
            ['code' => 'ITM002', 'name' => 'Drill bits', 'quantity' => 50, 'minimum_quantity' => 10],
            ['code' => 'ITM003', 'name' => 'Lubricant (litres)', 'quantity' => 80, 'minimum_quantity' => 15],
            ['code' => 'ITM004', 'name' => 'Grinding wheels', 'quantity' => 5, 'minimum_quantity' => 5],
            ['code' => 'ITM005', 'name' => 'Safety gloves', 'quantity' => 200, 'minimum_quantity' => 30],
        ];

        foreach ($items as $item) {
            Item::updateOrCreate(['code' => $item['code']], $item);
        }
    }
}
