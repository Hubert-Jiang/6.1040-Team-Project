export interface IcsEventInput {
  id: string;
  title: string;
  start: Date | string;
  end: Date | string;
  location?: string;
  description?: string;
  url?: string;
  status?: "CONFIRMED" | "CANCELLED";
  sequence?: number;
  now?: Date | string;
}

export interface GoogleCalendarUrlInput {
  title: string;
  start: Date | string;
  end: Date | string;
  location?: string;
  details?: string;
}

function escapeIcsText(value: string): string {
  return value.replace(/[\\;,]/g, "\\$&").replace(/\r\n?|\n/g, "\\n");
}

/** Converts a Date or ISO timestamp into a UTC RFC 5545 stamp (`YYYYMMDDTHHMMSSZ`), or `""` if invalid. */
export function toUtcCalendarStamp(isoOrDate: Date | string): string {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().replace(/[-:]|\.\d{3}/g, "");
}

/** Builds an RFC 5545 `VCALENDAR` string with UTC timestamps, or `""` when start/end/now dates are invalid. */
export function buildIcsContent(event: IcsEventInput): string {
  const dtStart = toUtcCalendarStamp(event.start);
  const dtEnd = toUtcCalendarStamp(event.end);
  const dtStamp = toUtcCalendarStamp(event.now ?? new Date());
  if (!dtStart || !dtEnd || !dtStamp) return "";

  const status = event.status ?? "CONFIRMED";
  const method = status === "CANCELLED" ? "CANCEL" : "REQUEST";
  const sequence = event.sequence ?? (status === "CANCELLED" ? 1 : 0);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Seat//EN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${event.id}@seat`,
    `SEQUENCE:${sequence}`,
    `STATUS:${status}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
  ];

  if (event.location?.trim()) {
    lines.push(`LOCATION:${escapeIcsText(event.location.trim())}`);
  }
  if (event.description?.trim()) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description.trim())}`);
  }
  if (event.url?.trim()) {
    lines.push(`URL:${event.url.trim()}`);
  }

  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

/** Returns a `data:text/calendar` URI for downloading/opening an `.ics` file, or `""` if the event dates are invalid. */
export function buildIcsDataHref(event: IcsEventInput): string {
  const ics = buildIcsContent(event);
  return ics ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` : "";
}

/** Builds a Google Calendar template URL with UTC `dates=START/END`, or `""` if start/end dates are invalid. */
export function buildGoogleCalendarUrl(event: GoogleCalendarUrlInput): string {
  const dtStart = toUtcCalendarStamp(event.start);
  const dtEnd = toUtcCalendarStamp(event.end);
  if (!dtStart || !dtEnd) return "";

  const url = new URL("https://calendar.google.com/calendar/render");
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", event.title);
  url.searchParams.set("dates", `${dtStart}/${dtEnd}`);
  if (event.location?.trim()) {
    url.searchParams.set("location", event.location.trim());
  }
  if (event.details?.trim()) {
    url.searchParams.set("details", event.details.trim());
  }
  return url.toString();
}
