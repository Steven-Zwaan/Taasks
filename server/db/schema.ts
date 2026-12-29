import {
    pgTable,
    text,
    boolean,
    integer,
    timestamp,
    index,
} from "drizzle-orm/pg-core";

/**
 * Todos table - stores all user todos
 * Uses timestamp-based conflict resolution (newest updatedAt wins)
 */
export const todos = pgTable(
    "todos",
    {
        id: text("id").primaryKey(),
        title: text("title").notNull(),
        completed: boolean("completed").notNull().default(false),
        completedAt: text("completed_at"),
        scope: text("scope").notNull().default("day"), // 'day' | 'global'
        dueDate: text("due_date"),
        color: text("color").notNull().default("blue"),
        rolloverRule: text("rollover_rule").notNull().default("next-day"), // 'next-day' | 'next-week' | 'none'
        rolloverFromId: text("rollover_from_id"),
        userId: text("user_id").notNull(),
        createdAt: text("created_at").notNull(),
        updatedAt: text("updated_at").notNull(),
        syncStatus: text("sync_status").notNull().default("synced"),
        version: integer("version").notNull().default(1),
        sortOrder: integer("sort_order").notNull().default(0),
    },
    (table) => [
        index("idx_todos_user_updated").on(table.userId, table.updatedAt),
    ],
);

/**
 * Devices that get a daily reminder, each at its own time
 */
export const pushSubscriptions = pgTable("push_subscriptions", {
    endpoint: text("endpoint").primaryKey(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userId: text("user_id").notNull(),
    time: text("time").notNull(), // HH:mm in the timezone below
    timezone: text("timezone").notNull(),
    nextAt: text("next_at").notNull(), // UTC, like the todo timestamps
});

export type DbTodo = typeof todos.$inferSelect;
export type NewDbTodo = typeof todos.$inferInsert;
