import { and, eq, lte, ne } from "drizzle-orm";
import webpush from "web-push";
import { db, pushSubscriptions, todos } from "../db";
import { localTime, nextReminder } from "./nextReminder";

/**
 * Send every reminder that is due, returns how many were sent
 */
export async function sendDueReminders(vapid: {
    publicKey: string;
    privateKey: string;
}): Promise<number> {
    const now = new Date();
    const due = await db
        .select()
        .from(pushSubscriptions)
        .where(lte(pushSubscriptions.nextAt, now.toISOString()));

    const sent = await Promise.all(
        due.map(async (device) => {
            // Move on to tomorrow first: whoever changes the row sends, so overlapping
            // runs never send twice
            const isDevice = eq(pushSubscriptions.endpoint, device.endpoint);
            const claimed = await db
                .update(pushSubscriptions)
                .set({ nextAt: nextReminder(device.time, device.timezone, now) })
                .where(and(isDevice, eq(pushSubscriptions.nextAt, device.nextAt)))
                .returning();
            if (!claimed.length) return false;

            const titles = await getOpenTitles(
                device.userId,
                localTime(now, device.timezone).slice(0, 10),
            );
            if (!titles.length) return false;

            try {
                await webpush.sendNotification(
                    {
                        endpoint: device.endpoint,
                        keys: { p256dh: device.p256dh, auth: device.auth },
                    },
                    JSON.stringify({
                        title: `${titles.length} ${titles.length === 1 ? "todo" : "todos"} for today`,
                        // Push messages have a size limit
                        body: titles.join(", ").slice(0, 200),
                    }),
                    {
                        // Drop it when the device stays off for half a day
                        TTL: 12 * 60 * 60,
                        vapidDetails: {
                            subject: "https://taasks.vercel.app",
                            ...vapid,
                        },
                    },
                );
                return true;
            } catch (error) {
                const { statusCode } = error as { statusCode?: number };
                if (statusCode === 404 || statusCode === 410) {
                    // Turned off or uninstalled on the device
                    await db.delete(pushSubscriptions).where(isDevice);
                } else {
                    console.error("Reminder failed:", statusCode ?? error);
                }
                return false;
            }
        }),
    );

    return sent.filter(Boolean).length;
}

/**
 * Titles of the open todos for today, with overdue ones that roll over to today
 * the next time the app opens
 */
async function getOpenTitles(userId: string, today: string): Promise<string[]> {
    const open = await db
        .select()
        .from(todos)
        .where(
            and(
                eq(todos.userId, userId),
                eq(todos.scope, "day"),
                eq(todos.completed, false),
                ne(todos.syncStatus, "deleted"),
                lte(todos.dueDate, today),
            ),
        )
        .orderBy(todos.sortOrder);

    return open
        .filter((todo) => todo.dueDate === today || todo.rolloverRule === "next-day")
        .map((todo) => todo.title);
}
