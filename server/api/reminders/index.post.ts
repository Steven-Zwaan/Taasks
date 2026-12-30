import type { ReminderRequest } from "#shared/types";
import { db, pushSubscriptions } from "../../db";
import { nextReminder } from "../../utils/nextReminder";
import { forgetDevice, forgetNext } from "../../utils/reminders";

// The server sends requests to the endpoint, so only the push services of browsers are allowed
const PUSH_SERVICES =
    /^https:\/\/(fcm\.googleapis\.com|[\w.-]+\.push\.apple\.com|[\w.-]+\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com)\//;

/**
 * POST /api/reminders - Remind this device every day, or change the time
 * A device can get a new endpoint, then the earlier one is removed
 */
export default defineEventHandler(async (event) => {
    const user = await requireAuth(event);
    const { subscription, time, timezone, replaces } =
        (await readBody<ReminderRequest | undefined>(event)) ?? {};
    const { endpoint, keys } = subscription ?? {};

    if (
        !PUSH_SERVICES.test(String(endpoint)) ||
        !/^[\w-]{87}=?$/.test(String(keys?.p256dh)) ||
        !/^[\w-]{22}(==)?$/.test(String(keys?.auth)) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time)) ||
        !isTimezone(timezone)
    ) {
        throw createError({ statusCode: 400, statusMessage: "Invalid reminder" });
    }

    const device = {
        endpoint: endpoint!,
        p256dh: keys!.p256dh,
        auth: keys!.auth,
        userId: user.sub,
        time: time!,
        timezone: timezone!,
        nextAt: nextReminder(time!, timezone!),
    };
    await db
        .insert(pushSubscriptions)
        .values(device)
        .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: device });
    if (typeof replaces === "string" && replaces !== endpoint) await forgetDevice(user.sub, replaces);
    await forgetNext();

    return { nextAt: device.nextAt };
});

function isTimezone(timezone: unknown): boolean {
    try {
        // Without a timezone it would silently use the one of the server
        return !!new Intl.DateTimeFormat("en", { timeZone: String(timezone) });
    } catch {
        return false;
    }
}
