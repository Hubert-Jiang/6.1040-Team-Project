// milliseconds in an hour
const HOUR_MS = 3_600_000;

/** Returns how long is left until the given time, like "closes in 2 days", or an empty string once it has passed. */
export function closesIn(iso: string, now: number = Date.now()): string {
  const left = new Date(iso).getTime() - now;
  if (!(left > 0)) return "";
  const hours = Math.floor(left / HOUR_MS);
  if (hours < 1) return "closes in under an hour";
  if (hours < 24) return `closes in ${hours} ${hours === 1 ? "hour" : "hours"}`;
  const days = Math.floor(hours / 24);
  return `closes in ${days} ${days === 1 ? "day" : "days"}`;
}

/** Returns a data link to an .ics calendar file for the event, which any calendar app can open, or an empty string when a time is unreadable. */
export function calendarHref(event: { id: string; title: string; start: string; end: string; location?: string }): string {
  if (Number.isNaN(new Date(event.start).getTime()) || Number.isNaN(new Date(event.end).getTime())) return "";
  // calendar files want UTC times without punctuation, like 20261201T233000Z
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");
  // commas, semicolons and line breaks have to be escaped in calendar text
  const text = (value: string) => value.replace(/[\\;,]/g, "\\$&").replace(/\r\n?|\n/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Seat//EN",
    "BEGIN:VEVENT",
    `UID:${event.id}@seat`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(event.start)}`,
    `DTEND:${stamp(event.end)}`,
    `SUMMARY:${text(event.title)}`,
    ...(event.location ? [`LOCATION:${text(event.location)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join("\r\n"))}`;
}
