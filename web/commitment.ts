import { buildGoogleCalendarUrl, buildIcsDataHref } from "../src/calendar/ics.ts";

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
export function calendarHref(event: {
  id: string;
  title: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  url?: string;
  status?: "CONFIRMED" | "CANCELLED";
}): string {
  return buildIcsDataHref(event);
}

/** Returns a Google Calendar template URL for the event, or an empty string when a time is unreadable. */
export function googleCalendarHref(event: {
  title: string;
  start: string;
  end: string;
  location?: string;
  details?: string;
}): string {
  return buildGoogleCalendarUrl(event);
}
