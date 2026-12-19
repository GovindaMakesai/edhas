<?php

use App\Http\Controllers\MaterialController;
use Illuminate\Support\Facades\Route;

Route::get('/items', [MaterialController::class, 'items']);
Route::get('/issues', [MaterialController::class, 'index']);
Route::post('/issues', [MaterialController::class, 'store']);
