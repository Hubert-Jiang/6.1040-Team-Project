import { endpoint, receive, respond } from "@mit-sdg/sync-engine/boundary";
import { compute, is, no, reaction, when, where, whether } from "@mit-sdg/sync-engine/language";
import { computations, concepts } from "../concepts.ts";

const { Authenticating, Hosting, Linking, Notifying, Profiling, Reserving, Sessioning, Setting } = concepts;

const SendInviteEmails = endpoint(
  "/api/links/send-invites",
  ({
    session,
    gathering,
    token,
    recipients,
    note,
    now,
    host,
    tableHost,
    isHost,
    status,
    sendable,
    target,
    sameScope,
    title,
    area,
    confirmedVenue,
    startTime,
    endTime,
    cutoffTime,
    details,
    senderEmail,
    accountName,
    preferredName,
    senderName,
    invitePath,
    sentCount,
  }) =>
    receive({ session, gathering, token, recipients, note })
      .then(where(compute(computations.now, {}, now)).then(Sessioning.current({ session, now }).responds({ subject: host })))
      .then(
        where(no(Hosting._getDetails({ gathering })))
          .then(respond({ error: "NO_SUCH_TABLE" }))
          .named("no-such-table"),
        where(
          Hosting._getDetails({ gathering }).is({ host: tableHost }),
          compute(computations.matchesUser, { a: tableHost, b: host }, isHost),
          is.among(isHost, [false]),
        )
          .then(respond({ error: "NOT_HOST" }))
          .named("not-host"),
        where(
          Hosting._getDetails({ gathering }).is({ host: tableHost, status }),
          compute(computations.matchesUser, { a: tableHost, b: host }, isHost),
          is.among(isHost, [true]),
          compute(computations.isInviteSendableStatus, { status }, sendable),
          is.among(sendable, [false]),
        )
          .then(respond({ error: "TABLE_CLOSED" }))
          .named("table-closed"),
        where(
          Hosting._getDetails({ gathering }).is({ host: tableHost, status }),
          compute(computations.matchesUser, { a: tableHost, b: host }, isHost),
          is.among(isHost, [true]),
          compute(computations.isInviteSendableStatus, { status }, sendable),
          is.among(sendable, [true]),
          no(Linking._resolve({ token, now })),
        )
          .then(respond({ error: "LINK_NOT_FOUND" }))
          .named("link-not-found-missing"),
        where(
          Hosting._getDetails({ gathering }).is({ host: tableHost, status }),
          compute(computations.matchesUser, { a: tableHost, b: host }, isHost),
          is.among(isHost, [true]),
          compute(computations.isInviteSendableStatus, { status }, sendable),
          is.among(sendable, [true]),
          Linking._resolve({ token, now }).is({ target }),
          compute(computations.matchesScope, { a: target, b: gathering }, sameScope),
          is.among(sameScope, [false]),
        )
          .then(respond({ error: "LINK_NOT_FOUND" }))
          .named("link-not-found-wrong-scope"),
        where(
          Hosting._getDetails({ gathering }).is({
            host: tableHost,
            status,
            title,
            area,
            startTime,
            endTime,
            cutoffTime,
          }),
          compute(computations.matchesUser, { a: tableHost, b: host }, isHost),
          is.among(isHost, [true]),
          compute(computations.isInviteSendableStatus, { status }, sendable),
          is.among(sendable, [true]),
          Linking._resolve({ token, now }).is({ target }),
          compute(computations.matchesScope, { a: target, b: gathering }, sameScope),
          is.among(sameScope, [true]),
          whether(Hosting._getDetails({ gathering }).is({ confirmedVenue })),
          whether(Hosting._getDetails({ gathering }).is({ details })),
          Authenticating._getUser({ user: host }).is({ email: senderEmail }),
          whether(Authenticating._getUser({ user: host }).is({ name: accountName })),
          whether(Profiling._getProfile({ user: host }).is({ preferredName })),
          compute(computations.resolveDisplayName, { preferredName, accountName, email: senderEmail }, senderName),
          compute(computations.buildInvitePath, { token }, invitePath),
        )
          .then(
            Notifying.sendInviteBatch({
              scope: gathering,
              sender: host,
              senderName,
              eventTitle: title,
              area,
              confirmedVenue,
              startTime,
              endTime,
              cutoffTime,
              details,
              invitePath,
              recipients,
              note,
              now,
            }).responds({ sentCount }),
          )
          .then(respond({ sentCount }))
          .named("send-invites"),
      ),
  {
    input: {
      required: ["session", "gathering", "token", "recipients"],
      defaults: { note: "" },
    },
  },
);

function tableUpdateReaction(
  trigger: (gathering: string) => ReturnType<typeof when>,
  updateKind: "CONFIRMED" | "BOOKED" | "CANCELLED" | "DETAILS_UPDATED",
) {
  return reaction(({ gathering, now, title, area, confirmedVenue, startTime, endTime, token, invitePath, user, statusUpdatesEnabled, email, accountName, preferredName, recipientName }) =>
    trigger(gathering as unknown as string)
      .afterFlowSettles()
      .where(
        compute(computations.now, {}, now),
        Hosting._getDetails({ gathering }).is({ title, area, startTime, endTime }),
        whether(Hosting._getDetails({ gathering }).is({ confirmedVenue })),
        whether(Linking._getActiveToken({ target: gathering, now }).is({ token })),
        compute(computations.buildInvitePath, { token }, invitePath),
        Reserving._getReservedUsers({ resource: gathering }).is({ user }),
        Setting._getSettings({ user }).is({ statusUpdatesEnabled }),
        is.among(statusUpdatesEnabled, [true]),
        Authenticating._getUser({ user }).is({ email }),
        whether(Authenticating._getUser({ user }).is({ name: accountName })),
        whether(Profiling._getProfile({ user }).is({ preferredName })),
        compute(computations.resolveDisplayName, { preferredName, accountName, email }, recipientName),
      )
      .then(
        Notifying.notifyEventUpdate({
          scope: gathering,
          recipientEmail: email,
          recipientName,
          updateKind,
          eventTitle: title,
          area,
          confirmedVenue,
          startTime,
          endTime,
          invitePath,
          now,
        }),
      ),
  );
}

function tableHostUpdateReaction(
  trigger: (gathering: string) => ReturnType<typeof when>,
  updateKind: "CONFIRMED" | "BOOKED" | "CANCELLED",
) {
  return reaction(({ gathering, now, host, statusUpdatesEnabled, title, area, confirmedVenue, startTime, endTime, token, invitePath, email, accountName, preferredName, recipientName }) =>
    trigger(gathering as unknown as string)
      .afterFlowSettles()
      .where(
        compute(computations.now, {}, now),
        Hosting._getDetails({ gathering }).is({ host, title, area, startTime, endTime }),
        Setting._getSettings({ user: host }).is({ statusUpdatesEnabled }),
        is.among(statusUpdatesEnabled, [true]),
        whether(Hosting._getDetails({ gathering }).is({ confirmedVenue })),
        whether(Linking._getActiveToken({ target: gathering, now }).is({ token })),
        compute(computations.buildInvitePath, { token }, invitePath),
        Authenticating._getUser({ user: host }).is({ email }),
        whether(Authenticating._getUser({ user: host }).is({ name: accountName })),
        whether(Profiling._getProfile({ user: host }).is({ preferredName })),
        compute(computations.resolveDisplayName, { preferredName, accountName, email }, recipientName),
      )
      .then(
        Notifying.notifyEventUpdate({
          scope: gathering,
          recipientEmail: email,
          recipientName,
          updateKind,
          eventTitle: title,
          area,
          confirmedVenue,
          startTime,
          endTime,
          invitePath,
          now,
        }),
      ),
  );
}

const OnTableConfirmed = tableUpdateReaction(
  (gathering) => when(Hosting.confirm({ gathering }).responds({})),
  "CONFIRMED",
);

const OnHostTableConfirmed = tableHostUpdateReaction(
  (gathering) => when(Hosting.confirm({ gathering }).responds({})),
  "CONFIRMED",
);

const OnTableBooked = tableUpdateReaction(
  (gathering) => when(Hosting.markBooked({ gathering }).responds({})),
  "BOOKED",
);

const OnHostTableBooked = tableHostUpdateReaction(
  (gathering) => when(Hosting.markBooked({ gathering }).responds({})),
  "BOOKED",
);

const OnTableCancelled = tableUpdateReaction(
  (gathering) => when(Hosting.cancel({ gathering }).responds({})),
  "CANCELLED",
);

const OnHostTableCancelled = tableHostUpdateReaction(
  (gathering) => when(Hosting.cancel({ gathering }).responds({})),
  "CANCELLED",
);

const OnTableDetailsUpdated = tableUpdateReaction(
  (gathering) => when(Hosting.updateDetails({ gathering }).responds({})),
  "DETAILS_UPDATED",
);

const OnWaitlistPromoted = reaction(({ gathering, promoted, hasPromoted, statusUpdatesEnabled, now, title, area, confirmedVenue, startTime, endTime, token, invitePath, email, accountName, preferredName, recipientName }) =>
  when(Reserving.cancel({}).responds({ resource: gathering, promoted }))
    .afterFlowSettles()
    .where(
      compute(computations.hasText, { value: promoted }, hasPromoted),
      is.among(hasPromoted, [true]),
      Setting._getSettings({ user: promoted }).is({ statusUpdatesEnabled }),
      is.among(statusUpdatesEnabled, [true]),
      compute(computations.now, {}, now),
      Hosting._getDetails({ gathering }).is({ title, area, startTime, endTime }),
      whether(Hosting._getDetails({ gathering }).is({ confirmedVenue })),
      whether(Linking._getActiveToken({ target: gathering, now }).is({ token })),
      compute(computations.buildInvitePath, { token }, invitePath),
      Authenticating._getUser({ user: promoted }).is({ email }),
      whether(Authenticating._getUser({ user: promoted }).is({ name: accountName })),
      whether(Profiling._getProfile({ user: promoted }).is({ preferredName })),
      compute(computations.resolveDisplayName, { preferredName, accountName, email }, recipientName),
    )
    .then(
      Notifying.notifyEventUpdate({
        scope: gathering,
        recipientEmail: email,
        recipientName,
        updateKind: "PROMOTED",
        eventTitle: title,
        area,
        confirmedVenue,
        startTime,
        endTime,
        invitePath,
        now,
      }),
    ),
);

export const notificationsComposition = {
  Inviting: { SendInviteEmails },
  Updates: {
    OnTableConfirmed,
    OnHostTableConfirmed,
    OnTableBooked,
    OnHostTableBooked,
    OnTableCancelled,
    OnHostTableCancelled,
    OnTableDetailsUpdated,
    OnWaitlistPromoted,
  },
};
