import type { Todo } from "#shared/types";
import { addDays, db, isPastDate, now, rolloverId, today } from "~/utils/db";

let _rolledOverThisSession = false;

/**
 * Process rollover for uncompleted todos
 * This should be called on app focus/load (foreground only)
 */
export async function processRollover(userId: string): Promise<number> {
    if (_rolledOverThisSession) return 0;
    _rolledOverThisSession = true;

    const todayStr = today();
    let rolledOverCount = 0;

    // Find uncompleted daily todos from past dates
    const uncompletedPastTodos = await db.todos
        .where("userId")
        .equals(userId)
        .filter(
            (todo) =>
                todo.syncStatus !== "deleted" &&
                todo.scope === "day" &&
                !todo.completed &&
                todo.dueDate !== undefined &&
                todo.dueDate < todayStr &&
                todo.rolloverRule !== "none",
        )
        .toArray();

    for (const todo of uncompletedPastTodos) {
        if (!todo.dueDate) continue;

        let newDueDate: string;

        switch (todo.rolloverRule) {
            case "next-day":
                // Roll over to today
                newDueDate = todayStr;
                break;
            case "next-week":
                // Roll over to start of next week (Monday)
                const dayOfWeek = new Date(todayStr).getUTCDay();
                const daysUntilMonday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
                newDueDate = addDays(todayStr, daysUntilMonday);
                break;
            default:
                continue;
        }

        // Create a new todo as rollover (preserves history)
        // Every device makes the same one: same id, and the old timestamp so that
        // an edit made to it elsewhere wins
        const originalId = todo.rolloverFromId ?? todo.id;
        const rolledOverTodo: Todo = {
            ...todo,
            id: rolloverId(originalId, newDueDate),
            dueDate: newDueDate,
            rolloverFromId: originalId,
            createdAt: now(),
            syncStatus: "pending",
            version: 1,
        };

        await db.transaction("rw", db.todos, async () => {
            // Mark original as completed (rolled over)
            await db.todos.update(todo.id, {
                completed: true,
                completedAt: now(),
                updatedAt: now(),
                syncStatus: "pending",
            });

            // Reopening the original must not overwrite the copy it already has
            if (!(await db.todos.get(rolledOverTodo.id))) {
                await db.todos.add(rolledOverTodo);
            }
        });
        rolledOverCount++;
    }

    return rolledOverCount;
}

/**
 * Check if rollover should be processed
 * Returns true if there are uncompleted past todos
 */
export async function hasUncompletedPastTodos(
    userId: string,
): Promise<boolean> {
    const count = await db.todos
        .where("userId")
        .equals(userId)
        .filter(
            (todo) =>
                todo.syncStatus !== "deleted" &&
                todo.scope === "day" &&
                !todo.completed &&
                todo.dueDate !== undefined &&
                isPastDate(todo.dueDate) &&
                todo.rolloverRule !== "none",
        )
        .count();

    return count > 0;
}

/**
 * Get rollover chain for a todo
 * Returns all todos in the rollover history
 */
export async function getRolloverChain(todoId: string): Promise<Todo[]> {
    const chain: Todo[] = [];
    let currentId: string | undefined = todoId;

    while (currentId) {
        const foundTodo: Todo | undefined = await db.todos.get(currentId);
        if (!foundTodo) break;

        chain.unshift(foundTodo); // Add to beginning
        currentId = foundTodo.rolloverFromId;
    }

    return chain;
}
