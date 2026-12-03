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

test("/api/settings/me and /api/settings/save default to true, persist updates, and validate flags", async () => {
  const bea = await signIn("bea@mit.edu", "Bea");

  // Unauthenticated calls are rejected
  expect((await postJson("/api/settings/me", { session: "bad" })).status).toBe(401);
  expect(
    (
      await postJson("/api/settings/save", {
        session: "bad",
        statusUpdatesEnabled: false,
        remindersEnabled: false,
        defaultRsvpRemindersEnabled: false,
      })
    ).status,
  ).toBe(401);

  // Initial read returns all-true defaults
  const initial = await postJson("/api/settings/me", { session: bea.session });
  expect(initial.status).toBe(200);
  expect(initial.data).toEqual({
    statusUpdatesEnabled: true,
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: true,
  });

  // Save updated preferences
  const saved = await postJson("/api/settings/save", {
    session: bea.session,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: false,
  });
  expect(saved.status).toBe(200);
  expect(saved.data).toEqual({
    saved: true,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: false,
  });

  // Subsequent read returns saved values
  const afterSave = await postJson("/api/settings/me", { session: bea.session });
  expect(afterSave.status).toBe(200);
  expect(afterSave.data).toEqual({
    statusUpdatesEnabled: false,
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: false,
  });

  // Non-boolean values are refused with INVALID_SETTINGS without overwriting stored settings
  const invalid = await postJson("/api/settings/save", {
    session: bea.session,
    statusUpdatesEnabled: "nope",
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: true,
  });
  expect(invalid.status).toBe(400);
  expect(invalid.data).toMatchObject({ error: "INVALID_REQUEST", code: "INVALID_SETTINGS" });

  const unchanged = await postJson("/api/settings/me", { session: bea.session });
  expect(unchanged.data).toEqual({
    statusUpdatesEnabled: false,
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: false,
  });
});

test("/api/tables/create inherits defaultRsvpRemindersEnabled and /api/tables/set-rsvp-reminders updates active tables", async () => {
  const host = await signIn("host-rsvp@mit.edu", "Host");
  const other = await signIn("other-rsvp@mit.edu", "Other");

  // Save host defaultRsvpRemindersEnabled = false
  await postJson("/api/settings/save", {
    session: host.session,
    statusUpdatesEnabled: true,
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: false,
  });

  // Table created without explicit rsvpRemindersEnabled inherits false
  const inherited = await postJson<{ gathering: string; token: string }>("/api/tables/create", {
    session: host.session,
    ...baseDinner(),
  });
  expect(inherited.status).toBe(200);
  const viewInherited = await postJson<{ rsvpRemindersEnabled: boolean }>("/api/tables/view", {
    token: inherited.data.token,
  });
  expect(viewInherited.status).toBe(200);
  expect(viewInherited.data.rsvpRemindersEnabled).toBe(false);

  // Table created with explicit rsvpRemindersEnabled: true overrides host default
  const overridden = await postJson<{ gathering: string; token: string }>("/api/tables/create", {
    session: host.session,
    ...baseDinner(),
    rsvpRemindersEnabled: true,
  });
  expect(overridden.status).toBe(200);
  const viewOverridden = await postJson<{ rsvpRemindersEnabled: boolean }>("/api/tables/view", {
    token: overridden.data.token,
  });
  expect(viewOverridden.data.rsvpRemindersEnabled).toBe(true);

  // Changing host default back to true does not retroactively alter the existing inherited table
  await postJson("/api/settings/save", {
    session: host.session,
    statusUpdatesEnabled: true,
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: true,
  });
  const viewStillFalse = await postJson<{ rsvpRemindersEnabled: boolean }>("/api/tables/view", {
    token: inherited.data.token,
  });
  expect(viewStillFalse.data.rsvpRemindersEnabled).toBe(false);

  // Non-host cannot toggle RSVP reminders
  const nonHostToggle = await postJson("/api/tables/set-rsvp-reminders", {
    session: other.session,
    gathering: inherited.data.gathering,
    rsvpRemindersEnabled: true,
  });
  expect(nonHostToggle.status).toBe(404);

  // Host can toggle RSVP reminders on OPEN table
  const hostToggle = await postJson("/api/tables/set-rsvp-reminders", {
    session: host.session,
    gathering: inherited.data.gathering,
    rsvpRemindersEnabled: true,
  });
  expect(hostToggle.status).toBe(200);
  expect(hostToggle.data).toEqual({ saved: true, rsvpRemindersEnabled: true });

  const viewAfterToggle = await postJson<{ rsvpRemindersEnabled: boolean }>("/api/tables/view", {
    token: inherited.data.token,
  });
  expect(viewAfterToggle.data.rsvpRemindersEnabled).toBe(true);

  // Host can toggle on CONFIRMED table, but NOT on BOOKED table
  expect(
    (
      await postJson("/gatherings/confirm", {
        session: host.session,
        gathering: inherited.data.gathering,
      })
    ).status,
  ).toBe(200);
  const confirmedToggle = await postJson("/api/tables/set-rsvp-reminders", {
    session: host.session,
    gathering: inherited.data.gathering,
    rsvpRemindersEnabled: false,
  });
  expect(confirmedToggle.status).toBe(200);
  expect(confirmedToggle.data).toEqual({ saved: true, rsvpRemindersEnabled: false });

  expect(
    (
      await postJson("/gatherings/book", {
        session: host.session,
        gathering: inherited.data.gathering,
        venue: "Tatte",
      })
    ).status,
  ).toBe(200);
  const bookedToggle = await postJson("/api/tables/set-rsvp-reminders", {
    session: host.session,
    gathering: inherited.data.gathering,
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
    defaultRsvpRemindersEnabled: true,
  });
  await postJson("/api/settings/save", {
    session: guestDisabled.session,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: true,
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
