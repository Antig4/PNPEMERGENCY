<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

$serveSpa = static function () {
    $spaPath = public_path('spa.html');
    if (is_file($spaPath)) {
        return response()->file($spaPath, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-cache, no-store, must-revalidate',
        ]);
    }

    return null;
};

Route::get('/', function () use ($serveSpa) {
    if ($response = $serveSpa()) {
        return $response;
    }

    return view('welcome');
});

Route::get('/login', function (Request $request) use ($serveSpa) {
    if (! $request->expectsJson() && ($response = $serveSpa())) {
        return $response;
    }

    return response()->json([
        'success' => false,
        'message' => 'Unauthenticated.',
    ], 401);
})->name('login');

Route::fallback(function (Request $request) use ($serveSpa) {
    if ($request->is('api/*') || $request->is('storage/*') || $request->is('assets/*')) {
        return response()->json([
            'success' => false,
            'message' => 'Not found.',
        ], 404);
    }

    if ($response = $serveSpa()) {
        return $response;
    }

    abort(404);
});
