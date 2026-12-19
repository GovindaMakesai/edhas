<?php

namespace App\Http\Controllers;

use App\Models\Item;
use App\Models\MaterialIssue;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class MaterialController extends Controller
{
    public function items(): JsonResponse
    {
        $items = Item::query()
            ->orderBy('code')
            ->get(['id', 'code', 'name', 'quantity', 'minimum_quantity']);

        return response()->json($items);
    }

    public function index(): JsonResponse
    {
        $issues = MaterialIssue::query()
            ->with('item:id,code,name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get()
            ->map(function (MaterialIssue $issue) {
                return [
                    'id' => $issue->id,
                    'reference' => $issue->reference,
                    'item_code' => $issue->item?->code,
                    'item_name' => $issue->item?->name,
                    'quantity' => $issue->quantity,
                    'department' => $issue->department,
                    'employee_name' => $issue->employee_name,
                    'remarks' => $issue->remarks,
                    'created_at' => $issue->created_at?->toIso8601String(),
                ];
            });

        return response()->json($issues);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'item_id' => ['required', 'integer', 'exists:items,id'],
            'quantity' => ['required', 'integer', 'min:1'],
            'department' => ['required', 'string', 'in:Production,Quality,Maintenance'],
            'employee_name' => ['required', 'string', 'max:255'],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ]);

        try {
            $issue = DB::transaction(function () use ($data) {
                $item = Item::query()->whereKey($data['item_id'])->lockForUpdate()->first();

                if (! $item) {
                    throw ValidationException::withMessages([
                        'item_id' => ['The selected item is invalid.'],
                    ]);
                }

                if ($data['quantity'] > $item->quantity) {
                    throw ValidationException::withMessages([
                        'quantity' => ['Issue quantity cannot exceed available stock ('.$item->quantity.').'],
                    ]);
                }

                $issue = MaterialIssue::create([
                    'reference' => $this->nextReference(),
                    'item_id' => $item->id,
                    'quantity' => $data['quantity'],
                    'department' => $data['department'],
                    'employee_name' => $data['employee_name'],
                    'remarks' => $data['remarks'] ?? null,
                ]);

                $item->quantity = $item->quantity - $data['quantity'];
                $item->save();

                return $issue->load('item:id,code,name');
            });
        } catch (ValidationException $exception) {
            throw $exception;
        }

        return response()->json([
            'message' => 'Material issued successfully.',
            'issue' => [
                'id' => $issue->id,
                'reference' => $issue->reference,
                'item_code' => $issue->item?->code,
                'item_name' => $issue->item?->name,
                'quantity' => $issue->quantity,
                'department' => $issue->department,
                'employee_name' => $issue->employee_name,
                'remarks' => $issue->remarks,
                'created_at' => $issue->created_at?->toIso8601String(),
            ],
        ], 201);
    }

    private function nextReference(): string
    {
        do {
            $reference = 'ISS-'.now()->format('Ymd').'-'.strtoupper(Str::random(6));
        } while (MaterialIssue::query()->where('reference', $reference)->exists());

        return $reference;
    }
}
