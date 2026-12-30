import { and, eq, lte, min, ne } from "drizzle-orm";
import webpush from "web-push";
import { db, pushSubscriptions, todos } from "../db";
import { localTime, nextReminder } from "./nextReminder";

/**
 * Whether a reminder can be due, without waking the database. Only says no when it is
 * sure: Vercel can drop the remembered moment at any time.
 */
export async function canBeDue(): Promise<boolean> {
    const next = await useStorage<string>("reminders")
        .getItem("next")
        .catch((error) => console.error("Reminder cache not read:", error));
    return !next || next <= new Date().toISOString();
}

/**
 * Remember when the next reminder is due
 */
export async function rememberNext(): Promise<void> {
    const [first] = await db
        .select({ next: min(pushSubscriptions.nextAt) })
        .from(pushSubscriptions);
    // shortcut: a time saved during this query is missed until the value expires,
    // use a lock when many people use reminders
    await useStorage("reminders")
        // Without devices there is nothing to send, until one is saved
        .setItem("next", first?.next ?? "9999", { ttl: 12 * 60 * 60 })
        .catch((error) => console.error("Reminder cache not saved:", error));
}

/**
 * Check the database again at the next run, after a change
 */
export async function forgetNext(): Promise<void> {
    await useStorage("reminders")
        .removeItem("next")
        .catch((error) => console.error("Reminder cache not cleared:", error));
}

/**
 * Stop the reminders to a device of this user
 */
export async function forgetDevice(userId: string, endpoint: string): Promise<void> {
    await db
        .delete(pushSubscriptions)
        .where(
            and(
                eq(pushSubscriptions.endpoint, endpoint),
                eq(pushSubscriptions.userId, userId),
            ),
        );
}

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
