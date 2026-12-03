import type { assembleApplication } from "./assembly.ts";
import type { EventUpdateKind } from "./email/brevo.ts";

type Application = ReturnType<typeof assembleApplication>;

const REMINDER_HORIZON_MS = 24 * 60 * 60 * 1000;

/**
 * Handles every gathering whose cutoff or end has passed as of `now`. Unconfirmed gatherings past their
 * cutoff are closed, the seats of every gathering at its cutoff are frozen, and gatherings past their end
 * are closed. Returns nothing and never raises for one gathering: a failure there is logged and the rest go on.
 */
export async function sweepCutoffs({ concepts }: Application, now: Date): Promise<void> {
  const { Hosting, Reserving } = concepts;

  for (const { gathering, status } of await Hosting._getPastCutoff({ now })) {
    await attempt(gathering, async () => {
      if (status === "OPEN") {
        await Hosting.expireUnconfirmed({ gathering, now });
        await notifyExpiredGuests(concepts, gathering, now);
      }
      // confirmed and booked gatherings stay on the list until they end, so most of them are locked already
      const [pool] = await Reserving._getAvailability({ resource: gathering });
      if (pool && !pool.locked) await Reserving.lock({ resource: gathering });
    });
  }

  for (const { gathering } of await Hosting._getEnded({ now })) {
    await attempt(gathering, () => Hosting.closeEnded({ gathering, now }));
  }

  await sendUpcomingReminders(concepts, now);
}

/** Runs one gathering's step. Another server may have handled it first, which shows up as an error here and is only logged. */
async function attempt(gathering: string, step: () => Promise<unknown>): Promise<void> {
  try {
    await step();
  } catch (error) {
    console.warn(`Cutoff sweep skipped gathering ${gathering}: ${error}`);
  }
}

/** Sends best-effort EXPIRED update emails to seated guests when an unconfirmed gathering expires. */
async function notifyExpiredGuests(
  concepts: Application["concepts"],
  gathering: string,
  now: Date,
): Promise<void> {
  try {
    const { Authenticating, Hosting, Linking, Notifying, Profiling, Reserving, Setting } = concepts;
    const [details] = await Hosting._getDetails({ gathering });
    if (!details) return;
    const [link] = await Linking._getActiveToken({ target: gathering, now });
    const invitePath = link ? `/invite/${link.token}` : undefined;
    const reserved = await Reserving._getReservedUsers({ resource: gathering });
    const recipients = [...new Set([details.host, ...reserved.map((r) => r.user)])];

    for (const user of recipients) {
      try {
        const settings = await Setting._getSettings({ user });
        if (settings.statusUpdatesEnabled === false) continue;
        const [account] = await Authenticating._getUser({ user });
        if (!account) continue;
        const [profile] = await Profiling._getProfile({ user });
        const recipientName =
          profile?.preferredName?.trim() || account.name?.trim() || account.email;
        await Notifying.notifyEventUpdate({
          scope: gathering,
          recipientEmail: account.email,
          recipientName,
          updateKind: "EXPIRED",
          eventTitle: details.title,
          area: details.area,
          confirmedVenue: details.confirmedVenue,
          startTime: details.startTime,
          endTime: details.endTime,
          invitePath,
          now,
        });
      } catch (error) {
        console.warn(`Cutoff sweep failed to notify guest ${user} for ${gathering}: ${error}`);
      }
    }
  } catch (error) {
    console.warn(`Cutoff sweep failed to resolve expired notifications for ${gathering}: ${error}`);
  }
}

async function resolveUserContact(
  concepts: Application["concepts"],
  user: string,
): Promise<{ email: string; name: string } | null> {
  const [account] = await concepts.Authenticating._getUser({ user });
  if (!account) return null;
  const [profile] = await concepts.Profiling._getProfile({ user });
  const name = profile?.preferredName?.trim() || account.name?.trim() || account.email;
  return { email: account.email, name };
}

async function sendReminderIfNeeded(
  concepts: Application["concepts"],
  input: {
    gathering: string;
    recipientEmail: string;
    recipientName: string;
    kind: EventUpdateKind;
    title: string;
    area: string;
    confirmedVenue?: string;
    startTime: Date;
    endTime: Date;
    cutoffTime: Date;
    invitePath?: string;
    now: Date;
  },
): Promise<void> {
  const [already] = await concepts.Notifying._hasDelivery({
    scope: input.gathering,
    kind: input.kind,
    recipientEmail: input.recipientEmail,
  });
  if (already?.delivered) return;

  await concepts.Notifying.notifyEventUpdate({
    scope: input.gathering,
    recipientEmail: input.recipientEmail,
    recipientName: input.recipientName,
    updateKind: input.kind,
    eventTitle: input.title,
    area: input.area,
    confirmedVenue: input.confirmedVenue,
    startTime: input.startTime,
    endTime: input.endTime,
    cutoffTime: input.cutoffTime,
    invitePath: input.invitePath,
    now: input.now,
  });
}

async function sendUpcomingReminders(concepts: Application["concepts"], now: Date): Promise<void> {
  const { Authenticating, Hosting, Linking, Notifying, Reserving, Setting } = concepts;
  const horizon = new Date(now.getTime() + REMINDER_HORIZON_MS);
  const nowMs = now.getTime();
  const horizonMs = horizon.getTime();

  const candidates = await Hosting._getReminderCandidates({ now, horizon });
  for (const g of candidates) {
    await attempt(g.gathering, async () => {
      const cutoffMs = g.cutoffTime.getTime();
      const startMs = g.startTime.getTime();
      const withinCutoffWindow = nowMs < cutoffMs && cutoffMs <= horizonMs;
      const withinStartWindow = nowMs < startMs && startMs <= horizonMs;
      if (!withinCutoffWindow && !withinStartWindow) return;

      const [link] = await Linking._getActiveToken({ target: g.gathering, now });
      const invitePath = link ? `/invite/${link.token}` : undefined;
      const hostContact = await resolveUserContact(concepts, g.host);
      const hostSettings = hostContact ? await Setting._getSettings({ user: g.host }) : null;

      if (g.status === "OPEN" && withinCutoffWindow && hostContact && hostSettings?.remindersEnabled !== false) {
        await sendReminderIfNeeded(concepts, {
          gathering: g.gathering,
          recipientEmail: hostContact.email,
          recipientName: hostContact.name,
          kind: "HOST_CONFIRM_REMINDER",
          title: g.title,
          area: g.area,
          confirmedVenue: g.confirmedVenue,
          startTime: g.startTime,
          endTime: g.endTime,
          cutoffTime: g.cutoffTime,
          invitePath,
          now,
        });
      }

      if (g.rsvpRemindersEnabled !== false && (g.status === "OPEN" || g.status === "CONFIRMED") && withinCutoffWindow) {
        const [pool] = await Reserving._getAvailability({ resource: g.gathering });
        if (!pool?.locked) {
          const reserved = await Reserving._getReservedUsers({ resource: g.gathering });
          const waitlisted = await Reserving._getWaitlistedUsers({ resource: g.gathering });
          const excludedEmails = new Set<string>();
          if (hostContact) excludedEmails.add(hostContact.email.trim().toLowerCase());

          for (const { user } of [...reserved, ...waitlisted]) {
            const contact = await resolveUserContact(concepts, user);
            if (contact) excludedEmails.add(contact.email.trim().toLowerCase());
          }

          const deliveries = await Notifying._listDeliveries({ scope: g.gathering });
          const invitedByEmail = new Map<string, { email: string; name: string }>();
          for (const row of deliveries) {
            if (row.kind !== "INVITE") continue;
            if (row.status !== "SENT" && row.status !== "SKIPPED") continue;
            const lower = row.recipientEmail.trim().toLowerCase();
            if (!invitedByEmail.has(lower)) {
              invitedByEmail.set(lower, { email: row.recipientEmail, name: row.recipientName });
            }
          }

          for (const [lower, recipient] of invitedByEmail) {
            if (excludedEmails.has(lower)) continue;
            const [matchedUser] = await Authenticating._getUserByEmail({ email: recipient.email });
            if (matchedUser) {
              const recipientSettings = await Setting._getSettings({ user: matchedUser.user });
              if (recipientSettings.remindersEnabled === false) continue;
            }
            await sendReminderIfNeeded(concepts, {
              gathering: g.gathering,
              recipientEmail: recipient.email,
              recipientName: recipient.name,
              kind: "RSVP_REMINDER",
              title: g.title,
              area: g.area,
              confirmedVenue: g.confirmedVenue,
              startTime: g.startTime,
              endTime: g.endTime,
              cutoffTime: g.cutoffTime,
              invitePath,
              now,
            });
          }
        }
      }

      if ((g.status === "CONFIRMED" || g.status === "BOOKED") && withinStartWindow) {
        if (hostContact && hostSettings?.remindersEnabled !== false) {
          await sendReminderIfNeeded(concepts, {
            gathering: g.gathering,
            recipientEmail: hostContact.email,
            recipientName: hostContact.name,
            kind: g.status === "CONFIRMED" ? "HOST_BOOK_REMINDER" : "EVENT_REMINDER",
            title: g.title,
            area: g.area,
            confirmedVenue: g.confirmedVenue,
            startTime: g.startTime,
            endTime: g.endTime,
            cutoffTime: g.cutoffTime,
            invitePath,
            now,
          });
        }

        const reserved = await Reserving._getReservedUsers({ resource: g.gathering });
        for (const { user } of reserved) {
          const guestSettings = await Setting._getSettings({ user });
          if (guestSettings.remindersEnabled === false) continue;
          const contact = await resolveUserContact(concepts, user);
          if (!contact) continue;
          await sendReminderIfNeeded(concepts, {
            gathering: g.gathering,
            recipientEmail: contact.email,
            recipientName: contact.name,
            kind: "EVENT_REMINDER",
            title: g.title,
            area: g.area,
            confirmedVenue: g.confirmedVenue,
            startTime: g.startTime,
            endTime: g.endTime,
            cutoffTime: g.cutoffTime,
            invitePath,
            now,
          });
        }
      }
    });
  }
}
