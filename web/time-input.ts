/**
 * Reads a typed time like "6", "6:30", "630pm", "6 pm", "18:30", or "noon" and returns it as 24-hour "HH:MM",
 * or null when it is not a time. With no am or pm, 12 is noon and 1 to 7 are in the afternoon, since nobody
 * plans a meal for 3 am, while 8 to 11 take `pmDefault`, the side of noon the current time is on. A leading
 * zero or an hour above 12 is read as 24-hour time.
 */
export function parseTypedTime(raw: string, pmDefault = true): string | null {
  const text = raw.trim().toLowerCase();
  if (text === "noon") return "12:00";
  if (text === "midnight") return "00:00";
  const match = /^(\d{1,2})(?:[:. ]?(\d{2}))?\s*(?:([ap])\.?(?:m\.?)?)?$/.exec(text);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  const half = match[3];
  if (minute > 59 || hour > 23) return null;

  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half === "p" ? 12 : 0);
  } else if (hour >= 1 && hour <= 12 && !match[1]!.startsWith("0")) {
    hour = (hour % 12) + (pmDefault || hour === 12 || hour <= 7 ? 12 : 0);
  }
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Returns 24-hour "HH:MM" written the way people type it, like "6:30 PM". */
export function formatTypedTime(hhmm: string): string {
  const [hour = 0, minute = 0] = hhmm.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}
