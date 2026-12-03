export interface EmailAttachment {
  name: string;
  content: string;
}

export interface EmailMessage {
  to: {
    email: string;
    name?: string;
  };
  subject: string;
  htmlContent: string;
  textContent: string;
  attachments?: EmailAttachment[];
}

export type EmailSendOutcome = "SENT" | "SKIPPED";

export interface EmailClient {
  sendEmail(message: EmailMessage): Promise<EmailSendOutcome>;
}

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
  publicAppUrl: string;
}

export type EventUpdateKind =
  | "CONFIRMED"
  | "BOOKED"
  | "CANCELLED"
  | "DETAILS_UPDATED"
  | "EXPIRED"
  | "PROMOTED"
  | "HOST_CONFIRM_REMINDER"
  | "RSVP_REMINDER"
  | "HOST_BOOK_REMINDER"
  | "EVENT_REMINDER";

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const DEFAULT_SENDER_NAME = "Seat";
const DEFAULT_PUBLIC_ORIGIN = "http://127.0.0.1:8080";
const DEFAULT_TIMEOUT_MS = 10_000;
const EASTERN_TIMEZONE = "America/New_York";
const TEST_ACCOUNT_EMAILS = new Set(["test-student@mit.edu", "test-guest@mit.edu"]);

/** Returns true when `email` belongs to one of the demo test accounts that should never receive real email. */
export function isTestAccountEmail(email: string): boolean {
  return TEST_ACCOUNT_EMAILS.has(email.trim().toLowerCase());
}

function tryParseOrigin(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  try {
    return new URL(trimmed).origin;
  } catch {
    return undefined;
  }
}

/** Resolves the public application origin from `PUBLIC_APP_URL`, `PETROCK_REDIRECT_URI`, or localhost fallback. */
export function readPublicAppOrigin(env: Record<string, string | undefined> = process.env): string {
  return (
    tryParseOrigin(env.PUBLIC_APP_URL) ??
    tryParseOrigin(env.PETROCK_REDIRECT_URI) ??
    DEFAULT_PUBLIC_ORIGIN
  );
}

/** Reads Brevo SMTP API configuration and public app origin from environment variables. */
export function readBrevoConfig(env: Record<string, string | undefined> = process.env): BrevoConfig {
  return {
    apiKey: env.BREVO_API_KEY?.trim() ?? "",
    senderEmail: env.SENDER_EMAIL?.trim() ?? "",
    senderName: env.SENDER_NAME?.trim() || DEFAULT_SENDER_NAME,
    publicAppUrl: readPublicAppOrigin(env),
  };
}

/** Creates a Brevo transactional email client, gracefully skipping sends when credentials are missing. */
export function createBrevoEmailClient({
  apiKey,
  senderEmail,
  senderName,
  fetch = globalThis.fetch,
}: {
  apiKey?: string;
  senderEmail?: string;
  senderName?: string;
  fetch?: typeof globalThis.fetch;
} = {}): EmailClient {
  const envConfig = readBrevoConfig();
  const resolvedApiKey = (apiKey ?? envConfig.apiKey).trim();
  const resolvedSenderEmail = (senderEmail ?? envConfig.senderEmail).trim();
  const resolvedSenderName = (senderName ?? envConfig.senderName).trim() || DEFAULT_SENDER_NAME;
  let warnedUnconfigured = false;

  return {
    async sendEmail(message: EmailMessage): Promise<EmailSendOutcome> {
      if (isTestAccountEmail(message.to.email)) {
        return "SKIPPED";
      }

      if (!resolvedApiKey || !resolvedSenderEmail) {
        if (!warnedUnconfigured) {
          console.warn("Brevo email is not configured (BREVO_API_KEY or SENDER_EMAIL missing); skipping email send.");
          warnedUnconfigured = true;
        }
        return "SKIPPED";
      }

      const payload: Record<string, unknown> = {
        sender: { email: resolvedSenderEmail, name: resolvedSenderName },
        to: [
          message.to.name?.trim()
            ? { email: message.to.email, name: message.to.name.trim() }
            : { email: message.to.email },
        ],
        subject: message.subject,
        htmlContent: message.htmlContent,
        textContent: message.textContent,
      };

      if (message.attachments && message.attachments.length > 0) {
        payload.attachment = message.attachments.map((att) => ({
          name: att.name,
          content: Buffer.from(att.content, "utf8").toString("base64"),
        }));
      }

      let response: Response;
      try {
        response = await fetch(BREVO_ENDPOINT, {
          method: "POST",
          headers: {
            "api-key": resolvedApiKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
        });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`Brevo email request failed: ${reason}`);
      }

      if (!response.ok) {
        let detail = "";
        try {
          const text = (await response.text()).trim();
          if (text) detail = ` (${text.slice(0, 200)})`;
        } catch {
          // ignore body read failures
        }
        throw new Error(`Brevo email request failed with status ${response.status}${detail}`);
      }

      return "SENT";
    },
  };
}

/** Escapes HTML special characters for safe interpolation into email markup. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatEasternDateTime(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: EASTERN_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

function formatEasternTimeOnly(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: EASTERN_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

function easternDayKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: EASTERN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Formats an event start/end (and optional RSVP cutoff) in explicit `America/New_York` time (`EST`/`EDT`). */
export function formatEmailDateTimeRange(
  start: Date | string,
  end: Date | string,
  cutoff?: Date | string,
): { rangeText: string; cutoffText?: string } {
  const startDate = start instanceof Date ? start : new Date(start);
  const endDate = end instanceof Date ? end : new Date(end);

  let rangeText = "";
  if (!Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime())) {
    const startFormatted = formatEasternDateTime(startDate);
    const endFormatted =
      easternDayKey(startDate) === easternDayKey(endDate)
        ? formatEasternTimeOnly(endDate)
        : formatEasternDateTime(endDate);
    rangeText = `${startFormatted} – ${endFormatted}`;
  }

  let cutoffText: string | undefined;
  if (cutoff !== undefined) {
    const cutoffDate = cutoff instanceof Date ? cutoff : new Date(cutoff);
    if (!Number.isNaN(cutoffDate.getTime())) {
      cutoffText = formatEasternDateTime(cutoffDate);
    }
  }

  return { rangeText, cutoffText };
}

export interface InviteEmailInput {
  recipientName: string;
  senderName: string;
  eventTitle: string;
  area: string;
  confirmedVenue?: string;
  startTime: Date | string;
  endTime: Date | string;
  cutoffTime: Date | string;
  details?: string;
  inviteUrl: string;
  googleCalendarUrl?: string;
  icsContent?: string;
  note?: string;
}

export interface RenderedEmailContent {
  subject: string;
  htmlContent: string;
  textContent: string;
  attachments: EmailAttachment[];
}

/** Builds a personalized HTML + plain-text invite email with `.ics` attachment and Google Calendar link. */
export function buildInviteEmail(input: InviteEmailInput): RenderedEmailContent {
  const locationText = input.confirmedVenue?.trim()
    ? `${input.confirmedVenue.trim()} (${input.area})`
    : input.area;
  const { rangeText, cutoffText } = formatEmailDateTimeRange(
    input.startTime,
    input.endTime,
    input.cutoffTime,
  );
  const subject = `${input.senderName} invited you to ${input.eventTitle}`;

  const textLines: string[] = [
    `Hi ${input.recipientName},`,
    "",
    `${input.senderName} invited you to "${input.eventTitle}".`,
  ];
  if (rangeText) textLines.push(`When: ${rangeText} (calendar attachments adjust to your local time)`);
  if (locationText) textLines.push(`Where: ${locationText}`);
  if (cutoffText) textLines.push(`RSVP cutoff: ${cutoffText}`);
  if (input.details?.trim()) textLines.push(`Details: ${input.details.trim()}`);
  if (input.note?.trim()) {
    textLines.push("", `Note from ${input.senderName}: "${input.note.trim()}"`);
  }
  textLines.push("", `View invite & RSVP: ${input.inviteUrl}`);
  if (input.googleCalendarUrl) {
    textLines.push(`Add to Google Calendar: ${input.googleCalendarUrl}`);
  }
  textLines.push("", "A calendar invite (.ics) is attached.");

  const htmlParts: string[] = [
    `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.5; color: #1f2937; max-width: 600px;">`,
    `<p>Hi ${escapeHtml(input.recipientName)},</p>`,
    `<p><strong>${escapeHtml(input.senderName)}</strong> invited you to <strong>${escapeHtml(input.eventTitle)}</strong>.</p>`,
    `<ul style="padding-left: 18px;">`,
  ];
  if (rangeText) {
    htmlParts.push(
      `<li><strong>When:</strong> ${escapeHtml(rangeText)} <span style="color: #6b7280;">(calendar attachments adjust to your local time)</span></li>`,
    );
  }
  if (locationText) {
    htmlParts.push(`<li><strong>Where:</strong> ${escapeHtml(locationText)}</li>`);
  }
  if (cutoffText) {
    htmlParts.push(`<li><strong>RSVP cutoff:</strong> ${escapeHtml(cutoffText)}</li>`);
  }
  if (input.details?.trim()) {
    htmlParts.push(`<li><strong>Details:</strong> ${escapeHtml(input.details.trim())}</li>`);
  }
  htmlParts.push(`</ul>`);

  if (input.note?.trim()) {
    htmlParts.push(
      `<blockquote style="margin: 16px 0; padding: 10px 14px; border-left: 3px solid #d1d5db; background: #f9fafb; color: #374151;">${escapeHtml(input.note.trim())}</blockquote>`,
    );
  }

  htmlParts.push(
    `<p style="margin: 20px 0;">`,
    `<a href="${escapeHtml(input.inviteUrl)}" style="display: inline-block; padding: 10px 18px; background: #111827; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">View invite &amp; RSVP</a>`,
    `</p>`,
  );

  if (input.googleCalendarUrl) {
    htmlParts.push(
      `<p><a href="${escapeHtml(input.googleCalendarUrl)}" style="color: #2563eb;">Add to Google Calendar</a></p>`,
    );
  }

  htmlParts.push(
    `<p style="color: #6b7280; font-size: 13px;">A calendar invite (<code>invite.ics</code>) is attached and will adjust to your local timezone.</p>`,
    `</div>`,
  );

  const attachments: EmailAttachment[] = input.icsContent
    ? [{ name: "invite.ics", content: input.icsContent }]
    : [];

  return {
    subject,
    htmlContent: htmlParts.join("\n"),
    textContent: textLines.join("\n"),
    attachments,
  };
}

export interface EventUpdateEmailInput {
  recipientName: string;
  updateKind: EventUpdateKind;
  eventTitle: string;
  area: string;
  confirmedVenue?: string;
  startTime: Date | string;
  endTime: Date | string;
  cutoffTime?: Date | string;
  inviteUrl?: string;
  googleCalendarUrl?: string;
  icsContent?: string;
}

const UPDATE_COPY: Record<
  EventUpdateKind,
  { subjectPrefix: string; headline: string; ctaLabel: string }
> = {
  CONFIRMED: {
    subjectPrefix: "Confirmed",
    headline: "Your table is confirmed!",
    ctaLabel: "View table details",
  },
  BOOKED: {
    subjectPrefix: "Booked",
    headline: "Your table reservation is booked!",
    ctaLabel: "View table details",
  },
  CANCELLED: {
    subjectPrefix: "Cancelled",
    headline: "This table has been cancelled.",
    ctaLabel: "View table details",
  },
  DETAILS_UPDATED: {
    subjectPrefix: "Updated details",
    headline: "The host has updated the details for this table.",
    ctaLabel: "View updated table",
  },
  EXPIRED: {
    subjectPrefix: "Expired",
    headline: "This table did not reach confirmation before the RSVP cutoff and has expired.",
    ctaLabel: "View table details",
  },
  PROMOTED: {
    subjectPrefix: "You're off the waitlist",
    headline: "A seat opened up and you have been promoted from the waitlist!",
    ctaLabel: "View table details",
  },
  HOST_CONFIRM_REMINDER: {
    subjectPrefix: "Reminder: Confirm before RSVPs close",
    headline: "RSVPs close within 24 hours. Confirm your table before the cutoff so it stays open.",
    ctaLabel: "Manage table",
  },
  RSVP_REMINDER: {
    subjectPrefix: "Reminder: RSVP closes soon",
    headline: "RSVPs for this table close within 24 hours. Claim your seat before the cutoff!",
    ctaLabel: "View invite & RSVP",
  },
  HOST_BOOK_REMINDER: {
    subjectPrefix: "Reminder: Book your table",
    headline: "Your confirmed table is within 24 hours. Remember to book the restaurant and mark it booked.",
    ctaLabel: "Manage table",
  },
  EVENT_REMINDER: {
    subjectPrefix: "Reminder: Tomorrow",
    headline: "Your upcoming table is within 24 hours!",
    ctaLabel: "View table details",
  },
};

/** Builds a personalized HTML + plain-text status update or reminder email. */
export function buildEventUpdateEmail(input: EventUpdateEmailInput): RenderedEmailContent {
  const copy = UPDATE_COPY[input.updateKind];
  const locationText = input.confirmedVenue?.trim()
    ? `${input.confirmedVenue.trim()} (${input.area})`
    : input.area;
  const { rangeText, cutoffText } = formatEmailDateTimeRange(
    input.startTime,
    input.endTime,
    input.cutoffTime,
  );
  const subject = `${copy.subjectPrefix}: ${input.eventTitle}`;

  const textLines: string[] = [
    `Hi ${input.recipientName},`,
    "",
    `${copy.headline} (${input.eventTitle})`,
  ];
  if (rangeText) textLines.push(`When: ${rangeText} (calendar attachments adjust to your local time)`);
  if (locationText) textLines.push(`Where: ${locationText}`);
  if (cutoffText) textLines.push(`RSVP cutoff: ${cutoffText}`);
  if (input.inviteUrl) textLines.push("", `${copy.ctaLabel}: ${input.inviteUrl}`);
  if (input.googleCalendarUrl && input.updateKind !== "CANCELLED" && input.updateKind !== "EXPIRED") {
    textLines.push(`Add to Google Calendar: ${input.googleCalendarUrl}`);
  }
  if (input.icsContent) {
    textLines.push("", "An updated calendar file (.ics) is attached.");
  }

  const htmlParts: string[] = [
    `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.5; color: #1f2937; max-width: 600px;">`,
    `<p>Hi ${escapeHtml(input.recipientName)},</p>`,
    `<p><strong>${escapeHtml(copy.headline)}</strong></p>`,
    `<p>Table: <strong>${escapeHtml(input.eventTitle)}</strong></p>`,
    `<ul style="padding-left: 18px;">`,
  ];
  if (rangeText) {
    htmlParts.push(
      `<li><strong>When:</strong> ${escapeHtml(rangeText)} <span style="color: #6b7280;">(calendar attachments adjust to your local time)</span></li>`,
    );
  }
  if (locationText) {
    htmlParts.push(`<li><strong>Where:</strong> ${escapeHtml(locationText)}</li>`);
  }
  if (cutoffText) {
    htmlParts.push(`<li><strong>RSVP cutoff:</strong> ${escapeHtml(cutoffText)}</li>`);
  }
  htmlParts.push(`</ul>`);

  if (input.inviteUrl) {
    htmlParts.push(
      `<p style="margin: 20px 0;"><a href="${escapeHtml(input.inviteUrl)}" style="display: inline-block; padding: 10px 18px; background: #111827; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">${escapeHtml(copy.ctaLabel)}</a></p>`,
    );
  }

  if (input.googleCalendarUrl && input.updateKind !== "CANCELLED" && input.updateKind !== "EXPIRED") {
    htmlParts.push(
      `<p><a href="${escapeHtml(input.googleCalendarUrl)}" style="color: #2563eb;">Add to Google Calendar</a></p>`,
    );
  }

  if (input.icsContent) {
    htmlParts.push(
      `<p style="color: #6b7280; font-size: 13px;">An updated calendar file (<code>seat-table.ics</code>) is attached and adjusts to your local timezone.</p>`,
    );
  }
  htmlParts.push(`</div>`);

  const attachments: EmailAttachment[] = input.icsContent
    ? [{ name: "seat-table.ics", content: input.icsContent }]
    : [];

  return {
    subject,
    htmlContent: htmlParts.join("\n"),
    textContent: textLines.join("\n"),
    attachments,
  };
}
