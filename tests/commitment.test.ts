import { expect, test } from "bun:test";
import { calendarHref, closesIn } from "../web/commitment.ts";

test("closesIn counts down in days, then hours, then stops at the cutoff", () => {
  const cutoff = "2026-12-01T21:00:00.000Z";
  const at = (iso: string) => new Date(iso).getTime();
  expect(closesIn(cutoff, at("2026-11-29T20:00:00Z"))).toBe("closes in 2 days");
  expect(closesIn(cutoff, at("2026-11-30T20:00:00Z"))).toBe("closes in 1 day");
  expect(closesIn(cutoff, at("2026-12-01T16:30:00Z"))).toBe("closes in 4 hours");
  expect(closesIn(cutoff, at("2026-12-01T19:30:00Z"))).toBe("closes in 1 hour");
  expect(closesIn(cutoff, at("2026-12-01T20:45:00Z"))).toBe("closes in under an hour");
  expect(closesIn(cutoff, at("2026-12-01T21:00:00Z"))).toBe("");
  expect(closesIn("not a date")).toBe("");
});

test("calendarHref makes a calendar file with UTC times and escaped text", () => {
  const href = calendarHref({ id: "g1", title: "Thai dinner, round 2", start: "2026-12-01T23:30:00.000Z", end: "2026-12-02T01:30:00.000Z", location: "Central Square" });
  const file = decodeURIComponent(href.slice(href.indexOf(",") + 1));
  expect(href.startsWith("data:text/calendar")).toBe(true);
  expect(file).toContain("DTSTART:20261201T233000Z");
  expect(file).toContain("DTEND:20261202T013000Z");
  expect(file).toContain("SUMMARY:Thai dinner\\, round 2");
  expect(file).toContain("LOCATION:Central Square");
});

test("calendarHref stamps the file with the current time, escapes stray line breaks, and gives nothing for an unreadable time", () => {
  const event = { id: "g1", title: "Soup\rand\\dumplings", start: "2026-12-01T23:30:00.000Z", end: "2026-12-02T01:30:00.000Z" };
  const href = calendarHref(event);
  const file = decodeURIComponent(href.slice(href.indexOf(",") + 1));
  expect(file).toContain("SUMMARY:Soup\\nand\\\\dumplings");
  expect(file).not.toContain("DTSTAMP:20261201T233000Z");
  expect(file).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
  expect(calendarHref({ ...event, start: "not a time" })).toBe("");
});
