import type { assembleApplication } from "./assembly.ts";

type Application = ReturnType<typeof assembleApplication>;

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
    const { Authenticating, Hosting, Linking, Notifying, Profiling, Reserving } = concepts;
    const [details] = await Hosting._getDetails({ gathering });
    if (!details) return;
    const [link] = await Linking._getActiveToken({ target: gathering, now });
    const invitePath = link ? `/invite/${link.token}` : undefined;
    const reserved = await Reserving._getReservedUsers({ resource: gathering });
    const recipients = [...new Set([details.host, ...reserved.map((r) => r.user)])];

    for (const user of recipients) {
      try {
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
