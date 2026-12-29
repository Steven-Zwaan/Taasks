/**
 * Date and time on the clock of a timezone, as YYYY-MM-DD HH:mm
 */
export function localTime(date: Date, timezone: string): string {
    return date.toLocaleString("sv-SE", {
        timeZone: timezone,
        dateStyle: "short",
        timeStyle: "short",
    });
}

/**
 * First moment after the given one that the clock of a timezone shows this time (HH:mm)
 */
export function nextReminder(
    time: string,
    timezone: string,
    after = new Date(),
): string {
    const [today, clock] = localTime(after, timezone).split(" ");
    const wanted = new Date(`${today}T${time}Z`);
    if (time <= clock!) wanted.setUTCDate(wanted.getUTCDate() + 1);

    // Correct by the difference between that clock and UTC; the second round is for
    // days on which the clocks change
    let result = wanted;
    for (let i = 0; i < 2; i++) {
        const shown = new Date(localTime(result, timezone).replace(" ", "T") + "Z");
        result = new Date(result.getTime() + wanted.getTime() - shown.getTime());
    }
    return result.toISOString();
}
