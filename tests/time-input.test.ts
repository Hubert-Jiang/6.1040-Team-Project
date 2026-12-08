import { expect, test } from "bun:test";
import { formatTypedTime, parseTypedTime } from "../web/time-input.ts";

test("parseTypedTime reads the ways people type a time and refuses anything else", () => {
  expect(parseTypedTime("6:30 pm")).toBe("18:30");
  expect(parseTypedTime("6:30PM")).toBe("18:30");
  expect(parseTypedTime("630pm")).toBe("18:30");
  expect(parseTypedTime("6 p.m.")).toBe("18:00");
  expect(parseTypedTime("6p")).toBe("18:00");
  expect(parseTypedTime("11:15 am")).toBe("11:15");
  expect(parseTypedTime("12am")).toBe("00:00");
  expect(parseTypedTime("12pm")).toBe("12:00");
  expect(parseTypedTime("noon")).toBe("12:00");
  expect(parseTypedTime(" Midnight ")).toBe("00:00");

  // with no am or pm, 12 is noon, 1 to 7 are pm, and 8 to 11 follow the default
  expect(parseTypedTime("7")).toBe("19:00");
  expect(parseTypedTime("7:45", false)).toBe("19:45");
  expect(parseTypedTime("12:30", false)).toBe("12:30");
  expect(parseTypedTime("1", false)).toBe("13:00");
  expect(parseTypedTime("9", false)).toBe("09:00");
  expect(parseTypedTime("9")).toBe("21:00");
  expect(parseTypedTime("11:30", false)).toBe("11:30");
  expect(parseTypedTime("18:30", false)).toBe("18:30");
  expect(parseTypedTime("1830")).toBe("18:30");
  expect(parseTypedTime("07:30")).toBe("07:30");
  expect(parseTypedTime("0")).toBe("00:00");

  for (const bad of ["", "pm", "25", "6:75", "13pm", "0pm", "6:3", "dinner", "6:30 xm", "123456"]) {
    expect(parseTypedTime(bad)).toBeNull();
  }
});

test("formatTypedTime writes 12-hour times that parse back to the same value", () => {
  expect(formatTypedTime("18:30")).toBe("6:30 PM");
  expect(formatTypedTime("00:05")).toBe("12:05 AM");
  expect(formatTypedTime("12:00")).toBe("12:00 PM");
  for (const time of ["00:00", "00:30", "09:15", "11:59", "12:00", "13:01", "23:30"]) {
    expect(parseTypedTime(formatTypedTime(time))).toBe(time);
  }
});
