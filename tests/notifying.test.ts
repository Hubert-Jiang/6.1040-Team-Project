import { afterAll, beforeAll, describe, expect, it, spyOn } from "bun:test";
import type { Db } from "mongodb";
import {
  EmailDeliveryFailed,
  InvalidInviteEmail,
  NotifyingConcept,
} from "../src/concepts/Notifying.ts";
import { connectDatabase } from "../src/db.ts";
import {
  createBrevoEmailClient,
  type EmailClient,
  type EmailMessage,
  type EventUpdateKind,
  readBrevoConfig,
} from "../src/email/brevo.ts";

describe("Brevo email client", () => {
  it("reads config defaults and origin fallbacks", () => {
    expect(readBrevoConfig({})).toEqual({
      apiKey: "",
      senderEmail: "",
      senderName: "Seat",
      publicAppUrl: "http://127.0.0.1:8080",
    });

    expect(
      readBrevoConfig({
        BREVO_API_KEY: "key-123",
        SENDER_EMAIL: "noreply@seat.app",
        SENDER_NAME: "Seat Team",
        PETROCK_REDIRECT_URI: "https://seat.mit.edu/auth/petrock/callback",
      }),
    ).toEqual({
      apiKey: "key-123",
      senderEmail: "noreply@seat.app",
      senderName: "Seat Team",
      publicAppUrl: "https://seat.mit.edu",
    });
  });

  it("logs once and returns SKIPPED without calling fetch when unconfigured", async () => {
    const warnSpy = spyOn(console, "warn").mockImplementation(() => {});
    let fetchCalled = false;
    const mockFetch = (async () => {
      fetchCalled = true;
      return new Response("{}", { status: 200 });
    }) as unknown as typeof globalThis.fetch;

    const client = createBrevoEmailClient({ apiKey: "", senderEmail: "", fetch: mockFetch });
    const message: EmailMessage = {
      to: { email: "alice@example.com", name: "Alice" },
      subject: "Test",
      htmlContent: "<p>Hi</p>",
      textContent: "Hi",
    };

    expect(await client.sendEmail(message)).toBe("SKIPPED");
    expect(await client.sendEmail(message)).toBe("SKIPPED");
    expect(fetchCalled).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });

  it("posts JSON with base64 attachment to Brevo and throws on non-2xx", async () => {
    const requests: Array<{ url: string; init: RequestInit }> = [];
    const okFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      requests.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify({ messageId: "msg-1" }), { status: 201 });
    }) as unknown as typeof globalThis.fetch;

    const client = createBrevoEmailClient({
      apiKey: "xkeysib-test",
      senderEmail: "host@seat.app",
      senderName: "Seat",
      fetch: okFetch,
    });

    const outcome = await client.sendEmail({
      to: { email: "bob@example.com", name: "Bob" },
      subject: "Invite",
      htmlContent: "<p>Hello Bob</p>",
      textContent: "Hello Bob",
      attachments: [{ name: "invite.ics", content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR" }],
    });

    expect(outcome).toBe("SENT");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://api.brevo.com/v3/smtp/email");
    const headers = requests[0].init.headers as Record<string, string>;
    expect(headers["api-key"]).toBe("xkeysib-test");
    const parsedBody = JSON.parse(String(requests[0].init.body));
    expect(parsedBody.sender).toEqual({ email: "host@seat.app", name: "Seat" });
    expect(parsedBody.to).toEqual([{ email: "bob@example.com", name: "Bob" }]);
    expect(parsedBody.attachment).toEqual([
      {
        name: "invite.ics",
        content: Buffer.from("BEGIN:VCALENDAR\r\nEND:VCALENDAR", "utf8").toString("base64"),
      },
    ]);

    const failFetch = (async () =>
      new Response("invalid api key", { status: 401 })) as unknown as typeof globalThis.fetch;
    const failingClient = createBrevoEmailClient({
      apiKey: "bad",
      senderEmail: "host@seat.app",
      fetch: failFetch,
    });
    await expect(
      failingClient.sendEmail({
        to: { email: "bob@example.com" },
        subject: "Invite",
        htmlContent: "<p>Hi</p>",
        textContent: "Hi",
      }),
    ).rejects.toThrow(/401/);
  });
});

describe("NotifyingConcept", () => {
  let database: Db;
  let closeDb: () => Promise<void>;

  beforeAll(async () => {
    const conn = await connectDatabase({});
    database = conn.database;
    closeDb = conn.close;
  });

  afterAll(async () => {
    await closeDb();
  });

  it("supports zero-argument construction with NotifyingConcept.length === 0", () => {
    expect(NotifyingConcept.length).toBe(0);
    const concept = new NotifyingConcept();
    expect(concept).toBeInstanceOf(NotifyingConcept);
  });

  it("rejects invalid sendInviteBatch inputs with InvalidInviteEmail before sending or writing DB", async () => {
    const sent: EmailMessage[] = [];
    const spyClient: EmailClient = {
      async sendEmail(msg) {
        sent.push(msg);
        return "SENT";
      },
    };
    const concept = new NotifyingConcept(database, "NotifyingInvalid", spyClient, "https://seat.app");

    const baseInput = {
      scope: "gath-invalid",
      sender: "user-1",
      senderName: "Alex",
      eventTitle: "Dumpling Night",
      area: "Cambridge",
      startTime: "2026-12-01T19:00:00-05:00",
      endTime: "2026-12-01T21:00:00-05:00",
      cutoffTime: "2026-12-01T12:00:00-05:00",
      invitePath: "/invite/tok-1",
      now: "2026-11-30T15:00:00Z",
    };

    await expect(concept.sendInviteBatch({ ...baseInput, recipients: [] })).rejects.toThrow(
      InvalidInviteEmail,
    );
    await expect(
      concept.sendInviteBatch({
        ...baseInput,
        recipients: Array.from({ length: 21 }, (_, i) => ({
          name: `Guest ${i}`,
          email: `g${i}@mit.edu`,
        })),
      }),
    ).rejects.toThrow(InvalidInviteEmail);
    await expect(
      concept.sendInviteBatch({
        ...baseInput,
        recipients: [{ name: "   ", email: "a@mit.edu" }],
      }),
    ).rejects.toThrow(InvalidInviteEmail);
    await expect(
      concept.sendInviteBatch({
        ...baseInput,
        recipients: [{ name: "x".repeat(81), email: "a@mit.edu" }],
      }),
    ).rejects.toThrow(InvalidInviteEmail);
    await expect(
      concept.sendInviteBatch({
        ...baseInput,
        recipients: [{ name: "Alice", email: "not-an-email" }],
      }),
    ).rejects.toThrow(InvalidInviteEmail);
    await expect(
      concept.sendInviteBatch({
        ...baseInput,
        recipients: [{ name: "Alice", email: "alice@gmail.com" }],
      }),
    ).rejects.toThrow(InvalidInviteEmail);
    await expect(
      concept.sendInviteBatch({
        ...baseInput,
        recipients: [{ name: "Alice", email: "alice@sub.mit.edu" }],
      }),
    ).rejects.toThrow(InvalidInviteEmail);
    await expect(
      concept.sendInviteBatch({
        ...baseInput,
        recipients: [{ name: "Alice", email: ".alice@mit.edu" }],
      }),
    ).rejects.toThrow(InvalidInviteEmail);
    await expect(
      concept.sendInviteBatch({
        ...baseInput,
        recipients: [{ name: "Alice", email: `${"a".repeat(250)}@mit.edu` }],
      }),
    ).rejects.toThrow(InvalidInviteEmail);
    await expect(
      concept.sendInviteBatch({
        ...baseInput,
        recipients: [{ name: "Alice", email: "alice@mit.edu" }],
        note: "n".repeat(301),
      }),
    ).rejects.toThrow(InvalidInviteEmail);

    expect(sent).toHaveLength(0);
    expect(await concept._listDeliveries({ scope: "gath-invalid" })).toEqual([]);
  });

  it("deduplicates recipients case-insensitively and sends personalized invites with UTC .ics & Google Calendar link", async () => {
    const sent: EmailMessage[] = [];
    const spyClient: EmailClient = {
      async sendEmail(msg) {
        sent.push(msg);
        return "SENT";
      },
    };
    const concept = new NotifyingConcept(database, "NotifyingBatch", spyClient, "https://seat.mit.edu");

    const result = await concept.sendInviteBatch({
      scope: "gath-1",
      sender: "host-1",
      senderName: "Maya",
      eventTitle: "Ramen Night",
      area: "Central Square",
      confirmedVenue: "Tsurumen",
      startTime: "2026-12-01T19:00:00-05:00",
      endTime: "2026-12-01T21:00:00-05:00",
      cutoffTime: "2026-12-01T15:00:00-05:00",
      details: "Casual dinner before finals",
      invitePath: "/invite/abc123",
      recipients: [
        { name: "  Alice  ", email: " Alice@MIT.edu " },
        { name: "Alice Duplicate", email: "alice@mit.edu" },
        { name: "Bob", email: "bob@mit.edu" },
      ],
      note: "  Hope you can make it!  ",
      now: "2026-11-30T15:00:00Z",
    });

    expect(result).toEqual({ sentCount: 2 });
    expect(sent).toHaveLength(2);

    expect(sent[0].to).toEqual({ email: "Alice@MIT.edu", name: "Alice" });
    expect(sent[0].subject).toBe("Maya invited you to Ramen Night");
    expect(sent[0].textContent).toContain("Hi Alice,");
    expect(sent[0].textContent).toContain("EST");
    expect(sent[0].textContent).toContain("Hope you can make it!");
    expect(sent[0].textContent).toContain("https://seat.mit.edu/invite/abc123");
    expect(sent[0].textContent).toContain("https://calendar.google.com/calendar/render?");
    expect(sent[0].htmlContent).toContain("Hi Alice,");
    expect(sent[0].attachments).toHaveLength(1);
    expect(sent[0].attachments![0].name).toBe("invite.ics");
    expect(sent[0].attachments![0].content).toContain("DTSTART:20261202T000000Z");
    expect(sent[0].attachments![0].content).toContain("STATUS:CONFIRMED");

    expect(sent[1].to).toEqual({ email: "bob@mit.edu", name: "Bob" });
    expect(sent[1].textContent).toContain("Hi Bob,");

    const rows = await concept._listDeliveries({ scope: "gath-1" });
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => [r.kind, r.recipientEmail, r.recipientName, r.status])).toEqual([
      ["INVITE", "Alice@MIT.edu", "Alice", "SENT"],
      ["INVITE", "bob@mit.edu", "Bob", "SENT"],
    ].sort((a, b) => {
      const idA = rows.find((r) => r.recipientEmail === a[1])!.delivery;
      const idB = rows.find((r) => r.recipientEmail === b[1])!.delivery;
      return idA.localeCompare(idB);
    }));
  });

  it("records attempted deliveries and FAILED row on mid-batch error and throws EmailDeliveryFailed", async () => {
    let callCount = 0;
    const flakyClient: EmailClient = {
      async sendEmail() {
        callCount += 1;
        if (callCount === 2) {
          throw new Error("SMTP 500");
        }
        return "SENT";
      },
    };
    const concept = new NotifyingConcept(database, "NotifyingFlaky", flakyClient, "https://seat.app");

    await expect(
      concept.sendInviteBatch({
        scope: "gath-flaky",
        sender: "host-1",
        senderName: "Maya",
        eventTitle: "Dinner",
        area: "Kendall",
        startTime: "2026-12-01T19:00:00-05:00",
        endTime: "2026-12-01T21:00:00-05:00",
        cutoffTime: "2026-12-01T15:00:00-05:00",
        invitePath: "/invite/xyz",
        recipients: [
          { name: "First", email: "first@mit.edu" },
          { name: "Second", email: "second@mit.edu" },
          { name: "Third", email: "third@mit.edu" },
        ],
        now: "2026-11-30T15:00:00Z",
      }),
    ).rejects.toThrow(EmailDeliveryFailed);

    const rows = await concept._listDeliveries({ scope: "gath-flaky" });
    expect(rows).toHaveLength(2);
    const byEmail = new Map(rows.map((r) => [r.recipientEmail, r.status]));
    expect(byEmail.get("first@mit.edu")).toBe("SENT");
    expect(byEmail.get("second@mit.edu")).toBe("FAILED");
    expect(byEmail.has("third@mit.edu")).toBe(false);
    expect(
      await concept._hasDelivery({
        scope: "gath-flaky",
        kind: "INVITE",
        recipientEmail: "FIRST@mit.edu",
      }),
    ).toEqual([{ delivered: true }]);
    expect(
      await concept._hasDelivery({
        scope: "gath-flaky",
        kind: "INVITE",
        recipientEmail: "second@mit.edu",
      }),
    ).toEqual([{ delivered: false }]);
  });

  it("records SKIPPED when email client is unconfigured", async () => {
    const warnSpy = spyOn(console, "warn").mockImplementation(() => {});
    const unconfiguredClient = createBrevoEmailClient({ apiKey: "", senderEmail: "" });
    const concept = new NotifyingConcept(
      database,
      "NotifyingSkipped",
      unconfiguredClient,
      "https://seat.app",
    );

    const res = await concept.sendInviteBatch({
      scope: "gath-skip",
      sender: "host-1",
      senderName: "Maya",
      eventTitle: "Lunch",
      area: "Boston",
      startTime: "2026-12-01T12:00:00-05:00",
      endTime: "2026-12-01T13:00:00-05:00",
      cutoffTime: "2026-12-01T10:00:00-05:00",
      invitePath: "/invite/skip",
      recipients: [{ name: "Cara", email: "cara@mit.edu" }],
      now: "2026-11-30T12:00:00Z",
    });

    expect(res).toEqual({ sentCount: 1 });
    const rows = await concept._listDeliveries({ scope: "gath-skip" });
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("SKIPPED");
    warnSpy.mockRestore();
  });

  it("handles all 5 UpdateKinds in notifyEventUpdate and never throws on delivery failure", async () => {
    const sent: EmailMessage[] = [];
    let shouldFail = false;
    const client: EmailClient = {
      async sendEmail(msg) {
        if (shouldFail) throw new Error("network timeout");
        sent.push(msg);
        return "SENT";
      },
    };
    const concept = new NotifyingConcept(database, "NotifyingUpdates", client, "https://seat.app");

    const kinds: EventUpdateKind[] = ["CONFIRMED", "BOOKED", "CANCELLED", "EXPIRED", "PROMOTED"];
    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[i];
      const res = await concept.notifyEventUpdate({
        scope: "gath-updates",
        recipientEmail: "guest@example.com",
        recipientName: "Guest",
        updateKind: kind,
        eventTitle: "Hot Pot",
        area: "Allston",
        confirmedVenue: kind === "BOOKED" ? "Q Restaurant" : undefined,
        startTime: "2026-12-05T19:00:00-05:00",
        endTime: "2026-12-05T21:00:00-05:00",
        invitePath: "/invite/hp",
        now: new Date(Date.UTC(2026, 10, 30, 12, i, 0)),
      });
      expect(res).toEqual({});
    }

    expect(sent).toHaveLength(5);
    const cancelledMsg = sent[2];
    expect(cancelledMsg.subject).toContain("Cancelled");
    expect(cancelledMsg.attachments![0].content).toContain("STATUS:CANCELLED\r\n");
    expect(cancelledMsg.attachments![0].content).toContain("METHOD:CANCEL\r\n");

    const warnSpy = spyOn(console, "warn").mockImplementation(() => {});
    shouldFail = true;
    const failedRes = await concept.notifyEventUpdate({
      scope: "gath-updates",
      recipientEmail: "guest@example.com",
      recipientName: "Guest",
      updateKind: "PROMOTED",
      eventTitle: "Hot Pot",
      area: "Allston",
      startTime: "2026-12-05T19:00:00-05:00",
      endTime: "2026-12-05T21:00:00-05:00",
      now: new Date(Date.UTC(2026, 10, 30, 13, 0, 0)),
    });
    expect(failedRes).toEqual({});
    expect(warnSpy).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();

    const rows = await concept._listDeliveries({ scope: "gath-updates" });
    expect(rows).toHaveLength(6);
    // Ordered createdAt descending: the FAILED PROMOTED at 13:00 comes first, then EXPIRED..CONFIRMED
    expect(rows[0].status).toBe("FAILED");
    expect(rows[0].kind).toBe("PROMOTED");
    expect(rows.slice(1).map((r) => r.kind)).toEqual([
      "PROMOTED",
      "EXPIRED",
      "CANCELLED",
      "BOOKED",
      "CONFIRMED",
    ]);
    // Exact row shape check
    expect(Object.keys(rows[0]).sort()).toEqual([
      "createdAt",
      "delivery",
      "kind",
      "recipientEmail",
      "recipientName",
      "status",
    ]);
  });
});
