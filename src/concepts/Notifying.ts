import { randomUUID } from "node:crypto";
import type { Collection, Db } from "mongodb";
import { buildGoogleCalendarUrl, buildIcsContent } from "../calendar/ics.ts";
import {
  buildEventUpdateEmail,
  buildInviteEmail,
  createBrevoEmailClient,
  type EmailClient,
  type EventUpdateKind,
  readPublicAppOrigin,
} from "../email/brevo.ts";

export class InvalidInviteEmail extends Error {
  constructor(
    message = "Provide 1 to 20 valid recipient names and @mit.edu email addresses, with an optional note of at most 300 characters.",
  ) {
    super(message);
    this.name = "InvalidInviteEmail";
  }
}

export class EmailDeliveryFailed extends Error {
  constructor(message = "Could not send invite emails right now; please try again.") {
    super(message);
    this.name = "EmailDeliveryFailed";
  }
}

export interface InviteRecipient {
  name: string;
  email: string;
}

export interface DeliveryRow {
  delivery: string;
  kind: string;
  recipientEmail: string;
  recipientName: string;
  status: string;
  createdAt: Date;
}

type DeliveryStatus = "SENT" | "SKIPPED" | "FAILED";

interface DeliveryDoc {
  _id: string;
  scope: string;
  kind: string;
  recipientEmail: string;
  recipientName: string;
  status: DeliveryStatus;
  createdAt: Date;
}

const MIT_EMAIL_PATTERN = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@mit\.edu$/i;
const CONTROL_OR_SPACE_PATTERN = /[\s\x00-\x1f\x7f]/;
const MAX_EMAIL_LENGTH = 254;
const MAX_RECIPIENTS = 20;
const MAX_NAME_LENGTH = 80;
const MAX_NOTE_LENGTH = 300;

function isValidMitEmail(email: string): boolean {
  if (!email || email.length > MAX_EMAIL_LENGTH || CONTROL_OR_SPACE_PATTERN.test(email)) {
    return false;
  }
  if (!MIT_EMAIL_PATTERN.test(email)) return false;
  const localPart = email.slice(0, email.indexOf("@"));
  if (localPart.startsWith(".") || localPart.endsWith(".") || localPart.includes("..")) {
    return false;
  }
  return true;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function resolveOriginUrl(pathOrUrl: string, origin: string): string {
  return new URL(pathOrUrl, origin).toString();
}

function formatLocation(area: string, confirmedVenue?: string): string {
  const venue = confirmedVenue?.trim();
  return venue ? `${venue}, ${area}` : area;
}

export class NotifyingConcept {
  #deliveries: Collection<DeliveryDoc> | null;
  #memoryDeliveries: DeliveryDoc[] = [];
  #ready: Promise<void>;
  #emailClient: EmailClient;
  #publicOrigin: string;

  constructor(
    database: Db | undefined = undefined,
    name = "Notifying",
    emailClient: EmailClient = createBrevoEmailClient(),
    publicOrigin = readPublicAppOrigin(),
  ) {
    this.#emailClient = emailClient;
    this.#publicOrigin = publicOrigin;

    if (database) {
      this.#deliveries = database.collection<DeliveryDoc>(`${name.toLowerCase()}.deliveries`);
      this.#ready = this.#deliveries
        .createIndex({ scope: 1, createdAt: -1, _id: 1 })
        .then(() => undefined);
    } else {
      this.#deliveries = null;
      this.#ready = Promise.resolve();
    }
  }

  async #insertDeliveries(docs: DeliveryDoc[]): Promise<void> {
    if (docs.length === 0) return;
    await this.#ready;
    if (this.#deliveries) {
      await this.#deliveries.insertMany(docs);
    } else {
      this.#memoryDeliveries.push(...docs);
    }
  }

  /** Validates 1–20 recipients and optional note, deduplicates by email, sends personalized invites, and logs deliveries. */
  async sendInviteBatch(input: {
    scope: string;
    sender: string;
    senderName: string;
    eventTitle: string;
    area: string;
    confirmedVenue?: string;
    startTime: Date | string;
    endTime: Date | string;
    cutoffTime: Date | string;
    details?: string;
    invitePath: string;
    recipients: InviteRecipient[];
    note?: string;
    now: Date | string;
  }): Promise<{ sentCount: number }> {
    if (
      !Array.isArray(input.recipients) ||
      input.recipients.length < 1 ||
      input.recipients.length > MAX_RECIPIENTS
    ) {
      throw new InvalidInviteEmail();
    }

    const trimmedNote = input.note !== undefined ? input.note.trim() : undefined;
    if (trimmedNote !== undefined && trimmedNote.length > MAX_NOTE_LENGTH) {
      throw new InvalidInviteEmail();
    }

    const validated: InviteRecipient[] = [];
    for (const entry of input.recipients) {
      const name = typeof entry?.name === "string" ? entry.name.trim() : "";
      const email = typeof entry?.email === "string" ? entry.email.trim() : "";
      if (!name || name.length > MAX_NAME_LENGTH || !isValidMitEmail(email)) {
        throw new InvalidInviteEmail();
      }
      validated.push({ name, email });
    }

    const deduplicated: InviteRecipient[] = [];
    const seenEmails = new Set<string>();
    for (const entry of validated) {
      const key = entry.email.toLowerCase();
      if (!seenEmails.has(key)) {
        seenEmails.add(key);
        deduplicated.push(entry);
      }
    }

    const nowDate = toDate(input.now);
    const inviteUrl = resolveOriginUrl(input.invitePath, this.#publicOrigin);
    const location = formatLocation(input.area, input.confirmedVenue);
    const icsContent = buildIcsContent({
      id: input.scope,
      title: input.eventTitle,
      start: input.startTime,
      end: input.endTime,
      location,
      description: input.details,
      url: inviteUrl,
      status: "CONFIRMED",
      now: nowDate,
    });
    const googleCalendarUrl = buildGoogleCalendarUrl({
      title: input.eventTitle,
      start: input.startTime,
      end: input.endTime,
      location,
      details: input.details,
    });

    const attemptedDocs: DeliveryDoc[] = [];

    for (const recipient of deduplicated) {
      const rendered = buildInviteEmail({
        recipientName: recipient.name,
        senderName: input.senderName,
        eventTitle: input.eventTitle,
        area: input.area,
        confirmedVenue: input.confirmedVenue,
        startTime: input.startTime,
        endTime: input.endTime,
        cutoffTime: input.cutoffTime,
        details: input.details,
        inviteUrl,
        googleCalendarUrl,
        icsContent,
        note: trimmedNote || undefined,
      });

      try {
        const outcome = await this.#emailClient.sendEmail({
          to: { email: recipient.email, name: recipient.name },
          subject: rendered.subject,
          htmlContent: rendered.htmlContent,
          textContent: rendered.textContent,
          attachments: rendered.attachments,
        });
        attemptedDocs.push({
          _id: randomUUID(),
          scope: input.scope,
          kind: "INVITE",
          recipientEmail: recipient.email,
          recipientName: recipient.name,
          status: outcome,
          createdAt: nowDate,
        });
      } catch {
        attemptedDocs.push({
          _id: randomUUID(),
          scope: input.scope,
          kind: "INVITE",
          recipientEmail: recipient.email,
          recipientName: recipient.name,
          status: "FAILED",
          createdAt: nowDate,
        });
        await this.#insertDeliveries(attemptedDocs);
        throw new EmailDeliveryFailed();
      }
    }

    await this.#insertDeliveries(attemptedDocs);
    return { sentCount: deduplicated.length };
  }

  /** Sends a best-effort personalized status update email and records `SENT`, `SKIPPED`, or `FAILED` without throwing. */
  async notifyEventUpdate(input: {
    scope: string;
    recipientEmail: string;
    recipientName: string;
    updateKind: EventUpdateKind;
    eventTitle: string;
    area: string;
    confirmedVenue?: string;
    startTime: Date | string;
    endTime: Date | string;
    cutoffTime?: Date | string;
    invitePath?: string;
    now: Date | string;
  }): Promise<Record<string, never>> {
    const nowDate = toDate(input.now);
    const inviteUrl = input.invitePath ? resolveOriginUrl(input.invitePath, this.#publicOrigin) : undefined;
    const location = formatLocation(input.area, input.confirmedVenue);
    const isCancelled = input.updateKind === "CANCELLED" || input.updateKind === "EXPIRED";

    const icsContent = buildIcsContent({
      id: input.scope,
      title: input.eventTitle,
      start: input.startTime,
      end: input.endTime,
      location,
      url: inviteUrl,
      status: isCancelled ? "CANCELLED" : "CONFIRMED",
      now: nowDate,
    });
    const googleCalendarUrl = buildGoogleCalendarUrl({
      title: input.eventTitle,
      start: input.startTime,
      end: input.endTime,
      location,
    });

    const rendered = buildEventUpdateEmail({
      recipientName: input.recipientName,
      updateKind: input.updateKind,
      eventTitle: input.eventTitle,
      area: input.area,
      confirmedVenue: input.confirmedVenue,
      startTime: input.startTime,
      endTime: input.endTime,
      cutoffTime: input.cutoffTime,
      inviteUrl,
      googleCalendarUrl,
      icsContent,
    });

    let status: DeliveryStatus;
    try {
      status = await this.#emailClient.sendEmail({
        to: { email: input.recipientEmail, name: input.recipientName },
        subject: rendered.subject,
        htmlContent: rendered.htmlContent,
        textContent: rendered.textContent,
        attachments: rendered.attachments,
      });
    } catch (error) {
      console.warn(`Failed to send ${input.updateKind} notification to ${input.recipientEmail}:`, error);
      status = "FAILED";
    }

    await this.#insertDeliveries([
      {
        _id: randomUUID(),
        scope: input.scope,
        kind: input.updateKind,
        recipientEmail: input.recipientEmail,
        recipientName: input.recipientName,
        status,
        createdAt: nowDate,
      },
    ]);

    return {};
  }

  /** Lists all recorded deliveries for a scope ordered by `createdAt` descending, then delivery identity ascending. */
  async _listDeliveries(input: { scope: string }): Promise<DeliveryRow[]> {
    await this.#ready;
    const docs = this.#deliveries
      ? await this.#deliveries
          .find({ scope: input.scope })
          .sort({ createdAt: -1, _id: 1 })
          .toArray()
      : this.#memoryDeliveries
          .filter((doc) => doc.scope === input.scope)
          .sort((a, b) => {
            const timeDiff = b.createdAt.getTime() - a.createdAt.getTime();
            if (timeDiff !== 0) return timeDiff;
            return a._id.localeCompare(b._id);
          });

    return docs.map((doc) => ({
      delivery: doc._id,
      kind: doc.kind,
      recipientEmail: doc.recipientEmail,
      recipientName: doc.recipientName,
      status: doc.status,
      createdAt: doc.createdAt,
    }));
  }

  /** Returns whether a SENT or SKIPPED delivery already exists for `(scope, kind, recipientEmail)`. */
  async _hasDelivery(input: {
    scope: string;
    kind: string;
    recipientEmail: string;
  }): Promise<Array<{ delivered: boolean }>> {
    await this.#ready;
    const targetEmail = input.recipientEmail.trim().toLowerCase();
    const docs = this.#deliveries
      ? await this.#deliveries
          .find({
            scope: input.scope,
            kind: input.kind,
            status: { $in: ["SENT", "SKIPPED"] },
          })
          .toArray()
      : this.#memoryDeliveries.filter(
          (doc) =>
            doc.scope === input.scope &&
            doc.kind === input.kind &&
            (doc.status === "SENT" || doc.status === "SKIPPED"),
        );

    return [{ delivered: docs.some((doc) => doc.recipientEmail.trim().toLowerCase() === targetEmail) }];
  }
}
