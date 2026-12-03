import { beforeEach, expect, test } from "bun:test";
import { assembleApplication } from "../src/assembly.ts";
import { sweepCutoffs } from "../src/cutoffs.ts";
import type { EmailClient, EmailMessage } from "../src/email/brevo.ts";
import { testDatabase } from "./support/mongo.ts";

// a fixed clock: `at(h)` is h hours after noon on Dec 1
const at = (hours: number) => new Date(Date.UTC(2026, 11, 1, 12 + hours));
// a dinner whose RSVPs close at hour 4 and which runs from hour 6 to hour 8
const dinner = { host: "noah", title: "Break dinner", area: "Kendall Square", cutoffTime: at(4), startTime: at(6), endTime: at(8), now: at(0) };

let app: ReturnType<typeof assembleApplication>;
beforeEach(async () => {
  app = assembleApplication({ database: await testDatabase() });
});

/** Returns a new gathering with a pool of 2 guest spots, made at hour 0. */
async function table(input: Partial<typeof dinner> & { confirmedVenue?: string } = {}) {
  const result = await app.concepts.Hosting.create({ ...dinner, ...input });
  if ("error" in result) throw new Error(result.error);
  await app.concepts.Reserving.openPool({ resource: result.gathering, capacity: 2 });
  return result.gathering;
}

/** Returns the status of a gathering and whether its pool is locked. */
async function state(gathering: string) {
  const [details] = await app.concepts.Hosting._getDetails({ gathering });
  const pools = await app.concepts.Reserving._getAvailability({ resource: gathering });
  return { status: details.status, locked: pools.at(0)?.locked };
}

test("nothing changes before the cutoff", async () => {
  const gathering = await table();
  await sweepCutoffs(app, at(3));
  expect(await state(gathering)).toEqual({ status: "OPEN", locked: false });
});

test("an unconfirmed table closes after its cutoff, which frees the host's place", async () => {
  const gathering = await table();
  await table();
  await table();
  expect(await app.concepts.Hosting.create(dinner)).toMatchObject({ error: "HOST_LIMIT_REACHED" });

  // at the cutoff itself the host can still confirm, so nothing happens yet
  await sweepCutoffs(app, at(4));
  expect(await state(gathering)).toEqual({ status: "OPEN", locked: false });
  await sweepCutoffs(app, at(5));
  expect(await state(gathering)).toEqual({ status: "CLOSED", locked: true });
  expect(await app.concepts.Hosting.create({ ...dinner, cutoffTime: at(7), startTime: at(8), endTime: at(9), now: at(5) })).toHaveProperty("gathering");
});

test("a confirmed table keeps its status at the cutoff, and its seats freeze", async () => {
  const gathering = await table();
  await app.concepts.Hosting.confirm({ gathering, host: "noah", now: at(1) });
  const seat = await app.concepts.Reserving.claim({ resource: gathering, user: "ana" });
  if ("error" in seat) throw new Error(seat.error);

  await sweepCutoffs(app, at(4));
  expect(await state(gathering)).toEqual({ status: "CONFIRMED", locked: true });
  // the headcount no longer changes in either direction
  expect(await app.concepts.Reserving.cancel({ reservation: seat.reservation! })).toMatchObject({ error: "CANNOT_CANCEL" });
  expect(await app.concepts.Reserving.claim({ resource: gathering, user: "ben" })).toMatchObject({ error: "POOL_CLOSED" });
});

test("a table booked before its cutoff freezes at the cutoff too", async () => {
  const gathering = await table({ confirmedVenue: "Oleana" });
  await app.concepts.Hosting.confirm({ gathering, host: "noah", now: at(1) });
  await app.concepts.Hosting.markBooked({ gathering, host: "noah" });
  await sweepCutoffs(app, at(3));
  expect(await state(gathering)).toEqual({ status: "BOOKED", locked: false });
  await sweepCutoffs(app, at(4));
  expect(await state(gathering)).toEqual({ status: "BOOKED", locked: true });
});

test("confirmed and booked tables close when they end", async () => {
  const confirmed = await table();
  const booked = await table({ confirmedVenue: "Oleana" });
  for (const gathering of [confirmed, booked]) await app.concepts.Hosting.confirm({ gathering, host: "noah", now: at(1) });
  await app.concepts.Hosting.markBooked({ gathering: booked, host: "noah" });

  await sweepCutoffs(app, at(7));
  expect(await state(confirmed)).toEqual({ status: "CONFIRMED", locked: true });
  await sweepCutoffs(app, at(8));
  expect(await state(confirmed)).toEqual({ status: "CLOSED", locked: true });
  expect(await state(booked)).toEqual({ status: "CLOSED", locked: true });
});

test("a sweep after a long gap catches up in one pass, and a second sweep changes nothing", async () => {
  const unconfirmed = await table();
  const confirmed = await table();
  await app.concepts.Hosting.confirm({ gathering: confirmed, host: "noah", now: at(1) });

  await sweepCutoffs(app, at(100));
  const after = [await state(unconfirmed), await state(confirmed)];
  expect(after).toEqual([{ status: "CLOSED", locked: true }, { status: "CLOSED", locked: true }]);
  await sweepCutoffs(app, at(100));
  expect([await state(unconfirmed), await state(confirmed)]).toEqual(after);
});

test("a table with no pool does not stop the rest of the sweep", async () => {
  // made without a pool, which the create endpoint never does
  const broken = await app.concepts.Hosting.create({ ...dinner, cutoffTime: at(3) });
  if ("error" in broken) throw new Error(broken.error);
  const gathering = await table();

  await sweepCutoffs(app, at(5));
  expect(await state(broken.gathering)).toEqual({ status: "CLOSED", locked: undefined });
  expect(await state(gathering)).toEqual({ status: "CLOSED", locked: true });
});

test("sweepCutoffs emails seated guests EXPIRED on expireUnconfirmed and sends zero emails on closeEnded", async () => {
  const sentEmails: EmailMessage[] = [];
  const emailClient: EmailClient = {
    async sendEmail(message) {
      sentEmails.push(message);
      return "SENT";
    },
  };
  const emailApp = assembleApplication({
    database: await testDatabase(),
    emailClient,
    publicOrigin: "https://seat.mit.edu",
  });

  const auth = await emailApp.concepts.Authenticating.authenticate({
    externalId: "ana-ext",
    email: "ana@mit.edu",
    name: "Ana",
    affiliation: "student",
  });
  if ("error" in auth) throw new Error(auth.error);

  const openRes = await emailApp.concepts.Hosting.create(dinner);
  if ("error" in openRes) throw new Error(openRes.error);
  await emailApp.concepts.Reserving.openPool({ resource: openRes.gathering, capacity: 2 });
  await emailApp.concepts.Reserving.claim({ resource: openRes.gathering, user: auth.user });

  const confirmedRes = await emailApp.concepts.Hosting.create({
    ...dinner,
    startTime: at(36),
    endTime: at(38),
  });
  if ("error" in confirmedRes) throw new Error(confirmedRes.error);
  await emailApp.concepts.Reserving.openPool({ resource: confirmedRes.gathering, capacity: 2 });
  await emailApp.concepts.Reserving.claim({ resource: confirmedRes.gathering, user: auth.user });
  await emailApp.concepts.Hosting.confirm({ gathering: confirmedRes.gathering, host: "noah", now: at(1) });

  // Clear the confirmation email from Hosting.confirm before testing sweepCutoffs
  sentEmails.length = 0;

  // At hour 5, openRes expires (sends EXPIRED email), confirmedRes locks without emailing
  await sweepCutoffs(emailApp, at(5));
  expect(sentEmails).toHaveLength(1);
  expect(sentEmails[0].to.email).toBe("ana@mit.edu");
  expect(sentEmails[0].subject).toContain("Expired:");
  expect(sentEmails[0].attachments?.[0]?.content).toContain("STATUS:CANCELLED");

  sentEmails.length = 0;

  // At hour 38, confirmedRes closes via closeEnded -> sends ZERO emails
  await sweepCutoffs(emailApp, at(38));
  expect(sentEmails).toHaveLength(0);
});

test("sweepCutoffs sends 24h deadline and event reminders once per recipient and skips already-RSVP'd guests", async () => {
  const sentEmails: EmailMessage[] = [];
  const emailClient: EmailClient = {
    async sendEmail(message) {
      sentEmails.push(message);
      return "SENT";
    },
  };
  const emailApp = assembleApplication({
    database: await testDatabase(),
    emailClient,
    publicOrigin: "https://seat.mit.edu",
  });

  const makeUser = async (externalId: string, email: string, name: string) => {
    const auth = await emailApp.concepts.Authenticating.authenticate({
      externalId,
      email,
      name,
      affiliation: "student",
    });
    if ("error" in auth) throw new Error(auth.error);
    return auth.user;
  };

  const host = await makeUser("host-r", "host@mit.edu", "Host");
  const seatedGuest = await makeUser("seated-r", "seated@mit.edu", "Seated");
  const waitlistedGuest = await makeUser("wait-r", "wait@mit.edu", "Waitlisted");

  // Schedule: cutoff at hour 48, event from hour 72 to hour 74.
  const created = await emailApp.concepts.Hosting.create({
    host,
    title: "Finals Ramen",
    area: "Central Square",
    confirmedVenue: "Tsurumen",
    cutoffTime: at(48),
    startTime: at(72),
    endTime: at(74),
    now: at(0),
  });
  if ("error" in created) throw new Error(created.error);
  const gathering = created.gathering;
  await emailApp.concepts.Reserving.openPool({ resource: gathering, capacity: 1 });
  const link = await emailApp.concepts.Linking.createLink({
    target: gathering,
    creator: host,
    now: at(0),
  });

  // Send email invites to seatedGuest, waitlistedGuest, and unreservedGuest.
  await emailApp.concepts.Notifying.sendInviteBatch({
    scope: gathering,
    sender: host,
    senderName: "Host",
    eventTitle: "Finals Ramen",
    area: "Central Square",
    confirmedVenue: "Tsurumen",
    startTime: at(72),
    endTime: at(74),
    cutoffTime: at(48),
    invitePath: `/invite/${link.token}`,
    recipients: [
      { name: "Seated", email: "seated@mit.edu" },
      { name: "Waitlisted", email: "wait@mit.edu" },
      { name: "Pending Friend", email: "pending@mit.edu" },
    ],
    now: at(1),
  });
  await emailApp.concepts.Reserving.claim({ resource: gathering, user: seatedGuest });
  await emailApp.concepts.Reserving.claim({ resource: gathering, user: waitlistedGuest });

  sentEmails.length = 0;

  // At hour 20 (>24h before cutoff at 48), no reminders should be sent.
  await sweepCutoffs(emailApp, at(20));
  expect(sentEmails).toHaveLength(0);

  // At hour 24 (exactly 24h before cutoff at 48):
  // - Host receives HOST_CONFIRM_REMINDER
  // - Only pending@mit.edu receives RSVP_REMINDER (seated@mit.edu & wait@mit.edu already RSVP'd)
  await sweepCutoffs(emailApp, at(24));
  expect(sentEmails).toHaveLength(2);
  expect(sentEmails.map((m) => [m.to.email, m.subject])).toEqual([
    ["host@mit.edu", "Reminder: Confirm before RSVPs close: Finals Ramen"],
    ["pending@mit.edu", "Reminder: RSVP closes soon: Finals Ramen"],
  ]);

  // Running another sweep at hour 25 does not duplicate reminders.
  sentEmails.length = 0;
  await sweepCutoffs(emailApp, at(25));
  expect(sentEmails).toHaveLength(0);

  // Host confirms the table, then sweeps at hour 48 (24h before startTime at 72):
  // - Host receives HOST_BOOK_REMINDER
  // - Seated guest receives EVENT_REMINDER
  await emailApp.concepts.Hosting.confirm({ gathering, host, now: at(26) });
  sentEmails.length = 0;
  await sweepCutoffs(emailApp, at(48));
  expect(sentEmails).toHaveLength(2);
  expect(sentEmails.map((m) => [m.to.email, m.subject])).toEqual([
    ["host@mit.edu", "Reminder: Book your table: Finals Ramen"],
    ["seated@mit.edu", "Reminder: Tomorrow: Finals Ramen"],
  ]);

  // Re-sweeping at hour 49 does not duplicate HOST_BOOK_REMINDER or EVENT_REMINDER.
  sentEmails.length = 0;
  await sweepCutoffs(emailApp, at(49));
  expect(sentEmails).toHaveLength(0);

  // If the table is marked BOOKED before the 24h window and swept, host receives EVENT_REMINDER.
  const bookedCreated = await emailApp.concepts.Hosting.create({
    host,
    title: "Booked Brunch",
    area: "Kendall Square",
    confirmedVenue: "Tatte",
    cutoffTime: at(2),
    startTime: at(30),
    endTime: at(32),
    now: at(0),
  });
  if ("error" in bookedCreated) throw new Error(bookedCreated.error);
  await emailApp.concepts.Reserving.openPool({ resource: bookedCreated.gathering, capacity: 2 });
  await emailApp.concepts.Reserving.claim({ resource: bookedCreated.gathering, user: seatedGuest });
  await emailApp.concepts.Hosting.confirm({ gathering: bookedCreated.gathering, host, now: at(1) });
  await emailApp.concepts.Hosting.markBooked({ gathering: bookedCreated.gathering, host });

  sentEmails.length = 0;
  await sweepCutoffs(emailApp, at(6));
  expect(sentEmails).toHaveLength(2);
  expect(sentEmails.map((m) => [m.to.email, m.subject])).toEqual([
    ["host@mit.edu", "Reminder: Tomorrow: Booked Brunch"],
    ["seated@mit.edu", "Reminder: Tomorrow: Booked Brunch"],
  ]);
});

test("sweepCutoffs respects rsvpRemindersEnabled: false on gatherings and Setting reminder/status-update preferences", async () => {
  const sentEmails: EmailMessage[] = [];
  const emailClient: EmailClient = {
    async sendEmail(message) {
      sentEmails.push(message);
      return "SENT";
    },
  };
  const emailApp = assembleApplication({
    database: await testDatabase(),
    emailClient,
    publicOrigin: "https://seat.mit.edu",
  });

  const makeUser = async (externalId: string, email: string, name: string) => {
    const auth = await emailApp.concepts.Authenticating.authenticate({
      externalId,
      email,
      name,
      affiliation: "student",
    });
    if ("error" in auth) throw new Error(auth.error);
    return auth.user;
  };

  const host = await makeUser("host-s", "host-s@mit.edu", "Host");
  const registeredInvited = await makeUser("invited-s", "invited-s@mit.edu", "Invited");
  const guestMutedStatus = await makeUser("guest-status", "guest-status@mit.edu", "MutedStatus");
  const guestMutedReminders = await makeUser("guest-rem", "guest-rem@mit.edu", "MutedRem");

  // Disable reminders for host and registeredInvited, and disable status updates for guestMutedStatus.
  await emailApp.concepts.Setting.setSettings({
    user: host,
    statusUpdatesEnabled: true,
    remindersEnabled: false,
    defaultRsvpRemindersEnabled: true,
  });
  await emailApp.concepts.Setting.setSettings({
    user: registeredInvited,
    statusUpdatesEnabled: true,
    remindersEnabled: false,
    defaultRsvpRemindersEnabled: true,
  });
  await emailApp.concepts.Setting.setSettings({
    user: guestMutedStatus,
    statusUpdatesEnabled: false,
    remindersEnabled: true,
    defaultRsvpRemindersEnabled: true,
  });
  await emailApp.concepts.Setting.setSettings({
    user: guestMutedReminders,
    statusUpdatesEnabled: true,
    remindersEnabled: false,
    defaultRsvpRemindersEnabled: true,
  });

  // 1. Gathering with rsvpRemindersEnabled: false sends no RSVP_REMINDER even to unregistered emails.
  const disabledRsvp = await emailApp.concepts.Hosting.create({
    host,
    title: "No RSVP Reminders",
    area: "Kendall Square",
    cutoffTime: at(48),
    startTime: at(72),
    endTime: at(74),
    rsvpRemindersEnabled: false,
    now: at(0),
  });
  if ("error" in disabledRsvp) throw new Error(disabledRsvp.error);
  await emailApp.concepts.Reserving.openPool({ resource: disabledRsvp.gathering, capacity: 3 });
  const link1 = await emailApp.concepts.Linking.createLink({ target: disabledRsvp.gathering, creator: host, now: at(0) });
  await emailApp.concepts.Notifying.sendInviteBatch({
    scope: disabledRsvp.gathering,
    sender: host,
    senderName: "Host",
    eventTitle: "No RSVP Reminders",
    area: "Kendall Square",
    startTime: at(72),
    endTime: at(74),
    cutoffTime: at(48),
    invitePath: `/invite/${link1.token}`,
    recipients: [{ name: "Unregistered", email: "unreg@mit.edu" }],
    now: at(1),
  });

  // 2. Gathering with rsvpRemindersEnabled: true skips registeredInvited (remindersEnabled: false)
  //    but sends RSVP_REMINDER to unregistered email. Host gets no HOST_CONFIRM_REMINDER (remindersEnabled: false).
  const enabledRsvp = await emailApp.concepts.Hosting.create({
    host,
    title: "Selective RSVP Reminders",
    area: "Central Square",
    cutoffTime: at(48),
    startTime: at(72),
    endTime: at(74),
    rsvpRemindersEnabled: true,
    now: at(0),
  });
  if ("error" in enabledRsvp) throw new Error(enabledRsvp.error);
  await emailApp.concepts.Reserving.openPool({ resource: enabledRsvp.gathering, capacity: 3 });
  const link2 = await emailApp.concepts.Linking.createLink({ target: enabledRsvp.gathering, creator: host, now: at(0) });
  await emailApp.concepts.Notifying.sendInviteBatch({
    scope: enabledRsvp.gathering,
    sender: host,
    senderName: "Host",
    eventTitle: "Selective RSVP Reminders",
    area: "Central Square",
    startTime: at(72),
    endTime: at(74),
    cutoffTime: at(48),
    invitePath: `/invite/${link2.token}`,
    recipients: [
      { name: "Invited", email: "invited-s@mit.edu" },
      { name: "Unregistered", email: "unreg2@mit.edu" },
    ],
    now: at(1),
  });

  sentEmails.length = 0;
  await sweepCutoffs(emailApp, at(24));
  expect(sentEmails.map((m) => [m.to.email, m.subject])).toEqual([
    ["unreg2@mit.edu", "Reminder: RSVP closes soon: Selective RSVP Reminders"],
  ]);

  // 3. Confirmed gathering at 24h before startTime: guestMutedStatus receives EVENT_REMINDER (remindersEnabled: true),
  //    while guestMutedReminders and host (remindersEnabled: false) receive nothing.
  await emailApp.concepts.Reserving.claim({ resource: enabledRsvp.gathering, user: guestMutedStatus });
  await emailApp.concepts.Reserving.claim({ resource: enabledRsvp.gathering, user: guestMutedReminders });
  await emailApp.concepts.Hosting.confirm({ gathering: enabledRsvp.gathering, host, now: at(25) });

  sentEmails.length = 0;
  await sweepCutoffs(emailApp, at(48));
  expect(sentEmails.map((m) => [m.to.email, m.subject])).toEqual([
    ["guest-status@mit.edu", "Reminder: Tomorrow: Selective RSVP Reminders"],
  ]);

  // 4. Unconfirmed gathering expiring after cutoff: guestMutedStatus (statusUpdatesEnabled: false) gets no EXPIRED email,
  //    while host (statusUpdatesEnabled: true) gets EXPIRED email.
  await emailApp.concepts.Reserving.claim({ resource: disabledRsvp.gathering, user: guestMutedStatus });
  sentEmails.length = 0;
  await sweepCutoffs(emailApp, at(49));
  expect(sentEmails.map((m) => [m.to.email, m.subject])).toEqual([
    ["host-s@mit.edu", "Expired: No RSVP Reminders"],
  ]);
});
