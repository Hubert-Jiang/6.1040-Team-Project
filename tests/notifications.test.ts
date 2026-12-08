import { createGateway } from "@mit-sdg/sync-engine/boundary";
import { createHttpHandler } from "@mit-sdg/sync-engine-http/handler";
import { beforeEach, expect, test } from "bun:test";
import { assembleApplication } from "../src/assembly.ts";
import {
  createBrevoEmailClient,
  isTestAccountEmail,
  type EmailClient,
  type EmailMessage,
} from "../src/email/brevo.ts";
import { appHttpPolicy } from "../src/http-policy.ts";
import { testDatabase } from "./support/mongo.ts";

let sentEmails: EmailMessage[];
let shouldFailEmail: boolean;
let petrockUsers: Map<string, { externalId: string; email: string; name: string; affiliation: string }>;
let app: ReturnType<typeof assembleApplication>;
let handler: ReturnType<typeof createHttpHandler>;

const mockEmailClient: EmailClient = {
  async sendEmail(message) {
    if (shouldFailEmail) {
      throw new Error("Simulated Brevo failure");
    }
    sentEmails.push(message);
    return "SENT";
  },
};

const mockPetrock = {
  async exchangeCode(code: string) {
    const user = petrockUsers.get(code);
    if (!user) throw new Error(`Unknown test code: ${code}`);
    return user;
  },
};

async function post(path: string, body: Record<string, unknown>) {
  const response = await handler(
    new Request(`http://127.0.0.1${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

async function createUserSession(externalId: string, email: string, name: string) {
  const code = `code-${externalId}`;
  petrockUsers.set(code, { externalId, email, name, affiliation: "student" });
  const start = await post("/auth/petrock/start", {});
  expect(start.status).toBe(200);
  const state = new URL(start.body.authorizationUrl as string).searchParams.get("state")!;
  const callback = await post("/auth/petrock/callback", { code, state });
  expect(callback.status).toBe(200);
  return { user: callback.body.user as string, session: callback.body.session as string };
}

function futureTimes() {
  const now = Date.now();
  return {
    cutoffTime: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
    startTime: new Date(now + 4 * 60 * 60 * 1000).toISOString(),
    endTime: new Date(now + 6 * 60 * 60 * 1000).toISOString(),
  };
}

async function createTable(
  session: string,
  overrides: Record<string, unknown> = {},
): Promise<{ gathering: string; link: string; token: string }> {
  const { cutoffTime, startTime, endTime } = futureTimes();
  const res = await post("/api/tables/create", {
    session,
    title: "Thai Dinner",
    area: "Central Square",
    startTime,
    endTime,
    cutoffTime,
    capacity: 2,
    details: "Meet outside the T station.",
    ...overrides,
  });
  expect(res.status).toBe(200);
  return res.body as { gathering: string; link: string; token: string };
}

beforeEach(async () => {
  sentEmails = [];
  shouldFailEmail = false;
  petrockUsers = new Map();
  app = assembleApplication({
    database: await testDatabase(),
    petrock: mockPetrock,
    emailClient: mockEmailClient,
    publicOrigin: "https://seat.mit.edu",
  });
  const gateway = createGateway({ application: app });
  handler = createHttpHandler({ application: app, gateway, policy: appHttpPolicy });
});

test("/api/links/send-invites sends personalized emails with ICS and Google Calendar links", async () => {
  const host = await createUserSession("host-1", "host@mit.edu", "Maya Chen");
  await post("/api/profiles/save", { session: host.session, preferredName: "Maya C." });
  const { gathering, token } = await createTable(host.session);

  const res = await post("/api/links/send-invites", {
    session: host.session,
    gathering,
    token,
    recipients: [
      { name: "Ada Lovelace", email: "ada@mit.edu" },
      { name: "Ben Bitdiddle", email: "ben@mit.edu" },
      { name: "Ada Duplicate", email: "ADA@mit.edu" },
    ],
    note: "Hope you can join!",
  });

  expect(res.status).toBe(200);
  expect(res.body).toEqual({ sentCount: 2 });
  expect(sentEmails).toHaveLength(2);

  const [adaMail, benMail] = sentEmails;
  expect(adaMail.to).toEqual({ email: "ada@mit.edu", name: "Ada Lovelace" });
  expect(adaMail.subject).toBe("Maya C. invited you to Thai Dinner");
  expect(adaMail.textContent).toContain("Hi Ada Lovelace,");
  expect(adaMail.textContent).toContain("Maya C. invited you to \"Thai Dinner\".");
  expect(adaMail.textContent).toContain("Hope you can join!");
  expect(adaMail.textContent).toContain(`https://seat.mit.edu/invite/${token}`);
  expect(adaMail.textContent).toContain("https://calendar.google.com/calendar/render?");
  expect(adaMail.attachments).toHaveLength(1);
  expect(adaMail.attachments?.[0]?.name).toBe("invite.ics");
  expect(adaMail.attachments?.[0]?.content).toContain("STATUS:CONFIRMED");
  expect(adaMail.attachments?.[0]?.content).toContain("METHOD:REQUEST");
  expect(adaMail.attachments?.[0]?.content).toMatch(/DTSTART:\d{8}T\d{6}Z/);

  expect(benMail.to).toEqual({ email: "ben@mit.edu", name: "Ben Bitdiddle" });
  expect(benMail.textContent).toContain("Hi Ben Bitdiddle,");
});

test("/api/links/send-invites works when note is omitted", async () => {
  const host = await createUserSession("host-2", "host2@mit.edu", "Noah");
  const { gathering, token } = await createTable(host.session);

  const res = await post("/api/links/send-invites", {
    session: host.session,
    gathering,
    token,
    recipients: [{ name: "Ada", email: "ada@mit.edu" }],
  });

  expect(res.status).toBe(200);
  expect(res.body).toEqual({ sentCount: 1 });
  expect(sentEmails).toHaveLength(1);
});

test("/api/links/send-invites enforces validation, host auth, table status, token scope, and delivery failure", async () => {
  const host = await createUserSession("host-3", "host3@mit.edu", "Host");
  const other = await createUserSession("other-3", "other3@mit.edu", "Other");
  const tableA = await createTable(host.session);
  const tableB = await createTable(host.session, { title: "Other Dinner" });

  // Invalid inputs -> INVALID_REQUEST
  const badRecipients = await post("/api/links/send-invites", {
    session: host.session,
    gathering: tableA.gathering,
    token: tableA.token,
    recipients: [{ name: "Bad", email: "not-an-email" }],
  });
  expect(badRecipients.status).toBe(400);
  expect(badRecipients.body).toMatchObject({ error: "INVALID_REQUEST" });

  const nonMitRecipient = await post("/api/links/send-invites", {
    session: host.session,
    gathering: tableA.gathering,
    token: tableA.token,
    recipients: [{ name: "Outside", email: "outside@gmail.com" }],
  });
  expect(nonMitRecipient.status).toBe(400);
  expect(nonMitRecipient.body).toMatchObject({ error: "INVALID_REQUEST" });

  // Non-host -> NOT_FOUND
  const notHost = await post("/api/links/send-invites", {
    session: other.session,
    gathering: tableA.gathering,
    token: tableA.token,
    recipients: [{ name: "Ada", email: "ada@mit.edu" }],
  });
  expect(notHost.status).toBe(404);
  expect(notHost.body).toMatchObject({ error: "NOT_FOUND" });

  // Unknown table -> NOT_FOUND
  const noTable = await post("/api/links/send-invites", {
    session: host.session,
    gathering: "missing-gathering",
    token: tableA.token,
    recipients: [{ name: "Ada", email: "ada@mit.edu" }],
  });
  expect(noTable.status).toBe(404);
  expect(noTable.body).toMatchObject({ error: "NOT_FOUND" });

  // Wrong-table token -> NOT_FOUND
  const wrongToken = await post("/api/links/send-invites", {
    session: host.session,
    gathering: tableA.gathering,
    token: tableB.token,
    recipients: [{ name: "Ada", email: "ada@mit.edu" }],
  });
  expect(wrongToken.status).toBe(404);
  expect(wrongToken.body).toMatchObject({ error: "NOT_FOUND" });

  // Delivery failure -> CONFLICT
  shouldFailEmail = true;
  const failedSend = await post("/api/links/send-invites", {
    session: host.session,
    gathering: tableA.gathering,
    token: tableA.token,
    recipients: [{ name: "Ada", email: "ada@mit.edu" }],
  });
  expect(failedSend.status).toBe(409);
  expect(failedSend.body).toMatchObject({ error: "CONFLICT" });
  shouldFailEmail = false;

  // Booked table -> CONFLICT (TABLE_CLOSED)
  await post("/gatherings/confirm", { session: host.session, gathering: tableA.gathering });
  await post("/gatherings/book", { session: host.session, gathering: tableA.gathering, venue: "Pepper Sky" });
  const closedSend = await post("/api/links/send-invites", {
    session: host.session,
    gathering: tableA.gathering,
    token: tableA.token,
    recipients: [{ name: "Ada", email: "ada@mit.edu" }],
  });
  expect(closedSend.status).toBe(409);
  expect(closedSend.body).toMatchObject({ error: "CONFLICT" });
});

test("confirm, book, cancel, and waitlist promotion automatically notify seated/promoted guests", async () => {
  const host = await createUserSession("host-4", "host4@mit.edu", "Host");
  const guest1 = await createUserSession("guest-1", "guest1@mit.edu", "Guest One");
  const guest2 = await createUserSession("guest-2", "guest2@mit.edu", "Guest Two");
  const guest3 = await createUserSession("guest-3", "guest3@mit.edu", "Guest Three");

  const { gathering, token } = await createTable(host.session, { capacity: 1 });

  // Accepting (seated or waitlisted) sends ZERO emails
  expect((await post("/api/tables/accept", { session: guest1.session, token })).status).toBe(200);
  expect((await post("/api/tables/accept", { session: guest2.session, token })).status).toBe(200);
  expect(sentEmails).toHaveLength(0);

  // Confirming notifies both host and seated guest1 (not waitlisted guest2)
  expect((await post("/gatherings/confirm", { session: host.session, gathering })).status).toBe(200);
  expect(sentEmails).toHaveLength(2);
  expect(sentEmails.map((m) => m.to.email).sort()).toEqual(["guest1@mit.edu", "host4@mit.edu"]);
  for (const m of sentEmails) {
    expect(m.subject).toContain("Confirmed:");
    expect(m.attachments?.[0]?.content).toContain("STATUS:CONFIRMED");
  }

  sentEmails = [];

  // Seated guest1 withdraws -> waitlisted guest2 is promoted and notified
  expect((await post("/api/tables/withdraw", { session: guest1.session, gathering })).status).toBe(200);
  expect(sentEmails).toHaveLength(1);
  expect(sentEmails[0].to.email).toBe("guest2@mit.edu");
  expect(sentEmails[0].subject).toContain("waitlist");

  sentEmails = [];

  // Guest3 accepts onto waitlist, then withdraws without promoting anyone -> ZERO emails
  expect((await post("/api/tables/accept", { session: guest3.session, token })).status).toBe(200);
  expect((await post("/api/tables/withdraw", { session: guest3.session, gathering })).status).toBe(200);
  expect(sentEmails).toHaveLength(0);

  // Marking booked notifies both host and seated guest2
  expect((await post("/gatherings/book", { session: host.session, gathering, venue: "Cafe Luna" })).status).toBe(200);
  expect(sentEmails).toHaveLength(2);
  expect(sentEmails.map((m) => m.to.email).sort()).toEqual(["guest2@mit.edu", "host4@mit.edu"]);
  for (const m of sentEmails) {
    expect(m.subject).toContain("Booked:");
  }

  sentEmails = [];

  // Cancelling notifies both host and seated guest2 with STATUS:CANCELLED .ics
  expect((await post("/gatherings/cancel", { session: host.session, gathering })).status).toBe(200);
  expect(sentEmails).toHaveLength(2);
  expect(sentEmails.map((m) => m.to.email).sort()).toEqual(["guest2@mit.edu", "host4@mit.edu"]);
  for (const m of sentEmails) {
    expect(m.subject).toContain("Cancelled:");
    expect(m.attachments?.[0]?.content).toContain("STATUS:CANCELLED");
    expect(m.attachments?.[0]?.content).toContain("METHOD:CANCEL");
  }
});

test("poll edits, votes, removals, and ChooseVenue trigger zero emails", async () => {
  const host = await createUserSession("host-5", "host5@mit.edu", "Host");
  const guest = await createUserSession("guest-5", "guest5@mit.edu", "Guest");
  const { gathering, token } = await createTable(host.session);
  await post("/api/tables/accept", { session: guest.session, token });

  const add1 = await post("/api/tables/poll/add", { session: host.session, gathering, label: "Oleana" });
  expect(add1.status).toBe(200);
  const option1 = add1.body.option as string;

  const add2 = await post("/api/tables/poll/add", { session: guest.session, gathering, label: "Sarma" });
  expect(add2.status).toBe(200);
  const option2 = add2.body.option as string;

  expect((await post("/api/tables/poll/vote", { session: guest.session, gathering, option: option1 })).status).toBe(200);
  expect((await post("/api/tables/poll/unvote", { session: guest.session, gathering, option: option1 })).status).toBe(200);
  expect((await post("/api/tables/poll/remove", { session: guest.session, gathering, option: option2 })).status).toBe(200);
  expect((await post("/api/tables/poll/choose-venue", { session: host.session, gathering, option: option1 })).status).toBe(200);

  expect(sentEmails).toHaveLength(0);
});

test("isTestAccountEmail matches demo test accounts case-insensitively and ignores whitespace", () => {
  expect(isTestAccountEmail("test-student@mit.edu")).toBe(true);
  expect(isTestAccountEmail("test-guest@mit.edu")).toBe(true);
  expect(isTestAccountEmail("  TEST-STUDENT@MIT.EDU  ")).toBe(true);
  expect(isTestAccountEmail("Test-Guest@mit.edu")).toBe(true);
  expect(isTestAccountEmail("ada@mit.edu")).toBe(false);
  expect(isTestAccountEmail("test-student+alias@mit.edu")).toBe(false);
});

test("createBrevoEmailClient skips sending and does not call fetch for test accounts", async () => {
  let fetchCalls = 0;
  const mockFetch = (async () => {
    fetchCalls += 1;
    return new Response("{}", { status: 201 });
  }) as unknown as typeof globalThis.fetch;

  const client = createBrevoEmailClient({
    apiKey: "test-api-key",
    senderEmail: "seat@mit.edu",
    fetch: mockFetch,
  });

  for (const email of ["test-student@mit.edu", "test-guest@mit.edu", "  TEST-STUDENT@MIT.EDU  "]) {
    const outcome = await client.sendEmail({
      to: { email, name: "Demo User" },
      subject: "Test",
      htmlContent: "<p>Hello</p>",
      textContent: "Hello",
    });
    expect(outcome).toBe("SKIPPED");
  }
  expect(fetchCalls).toBe(0);

  const regularOutcome = await client.sendEmail({
    to: { email: "ada@mit.edu", name: "Ada" },
    subject: "Test",
    htmlContent: "<p>Hello</p>",
    textContent: "Hello",
  });
  expect(regularOutcome).toBe("SENT");
  expect(fetchCalls).toBe(1);
});

test("updating table details notifies seated guests with DETAILS_UPDATED and respects statusUpdatesEnabled", async () => {
  const host = await createUserSession("host-details", "host-details@mit.edu", "Host");
  const guestEnabled = await createUserSession("guest-details-on", "guest-on@mit.edu", "Guest On");
  const guestDisabled = await createUserSession("guest-details-off", "guest-off@mit.edu", "Guest Off");
  const { gathering, token } = await createTable(host.session);

  expect((await post("/api/tables/accept", { session: guestEnabled.session, token })).status).toBe(200);
  expect((await post("/api/tables/accept", { session: guestDisabled.session, token })).status).toBe(200);

  // guestEnabled has no Setting row (defaults to true); guestDisabled opts out of status updates
  expect(
    (
      await post("/api/settings/save", {
        session: guestDisabled.session,
        statusUpdatesEnabled: false,
        remindersEnabled: true,
      })
    ).status,
  ).toBe(200);

  sentEmails = [];
  const { cutoffTime, startTime, endTime } = futureTimes();
  const res = await post("/api/tables/update-details", {
    session: host.session,
    gathering,
    title: "Updated Dinner Title",
    area: "Harvard Square",
    cutoffTime,
    startTime,
    endTime,
    confirmedVenue: "Alden & Harlow",
    details: "Updated notes",
  });
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ saved: true });

  expect(sentEmails).toHaveLength(1);
  expect(sentEmails[0]!.to.email).toBe("guest-on@mit.edu");
  expect(sentEmails[0]!.subject).toBe("Updated details: Updated Dinner Title");
  expect(sentEmails[0]!.textContent).toContain("Alden & Harlow (Harvard Square)");
  expect(sentEmails[0]!.textContent).toContain("Add to Google Calendar:");
  expect(sentEmails[0]!.attachments).toHaveLength(1);
  expect(sentEmails[0]!.attachments?.[0]?.name).toBe("seat-table.ics");
  expect(sentEmails[0]!.attachments?.[0]?.content).toContain("SUMMARY:Updated Dinner Title");
});
