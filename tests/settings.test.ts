import { afterAll, beforeEach, expect, test } from "bun:test";
import type { Db } from "mongodb";
import { AuthenticatingConcept } from "../src/concepts/Authenticating.ts";
import { SessioningConcept } from "../src/concepts/Sessioning.ts";
import type { EmailClient, EmailMessage } from "../src/email/brevo.ts";
import { startHost } from "../src/host.ts";
import { testDatabase } from "./support/mongo.ts";

let server: ReturnType<typeof startHost> | undefined;
let database: Db;
let sentEmails: EmailMessage[];

beforeEach(async () => {
  process.env.ENABLE_TEST_LOGIN = "true";
  process.env.NODE_ENV = "test";
  server?.stop(true);
  database = await testDatabase();
  sentEmails = [];
  const emailClient: EmailClient = {
    async sendEmail(message) {
      sentEmails.push(message);
      return "SENT";
    },
  };
  server = startHost({
    hostname: "127.0.0.1",
    port: 0,
    database,
    emailClient,
    publicOrigin: "https://seat.mit.edu",
  });
}, 30_000);

afterAll(() => {
  server?.stop(true);
});

async function signIn(email: string, name?: string) {
  const { user } = await new AuthenticatingConcept(database).authenticate({ externalId: email, email, name });
  const { session } = await new SessioningConcept(database).start({
    subject: user,
    lifetime: 60 * 60_000,
    now: new Date(),
  });
  return { user, session };
}

async function postJson<T = Record<string, unknown>>(path: string, body: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(`http://127.0.0.1:${server!.port}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60_000).toISOString();
const baseDinner = () => ({
  title: "Settings Dinner",
  area: "Kendall Square",
  cutoffTime: hoursFromNow(24),
  startTime: hoursFromNow(48),
  endTime: hoursFromNow(50),
  capacity: 2,
});

test("/api/settings/me and /api/settings/save default to true, persist updates, sync preferredName, and validate inputs", async () => {
  const bea = await signIn("bea@mit.edu", "Bea");

  // Unauthenticated calls are rejected
  expect((await postJson("/api/settings/me", { session: "bad" })).status).toBe(401);
  expect(
    (
      await postJson("/api/settings/save", {
        session: "bad",
        statusUpdatesEnabled: false,
        remindersEnabled: false,
      })
    ).status,
  ).toBe(401);

  // Initial read returns all-true defaults and accountName as displayName
  const initial = await postJson("/api/settings/me", { session: bea.session });
  expect(initial.status).toBe(200);
  expect(initial.data).toEqual({
    preferredName: null,
    displayName: "Bea",
    email: "bea@mit.edu",
    accountName: "Bea",
    statusUpdatesEnabled: true,
    remindersEnabled: true,
  });

  // Save updated preferences without preferredName
  const saved = await postJson("/api/settings/save", {
    session: bea.session,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
  });
  expect(saved.status).toBe(200);
  expect(saved.data).toEqual({
    saved: true,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
    preferredName: null,
  });

  // Subsequent read returns saved values
  const afterSave = await postJson("/api/settings/me", { session: bea.session });
  expect(afterSave.status).toBe(200);
  expect(afterSave.data).toEqual({
    preferredName: null,
    displayName: "Bea",
    email: "bea@mit.edu",
    accountName: "Bea",
    statusUpdatesEnabled: false,
    remindersEnabled: true,
  });

  // Non-boolean values are refused with INVALID_SETTINGS without overwriting stored settings
  const invalid = await postJson("/api/settings/save", {
    session: bea.session,
    statusUpdatesEnabled: "nope",
    remindersEnabled: true,
    preferredName: "ShouldNotSave",
  });
  expect(invalid.status).toBe(400);
  expect(invalid.data).toMatchObject({ error: "INVALID_REQUEST", code: "INVALID_SETTINGS" });

  const unchanged = await postJson("/api/settings/me", { session: bea.session });
  expect(unchanged.data).toEqual({
    preferredName: null,
    displayName: "Bea",
    email: "bea@mit.edu",
    accountName: "Bea",
    statusUpdatesEnabled: false,
    remindersEnabled: true,
  });

  // Save preferredName via /api/settings/save when no Profiling row exists yet
  const withName = await postJson("/api/settings/save", {
    session: bea.session,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
    preferredName: "  Bea K.  ",
  });
  expect(withName.status).toBe(200);
  expect(withName.data).toEqual({
    saved: true,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
    preferredName: "Bea K.",
  });

  // /api/settings/me and /api/profiles/me both reflect the synced preferredName
  const settingsWithName = await postJson("/api/settings/me", { session: bea.session });
  expect(settingsWithName.status).toBe(200);
  expect(settingsWithName.data).toEqual({
    preferredName: "Bea K.",
    displayName: "Bea K.",
    email: "bea@mit.edu",
    accountName: "Bea",
    statusUpdatesEnabled: false,
    remindersEnabled: true,
  });

  const profileAfterSettings = await postJson("/api/profiles/me", { session: bea.session });
  expect(profileAfterSettings.status).toBe(200);
  expect(profileAfterSettings.data).toEqual({
    email: "bea@mit.edu",
    accountName: "Bea",
    displayName: "Bea K.",
    preferredName: "Bea K.",
    dietaryRestrictions: [],
    budgetPreferences: [],
    cuisinePreferences: [],
  });

  // Save full dining profile via /api/profiles/save, then update preferredName via /api/settings/save
  const savedProfile = await postJson("/api/profiles/save", {
    session: bea.session,
    preferredName: "Bea Dining",
    dietaryRestrictions: ["VEGETARIAN"],
    budgetPreferences: ["MODERATE"],
    walkPreferenceMinutes: 15,
    cuisinePreferences: ["Thai", "Ramen"],
    notes: "Window seat",
  });
  expect(savedProfile.status).toBe(200);

  const settingsAfterProfile = await postJson("/api/settings/me", { session: bea.session });
  expect(settingsAfterProfile.data).toMatchObject({
    preferredName: "Bea Dining",
    displayName: "Bea Dining",
  });

  // Updating preferredName via /api/settings/save preserves existing Profiling fields
  const updatedViaSettings = await postJson("/api/settings/save", {
    session: bea.session,
    statusUpdatesEnabled: true,
    remindersEnabled: false,
    preferredName: "Bea Updated",
  });
  expect(updatedViaSettings.status).toBe(200);
  expect(updatedViaSettings.data).toEqual({
    saved: true,
    statusUpdatesEnabled: true,
    remindersEnabled: false,
    preferredName: "Bea Updated",
  });

  const profilePreserved = await postJson("/api/profiles/me", { session: bea.session });
  expect(profilePreserved.status).toBe(200);
  expect(profilePreserved.data).toEqual({
    email: "bea@mit.edu",
    accountName: "Bea",
    displayName: "Bea Updated",
    preferredName: "Bea Updated",
    dietaryRestrictions: ["VEGETARIAN"],
    budgetPreferences: ["MODERATE"],
    walkPreferenceMinutes: 15,
    cuisinePreferences: ["Thai", "Ramen"],
    notes: "Window seat",
  });

  // Omitting preferredName in /api/settings/save leaves existing preferredName unchanged
  const omitName = await postJson("/api/settings/save", {
    session: bea.session,
    statusUpdatesEnabled: true,
    remindersEnabled: true,
  });
  expect(omitName.status).toBe(200);
  expect(omitName.data).toEqual({
    saved: true,
    statusUpdatesEnabled: true,
    remindersEnabled: true,
    preferredName: "Bea Updated",
  });

  // Empty string clears preferredName while preserving other profile fields
  const clearedName = await postJson("/api/settings/save", {
    session: bea.session,
    statusUpdatesEnabled: true,
    remindersEnabled: true,
    preferredName: "",
  });
  expect(clearedName.status).toBe(200);
  expect(clearedName.data).toEqual({
    saved: true,
    statusUpdatesEnabled: true,
    remindersEnabled: true,
  });

  const profileClearedName = await postJson("/api/profiles/me", { session: bea.session });
  expect(profileClearedName.data).toEqual({
    email: "bea@mit.edu",
    accountName: "Bea",
    displayName: "Bea",
    dietaryRestrictions: ["VEGETARIAN"],
    budgetPreferences: ["MODERATE"],
    walkPreferenceMinutes: 15,
    cuisinePreferences: ["Thai", "Ramen"],
    notes: "Window seat",
  });

  // Overlong preferredName is refused with INVALID_PROFILE
  const tooLong = await postJson("/api/settings/save", {
    session: bea.session,
    statusUpdatesEnabled: false,
    remindersEnabled: false,
    preferredName: "x".repeat(81),
  });
  expect(tooLong.status).toBe(400);
  expect(tooLong.data).toMatchObject({ error: "INVALID_REQUEST", code: "INVALID_PROFILE" });
});

test("/api/tables/create defaults rsvpRemindersEnabled to true and /api/tables/set-rsvp-reminders updates active tables", async () => {
  const host = await signIn("host-rsvp@mit.edu", "Host");
  const other = await signIn("other-rsvp@mit.edu", "Other");

  // Even when host has remindersEnabled = false, /api/tables/create defaults rsvpRemindersEnabled to true
  await postJson("/api/settings/save", {
    session: host.session,
    statusUpdatesEnabled: true,
    remindersEnabled: false,
  });

  const defaulted = await postJson<{ gathering: string; token: string }>("/api/tables/create", {
    session: host.session,
    ...baseDinner(),
  });
  expect(defaulted.status).toBe(200);
  const viewDefaulted = await postJson<{ rsvpRemindersEnabled: boolean }>("/api/tables/view", {
    token: defaulted.data.token,
  });
  expect(viewDefaulted.status).toBe(200);
  expect(viewDefaulted.data.rsvpRemindersEnabled).toBe(true);

  // Table created with explicit rsvpRemindersEnabled: false respects the explicit value
  const explicitFalse = await postJson<{ gathering: string; token: string }>("/api/tables/create", {
    session: host.session,
    ...baseDinner(),
    rsvpRemindersEnabled: false,
  });
  expect(explicitFalse.status).toBe(200);
  const viewExplicitFalse = await postJson<{ rsvpRemindersEnabled: boolean }>("/api/tables/view", {
    token: explicitFalse.data.token,
  });
  expect(viewExplicitFalse.data.rsvpRemindersEnabled).toBe(false);

  // Non-host cannot toggle RSVP reminders
  const nonHostToggle = await postJson("/api/tables/set-rsvp-reminders", {
    session: other.session,
    gathering: explicitFalse.data.gathering,
    rsvpRemindersEnabled: true,
  });
  expect(nonHostToggle.status).toBe(404);

  // Host can toggle RSVP reminders on OPEN table
  const hostToggle = await postJson("/api/tables/set-rsvp-reminders", {
    session: host.session,
    gathering: explicitFalse.data.gathering,
    rsvpRemindersEnabled: true,
  });
  expect(hostToggle.status).toBe(200);
  expect(hostToggle.data).toEqual({ saved: true, rsvpRemindersEnabled: true });

  const viewAfterToggle = await postJson<{ rsvpRemindersEnabled: boolean }>("/api/tables/view", {
    token: explicitFalse.data.token,
  });
  expect(viewAfterToggle.data.rsvpRemindersEnabled).toBe(true);

  // Host can toggle on CONFIRMED table, but NOT on BOOKED table
  expect(
    (
      await postJson("/gatherings/confirm", {
        session: host.session,
        gathering: explicitFalse.data.gathering,
      })
    ).status,
  ).toBe(200);
  const confirmedToggle = await postJson("/api/tables/set-rsvp-reminders", {
    session: host.session,
    gathering: explicitFalse.data.gathering,
    rsvpRemindersEnabled: false,
  });
  expect(confirmedToggle.status).toBe(200);
  expect(confirmedToggle.data).toEqual({ saved: true, rsvpRemindersEnabled: false });

  expect(
    (
      await postJson("/gatherings/book", {
        session: host.session,
        gathering: explicitFalse.data.gathering,
        venue: "Tatte",
      })
    ).status,
  ).toBe(200);
  const bookedToggle = await postJson("/api/tables/set-rsvp-reminders", {
    session: host.session,
    gathering: explicitFalse.data.gathering,
    rsvpRemindersEnabled: true,
  });
  expect(bookedToggle.status).toBe(409);
  expect(bookedToggle.data).toMatchObject({ error: "CONFLICT", code: "CANNOT_SET_RSVP_REMINDERS" });
});

test("notification reactions gate CONFIRMED, BOOKED, CANCELLED, and PROMOTED emails on statusUpdatesEnabled", async () => {
  const host = await signIn("host-notif@mit.edu", "Host");
  const guestEnabled = await signIn("guest-on@mit.edu", "Guest On");
  const guestDisabled = await signIn("guest-off@mit.edu", "Guest Off");

  // Disable status updates for host and guestDisabled; leave guestEnabled at default (true)
  await postJson("/api/settings/save", {
    session: host.session,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
  });
  await postJson("/api/settings/save", {
    session: guestDisabled.session,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
  });

  const created = await postJson<{ gathering: string; token: string }>("/api/tables/create", {
    session: host.session,
    ...baseDinner(),
    capacity: 2,
  });
  expect(created.status).toBe(200);

  // Both guests accept and get seated
  await postJson("/api/tables/accept", { session: guestEnabled.session, token: created.data.token });
  await postJson("/api/tables/accept", { session: guestDisabled.session, token: created.data.token });

  // Confirm -> only guestEnabled receives CONFIRMED (host and guestDisabled are skipped)
  sentEmails.length = 0;
  expect(
    (
      await postJson("/gatherings/confirm", {
        session: host.session,
        gathering: created.data.gathering,
      })
    ).status,
  ).toBe(200);
  expect(sentEmails.map((m) => m.to.email)).toEqual(["guest-on@mit.edu"]);

  // Book -> only guestEnabled receives BOOKED
  sentEmails.length = 0;
  expect(
    (
      await postJson("/gatherings/book", {
        session: host.session,
        gathering: created.data.gathering,
        venue: "Oleana",
      })
    ).status,
  ).toBe(200);
  expect(sentEmails.map((m) => m.to.email)).toEqual(["guest-on@mit.edu"]);

  // Cancel -> only guestEnabled receives CANCELLED
  sentEmails.length = 0;
  expect(
    (
      await postJson("/gatherings/cancel", {
        session: host.session,
        gathering: created.data.gathering,
      })
    ).status,
  ).toBe(200);
  expect(sentEmails.map((m) => m.to.email)).toEqual(["guest-on@mit.edu"]);

  // Waitlist promotion: 1-seat table, guestDisabled is seated, another muted user vs enabled user on waitlist
  const promoTable = await postJson<{ gathering: string; token: string }>("/api/tables/create", {
    session: host.session,
    ...baseDinner(),
    capacity: 1,
  });
  await postJson("/api/tables/accept", { session: guestEnabled.session, token: promoTable.data.token });
  await postJson("/api/tables/accept", { session: guestDisabled.session, token: promoTable.data.token });

  // guestEnabled withdraws -> guestDisabled is promoted, but statusUpdatesEnabled is false -> 0 PROMOTED emails
  sentEmails.length = 0;
  await postJson("/api/tables/withdraw", { session: guestEnabled.session, gathering: promoTable.data.gathering });
  expect(sentEmails).toHaveLength(0);

  // Re-enable statusUpdatesEnabled for guestEnabled, put guestEnabled on waitlist behind guestDisabled, then withdraw guestDisabled -> 1 PROMOTED email
  await postJson("/api/tables/accept", { session: guestEnabled.session, token: promoTable.data.token });
  sentEmails.length = 0;
  await postJson("/api/tables/withdraw", { session: guestDisabled.session, gathering: promoTable.data.gathering });
  expect(sentEmails.map((m) => m.to.email)).toEqual(["guest-on@mit.edu"]);
});
