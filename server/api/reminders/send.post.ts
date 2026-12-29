import { createHash, timingSafeEqual } from "node:crypto";
import {
    canBeDue,
    rememberNext,
    sendDueReminders,
} from "../../utils/reminders";

const hash = (text: string) => createHash("sha256").update(text).digest();

/**
 * POST /api/reminders/send - Called by the GitHub schedule, see .github/workflows/reminders.yml
 */
export default defineEventHandler(async (event) => {
    const { cronSecret, vapidPrivateKey, public: config } = useRuntimeConfig();
    if (!cronSecret || !vapidPrivateKey || !config.vapidPublicKey) {
        throw createError({
            statusCode: 503,
            statusMessage: "Reminders are not configured",
        });
    }

    const given = getHeader(event, "authorization") ?? "";
    if (!timingSafeEqual(hash(given), hash(`Bearer ${cronSecret}`))) {
        throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
    }

    if (!(await canBeDue())) return { sent: 0, usedDatabase: false };

    const sent = await sendDueReminders({
        publicKey: config.vapidPublicKey,
        privateKey: vapidPrivateKey,
    });
    await rememberNext();
    return { sent, usedDatabase: true };
});
