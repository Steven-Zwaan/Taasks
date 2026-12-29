import { eq, and, gt, inArray, ne, sql } from "drizzle-orm";
import type { Todo } from "#shared/types";
import { db, todos as todosTable } from "../db";

/**
 * Convert database row to Todo type
 */
function toTodo(row: typeof todosTable.$inferSelect): Todo {
    return {
        id: row.id,
        title: row.title,
        completed: row.completed,
        completedAt: row.completedAt ?? undefined,
        scope: row.scope as Todo["scope"],
        dueDate: row.dueDate ?? undefined,
        color: row.color as Todo["color"],
        rolloverRule: row.rolloverRule as Todo["rolloverRule"],
        rolloverFromId: row.rolloverFromId ?? undefined,
        userId: row.userId,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        syncStatus: row.syncStatus as Todo["syncStatus"],
        version: row.version,
        sortOrder: row.sortOrder,
    };
}

/**
 * Get all todos for a user
 */
export async function getTodosByUserId(userId: string): Promise<Todo[]> {
    const rows = await db
        .select()
        .from(todosTable)
        .where(
            and(
                eq(todosTable.userId, userId),
                ne(todosTable.syncStatus, "deleted"),
            ),
        )
        .orderBy(todosTable.sortOrder);

    return rows.map(toTodo);
}

/**
 * Get a single todo
 */
export async function getTodoById(id: string): Promise<Todo | undefined> {
    const rows = await db
        .select()
        .from(todosTable)
        .where(eq(todosTable.id, id))
        .limit(1);

    return rows[0] ? toTodo(rows[0]) : undefined;
}

/**
 * Create or update a todo with timestamp-based conflict resolution
 * Newest updatedAt wins - if incoming is newer, update DB; otherwise return DB version
 */
export async function upsertTodo(
    todo: Todo,
): Promise<{ todo: Todo; wasUpdated: boolean }> {
    const existing = await getTodoById(todo.id);

    // Timestamp-based conflict resolution: newest updatedAt wins
    if (existing) {
        if (existing.userId !== todo.userId) {
            throw createError({ statusCode: 403, statusMessage: "Forbidden" });
        }

        const incomingTime = new Date(todo.updatedAt).getTime();
        const existingTime = new Date(existing.updatedAt).getTime();

        if (existingTime > incomingTime) {
            // Database has newer data - return database version (server wins)
            return { todo: existing, wasUpdated: false };
        }
    }

    // Incoming is newer or new record - update/insert
    const now = new Date().toISOString();
    const todoToSave = {
        id: todo.id,
        title: todo.title,
        completed: todo.completed,
        completedAt: todo.completedAt ?? null,
        scope: todo.scope,
        dueDate: todo.dueDate ?? null,
        color: todo.color,
        rolloverRule: todo.rolloverRule,
        rolloverFromId: todo.rolloverFromId ?? null,
        userId: todo.userId,
        createdAt: todo.createdAt,
        updatedAt: todo.updatedAt, // Preserve original timestamp
        syncStatus: "synced" as const,
        version: todo.version,
        sortOrder: todo.sortOrder,
    };

    if (existing) {
        await db
            .update(todosTable)
            .set(todoToSave)
            .where(eq(todosTable.id, todo.id));
    } else {
        await db.insert(todosTable).values(todoToSave);
    }

    return {
        todo: { ...todo, syncStatus: "synced" },
        wasUpdated: true,
    };
}

/**
 * Delete a todo with timestamp check
 * Keeps the row marked as deleted, so other devices learn about it on their next sync
 * Only deletes if the delete request is newer than the current DB record
 */
export async function deleteTodo(
    id: string,
    userId: string,
    deleteTimestamp?: string,
): Promise<boolean> {
    const existing = await getTodoById(id);

    if (!existing) {
        return true; // Already deleted, idempotent
    }

    if (existing.userId !== userId) {
        return false; // Not owner
    }

    // If timestamp provided, check if delete is newer than DB record
    if (deleteTimestamp) {
        const deleteTime = new Date(deleteTimestamp).getTime();
        const existingTime = new Date(existing.updatedAt).getTime();

        if (existingTime > deleteTime) {
            // DB was updated after delete request - don't delete
            return false;
        }
    }

    await db
        .update(todosTable)
        .set({
            syncStatus: "deleted",
            updatedAt: deleteTimestamp ?? new Date().toISOString(),
        })
        .where(eq(todosTable.id, id));
    return true;
}

/**
 * Get todos modified after a timestamp (for sync)
 * Optionally exclude a set of IDs (to avoid echoing back client changes)
 */
export async function getTodosModifiedAfter(
    userId: string,
    timestamp: string,
    excludeIds?: string[],
): Promise<Todo[]> {
    const rows = await db
        .select()
        .from(todosTable)
        .where(
            and(
                eq(todosTable.userId, userId),
                gt(todosTable.updatedAt, timestamp),
                excludeIds && excludeIds.length > 0
                    ? sql`${todosTable.id} NOT IN (${sql.join(
                          excludeIds.map((id) => sql`${id}`),
                          sql`, `,
                      )})`
                    : undefined,
            ),
        );

    return rows.map(toTodo);
}

/**
 * Bulk upsert todos with timestamp-based conflict resolution
 * Fetches all existing records in one query, then uses ON CONFLICT upsert
 * Deletes are written as rows marked as deleted, see deleteTodo
 */
export async function bulkUpsertTodos(todosToUpsert: Todo[]): Promise<{
    updated: Todo[];
    conflicts: Todo[];
}> {
    if (todosToUpsert.length === 0) return { updated: [], conflicts: [] };

    // Fetch all existing records in one query instead of N individual SELECTs
    // One row per id: a single INSERT can not touch the same row twice
    const incoming = new Map(todosToUpsert.map((t) => [t.id, t]));
    const existingRows = await db
        .select()
        .from(todosTable)
        .where(inArray(todosTable.id, [...incoming.keys()]));
    const existingMap = new Map(existingRows.map((r) => [r.id, r]));

    const updated: Todo[] = [];
    const conflicts: Todo[] = [];
    const toWrite: Todo[] = [];

    for (const todo of incoming.values()) {
        const existing = existingMap.get(todo.id);
        if (existing) {
            if (existing.userId !== todo.userId) continue;
            const incomingTime = new Date(todo.updatedAt).getTime();
            const existingTime = new Date(existing.updatedAt).getTime();
            if (existingTime > incomingTime) {
                conflicts.push(toTodo(existing));
                continue;
            }
        }
        const saved: Todo = {
            ...todo,
            syncStatus: todo.syncStatus === "deleted" ? "deleted" : "synced",
        };
        toWrite.push(saved);
        updated.push(saved);
    }

    // Batch write all winning todos using ON CONFLICT upsert, within the parameter limit
    for (let i = 0; i < toWrite.length; i += 1000) {
        await db
            .insert(todosTable)
            .values(toWrite.slice(i, i + 1000).map((todo) => ({
                id: todo.id,
                title: todo.title,
                completed: todo.completed,
                completedAt: todo.completedAt ?? null,
                scope: todo.scope,
                dueDate: todo.dueDate ?? null,
                color: todo.color,
                rolloverRule: todo.rolloverRule,
                rolloverFromId: todo.rolloverFromId ?? null,
                userId: todo.userId,
                createdAt: todo.createdAt,
                updatedAt: todo.updatedAt,
                syncStatus: todo.syncStatus,
                version: todo.version,
                sortOrder: todo.sortOrder,
            })))
            .onConflictDoUpdate({
                target: todosTable.id,
                set: {
                    title: sql`excluded.title`,
                    completed: sql`excluded.completed`,
                    completedAt: sql`excluded.completed_at`,
                    scope: sql`excluded.scope`,
                    dueDate: sql`excluded.due_date`,
                    color: sql`excluded.color`,
                    rolloverRule: sql`excluded.rollover_rule`,
                    rolloverFromId: sql`excluded.rollover_from_id`,
                    updatedAt: sql`excluded.updated_at`,
                    syncStatus: sql`excluded.sync_status`,
                    version: sql`excluded.version`,
                    sortOrder: sql`excluded.sort_order`,
                },
            });
    }

    return { updated, conflicts };
}
