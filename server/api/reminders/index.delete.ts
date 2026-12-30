import { forgetDevice } from "../../utils/reminders";

/**
 * DELETE /api/reminders - Stop reminding this device
 */
export default defineEventHandler(async (event) => {
    const user = await requireAuth(event);
    const { endpoint } = (await readBody<{ endpoint?: string } | undefined>(event)) ?? {};
    if (typeof endpoint !== "string") {
        throw createError({ statusCode: 400, statusMessage: "Invalid reminder" });
    }

    await forgetDevice(user.sub, endpoint);
    return { success: true };
});
