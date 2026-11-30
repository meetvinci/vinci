<?php

namespace App\Http\Controllers;

use App\Models\AuditEntry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

// The admin audit trail: the hub records every admin read and change and pages them for the panel's Activity.
class InternalAuditController
{
    public function store(Request $request): JsonResponse
    {
        $input = $request->validate([
            'by' => ['required', 'string', 'max:254'],
            'kind' => ['required', 'in:read,change'],
            'action' => ['required', 'string', 'max:255'],
            'detail' => ['nullable', 'string', 'max:1000'],
            'userId' => ['nullable', 'string', 'max:63'],
            'botId' => ['nullable', 'string', 'max:64'],
            'conversationId' => ['nullable', 'integer'],
            'status' => ['required', 'integer', 'min:100', 'max:599'],
        ]);
        $entry = AuditEntry::query()->create([
            'admin' => $input['by'],
            'kind' => $input['kind'],
            'action' => $input['action'],
            'detail' => $input['detail'] ?? null,
            'user_slug' => $input['userId'] ?? null,
            'bot_id' => $input['botId'] ?? null,
            'conversation_id' => $input['conversationId'] ?? null,
            'status' => $input['status'],
        ]);

        return response()->json(['id' => $entry->id], 201);
    }

    // Newest first, `limit` entries older than the one named by `cursor`.
    public function index(Request $request): JsonResponse
    {
        $input = $request->validate([
            'cursor' => ['sometimes', 'uuid'],
            'by' => ['sometimes', 'string'],
            'user' => ['sometimes', 'string'],
            'kind' => ['sometimes', 'in:read,change'],
            'limit' => ['required', 'integer', 'min:1', 'max:200'],
        ]);
        // Compared in PostgreSQL, with the cursor's own row: a timestamp bound from PHP would lose its microseconds.
        $entries = AuditEntry::query()
            ->when(isset($input['cursor']), fn ($query) => $query->whereRaw('(created_at, id) < (SELECT created_at, id FROM audit_entries WHERE id = ?)', [$input['cursor']]))
            ->when(isset($input['by']), fn ($query) => $query->where('admin', $input['by']))
            ->when(isset($input['user']), fn ($query) => $query->where('user_slug', $input['user']))
            ->when(isset($input['kind']), fn ($query) => $query->where('kind', $input['kind']))
            ->orderByDesc('created_at')->orderByDesc('id')->limit($input['limit'])->get()
            ->map(fn (AuditEntry $entry) => [
                'id' => $entry->id,
                'createdAt' => (int) $entry->created_at->getTimestampMs(),
                'by' => $entry->admin,
                'kind' => $entry->kind,
                'action' => $entry->action,
                'detail' => $entry->detail,
                'userId' => $entry->user_slug,
                'botId' => $entry->bot_id,
                'conversationId' => $entry->conversation_id,
                'status' => $entry->status,
            ]);

        return response()->json(['entries' => $entries]);
    }

    // The newest global sync a hub start recorded.
    public function lastStart(Request $request): JsonResponse
    {
        $by = $request->validate(['by' => ['required', 'string']])['by'];

        return response()->json(['id' => AuditEntry::query()->where('admin', $by)->where('action', 'global/sync')->orderByDesc('created_at')->orderByDesc('id')->value('id')]);
    }
}
