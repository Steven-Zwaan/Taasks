import type { Todo } from "#shared/types";

interface SyncRequest {
    lastSyncAt?: string;
    changes: Todo[];
}

/**
 * POST /api/sync - Sync todos between client and server
 *
 * Implements timestamp-based conflict resolution:
 * - Newest updatedAt wins regardless of source
 * - Client sends local changes with original timestamps
 * - Server compares timestamps and returns conflicts
 */
export default defineEventHandler(async (event) => {
    const user = await requireAuth(event);
    const body = await readBody<SyncRequest>(event);

    const { lastSyncAt, changes = [] } = body;

    // Taken before reading, so changes made meanwhile are included next time
    const timestamp = new Date().toISOString();

    const results = await bulkUpsertTodos(
        changes.filter((todo) => todo.userId === user.sub),
    );

    // Get server changes since last sync, excluding IDs just processed from this client
    const processedIds = results.updated.map((t) => t.id);

    const serverChanges = await getTodosModifiedAfter(
        user.sub,
        lastSyncAt ?? "1970-01-01T00:00:00.000Z",
        processedIds,
    );

    return {
        serverChanges,
        processedChanges: results.updated,
        conflicts: results.conflicts,
        syncTimestamp: timestamp,
    };
});
