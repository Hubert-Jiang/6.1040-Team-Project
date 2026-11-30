import { describe, expect, it } from "bun:test";
import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildIcsDataHref,
  toUtcCalendarStamp,
} from "../src/calendar/ics.ts";

describe("calendar ics utilities", () => {
  it("converts DST and non-DST offset timestamps to UTC stamps", () => {
    // EDT (-04:00) -> +4h in UTC
    expect(toUtcCalendarStamp("2026-07-15T19:30:00-04:00")).toBe("20260715T233000Z");
    // EST (-05:00) -> +5h in UTC
    expect(toUtcCalendarStamp("2026-12-01T19:30:00-05:00")).toBe("20261202T003000Z");
    // Date instance
    expect(toUtcCalendarStamp(new Date("2026-01-10T12:00:00Z"))).toBe("20260110T120000Z");
  });

  it("returns empty string on invalid dates", () => {
    expect(toUtcCalendarStamp("not-a-date")).toBe("");
    expect(toUtcCalendarStamp(new Date("invalid"))).toBe("");
    expect(
      buildIcsContent({
        id: "g1",
        title: "Dinner",
        start: "bad-date",
        end: "2026-12-01T21:00:00-05:00",
      }),
    ).toBe("");
    expect(
      buildIcsDataHref({
        id: "g1",
        title: "Dinner",
        start: "2026-12-01T19:00:00-05:00",
        end: "bad-date",
      }),
    ).toBe("");
    expect(
      buildGoogleCalendarUrl({
        title: "Dinner",
        start: "bad-date",
        end: "2026-12-01T21:00:00-05:00",
      }),
    ).toBe("");
  });

  it("builds RFC 5545 VCALENDAR with CRLF, UTC stamps, and escaped characters", () => {
    const ics = buildIcsContent({
      id: "gath-1",
      title: "Team, Dinner; Special\\Night",
      start: "2026-07-15T19:00:00-04:00",
      end: "2026-07-15T21:00:00-04:00",
      location: "Cambridge, MA; Room 1\\2",
      description: "Line 1\nLine 2\r\nComma, semi; slash\\",
      url: "https://seat.example.com/invite/abc",
      now: "2026-07-10T15:00:00Z",
    });

    const lines = ics.split("\r\n");
    expect(lines).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Seat//EN",
      "METHOD:REQUEST",
      "BEGIN:VEVENT",
      "UID:gath-1@seat",
      "SEQUENCE:0",
      "STATUS:CONFIRMED",
      "DTSTAMP:20260710T150000Z",
      "DTSTART:20260715T230000Z",
      "DTEND:20260716T010000Z",
      "SUMMARY:Team\\, Dinner\\; Special\\\\Night",
      "LOCATION:Cambridge\\, MA\\; Room 1\\\\2",
      "DESCRIPTION:Line 1\\nLine 2\\nComma\\, semi\\; slash\\\\",
      "URL:https://seat.example.com/invite/abc",
      "END:VEVENT",
      "END:VCALENDAR",
    ]);
  });

  it("builds METHOD:CANCEL and STATUS:CANCELLED with default SEQUENCE:1 when cancelled", () => {
    const ics = buildIcsContent({
      id: "gath-2",
      title: "Cancelled Dinner",
      start: "2026-12-01T19:00:00-05:00",
      end: "2026-12-01T21:00:00-05:00",
      status: "CANCELLED",
      now: "2026-11-30T12:00:00Z",
    });

    expect(ics).toContain("METHOD:CANCEL\r\n");
    expect(ics).toContain("STATUS:CANCELLED\r\n");
    expect(ics).toContain("SEQUENCE:1\r\n");
  });

  it("builds a data URI for valid events", () => {
    const href = buildIcsDataHref({
      id: "gath-3",
      title: "Lunch",
      start: "2026-12-01T12:00:00Z",
      end: "2026-12-01T13:00:00Z",
      now: "2026-11-30T12:00:00Z",
    });
    expect(href.startsWith("data:text/calendar;charset=utf-8,")).toBe(true);
    const decoded = decodeURIComponent(href.slice("data:text/calendar;charset=utf-8,".length));
    expect(decoded).toContain("UID:gath-3@seat\r\n");
  });

  it("builds a Google Calendar URL with UTC dates and optional query params", () => {
    const raw = buildGoogleCalendarUrl({
      title: "Hot Pot Night",
      start: "2026-12-01T19:30:00-05:00",
      end: "2026-12-01T21:30:00-05:00",
      location: "Central Square",
      details: "Bring friends!",
    });
    const parsed = new URL(raw);
    expect(parsed.origin + parsed.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(parsed.searchParams.get("action")).toBe("TEMPLATE");
    expect(parsed.searchParams.get("text")).toBe("Hot Pot Night");
    expect(parsed.searchParams.get("dates")).toBe("20261202T003000Z/20261202T023000Z");
    expect(parsed.searchParams.get("location")).toBe("Central Square");
    expect(parsed.searchParams.get("details")).toBe("Bring friends!");
  });
});
