# Notifications

## Sending personalized invite emails

A signed-in host [sends invite emails](reaction:Notifications.Inviting.SendInviteEmails) for one of their tables by supplying `session`, `gathering`, `token`, `recipients`, and an optional `note`. Binding [current time](computation:now) (from `design/compositions/Auth.md`) once for the request, `Sessioning.current` resolves `session` to `host`, refusing `UNKNOWN_SESSION` when the session is inactive.

The endpoint reads `Hosting._getDetails` for `gathering`; if no row exists it refuses `NO_SUCH_TABLE`, and if `details.host` does not match `host` it refuses `NOT_HOST`. It then checks `details.status` with [invite-sendable status check](computation:isInviteSendableStatus), refusing `TABLE_CLOSED` unless the gathering is `OPEN` or `CONFIRMED`. Next, `Linking._resolve` checks `token` at `now`, refusing `LINK_NOT_FOUND` when no active unexpired link exists or when [scope match](computation:matchesScope) is false between the resolved `target` and `gathering`.

For an authorized host and active link, the endpoint resolves `senderName` from `Authenticating._getUser` for `host` and optional `Profiling._getProfile` (using `whether`), computed via [display name resolution](computation:resolveDisplayName) (from `design/compositions/Profiles.md`), and constructs `invitePath` via [invite path construction](computation:buildInvitePath). It then calls `Notifying.sendInviteBatch` (which validates that every recipient address is a well-formed `@mit.edu` email) with the gathering's `title`, `area`, optional `confirmedVenue`, `startTime`, `endTime`, `cutoffTime`, optional `details` (checked with [text presence check](computation:hasText) from `design/compositions/Tables.md`), `invitePath`, `recipients`, optional `note`, and `now`, returning `sentCount` only after all per-recipient sends finish (or propagating `INVALID_INVITE_EMAIL` or `EMAIL_DELIVERY_FAILED`). Because `Notifying.sendInviteBatch` sends one email per recipient sequentially, a failure mid-batch can leave earlier recipients emailed while returning `EMAIL_DELIVERY_FAILED`; no automatic server retry or idempotency key is maintained, so manual host retry and Brevo acceptance are the operational limit.

```endpoints
Notifications.Inviting.SendInviteEmails at /api/links/send-invites
```

## Automatic table-status updates

Substantial table lifecycle changes notify both the host and seated (or newly promoted) guests best-effort without blocking or failing the triggering action:

- When a host confirms a table, [confirming a table notifies seated guests](reaction:Notifications.Updates.OnTableConfirmed) and [notifies the host](reaction:Notifications.Updates.OnHostTableConfirmed) after `Hosting.confirm` with `CONFIRMED`.
- When a host marks a table booked, [marking a table booked notifies seated guests](reaction:Notifications.Updates.OnTableBooked) and [notifies the host](reaction:Notifications.Updates.OnHostTableBooked) after `Hosting.markBooked` with `BOOKED`.
- When a host cancels a table, [cancelling a table notifies seated guests](reaction:Notifications.Updates.OnTableCancelled) and [notifies the host](reaction:Notifications.Updates.OnHostTableCancelled) after `Hosting.cancel` with `CANCELLED`.
- When a host updates an active table's details or schedule, [updating table details notifies seated guests](reaction:Notifications.Updates.OnTableDetailsUpdated) after `Hosting.updateDetails` with `DETAILS_UPDATED`.
- When a seated guest cancels their reservation and a waitlisted guest is promoted, [waitlist promotion notifies the promoted guest](reaction:Notifications.Updates.OnWaitlistPromoted) after `Reserving.cancel` when `promoted` is present with `PROMOTED`.

For `OnTableConfirmed`, `OnTableBooked`, `OnTableCancelled`, and `OnTableDetailsUpdated`, the reaction binds [current time](computation:now), reads `Hosting._getDetails` for `gathering`, looks up an optional active token via `Linking._getActiveToken` (converting it with [invite path construction](computation:buildInvitePath) when present), and iterates over every seated user returned by `Reserving._getReservedUsers`. For `OnHostTableConfirmed`, `OnHostTableBooked`, and `OnHostTableCancelled`, the reaction reads `host` from `Hosting._getDetails` for `gathering` and targets the host directly. For `OnWaitlistPromoted`, the reaction binds [current time](computation:now), reads `Hosting._getDetails` for `resource`, looks up an optional active token via `Linking._getActiveToken`, and targets `promoted`. In all reactions, each target user's `Setting._getSettings` is checked first; when `statusUpdatesEnabled` is `false`, delivery to that user is skipped without failing or rolling back the triggering table action. Otherwise, the user's `email` and display name are resolved via `Authenticating._getUser`, optional `Profiling._getProfile`, and [display name resolution](computation:resolveDisplayName), and `Notifying.notifyEventUpdate` is called best-effort.

Venue poll additions, votes, or removals (`Polls.*`), `Hosting.setVenue` before booking, and non-promoting `AcceptTable` or `WithdrawTable` flows do not trigger email notifications. Separately, the minute cutoff sweep (`src/cutoffs.ts`) dispatches `Notifying.notifyEventUpdate` with `EXPIRED` to both the host and seated guests when `Hosting.expireUnconfirmed` closes an unconfirmed gathering (never on `closeEnded`), skipping any recipient whose `Setting._getSettings` has `statusUpdatesEnabled` set to `false`. Missing Brevo configuration or delivery errors in `Notifying.notifyEventUpdate` are logged and skipped without retrying or rolling back table state; guests can still inspect current status and download `.ics` or Google Calendar links on the invite page.

## Upcoming deadline and event reminders

On each minute sweep (`src/cutoffs.ts`), `Hosting._getReminderCandidates` queries active gatherings within 24 hours of their `cutoffTime` or `startTime`, and sends best-effort reminders without duplicating any reminder already delivered (`Notifying._hasDelivery` with status `"SENT"` or `"SKIPPED"` for `(scope, kind, recipientEmail)`), gated by gathering and user reminder preferences:

- **Host confirmation reminder (`HOST_CONFIRM_REMINDER`)**: Sent to the host of an `OPEN` gathering when `now < cutoffTime <= now + 24h` and the host's `Setting._getSettings` has `remindersEnabled` set to `true`, reminding them to confirm before RSVPs close.
- **Invited guest RSVP reminder (`RSVP_REMINDER`)**: Sent when the gathering's `rsvpRemindersEnabled` on `Hosting._getReminderCandidates` is `true`, to each unique email previously invited for that gathering (`kind = "INVITE"` in `Notifying._listDeliveries`) when `now < cutoffTime <= now + 24h` for an `OPEN` or `CONFIRMED` gathering whose pool is not locked, excluding the host and any user already holding a seat (`Reserving._getReservedUsers`) or waitlist spot (`Reserving._getWaitlistedUsers`). For each eligible email, `Authenticating._getUserByEmail` checks whether the email belongs to a registered user; if matched and that user's `Setting._getSettings` has `remindersEnabled` set to `false`, delivery to that recipient is skipped (unregistered emails default to enabled).
- **Host booking reminder (`HOST_BOOK_REMINDER`)**: Sent to the host of a `CONFIRMED` gathering when `now < startTime <= now + 24h` and the host's `Setting._getSettings` has `remindersEnabled` set to `true`, reminding them to finalize and mark the reservation booked.
- **Upcoming event reminder (`EVENT_REMINDER`)**: Sent 1 day before `startTime` (`now < startTime <= now + 24h`) to seated guests of `CONFIRMED` or `BOOKED` gatherings and to the host of `BOOKED` gatherings whose `Setting._getSettings` has `remindersEnabled` set to `true`, with `.ics` attachment and Google Calendar link.

```computations
isInviteSendableStatus(status: String) : Flag
  Returns true when status is OPEN or CONFIRMED, otherwise false.

buildInvitePath(token: String) : String
  Returns "/invite/" concatenated with token.

matchesScope(a: String, b: String) : Flag
  Returns true when a equals b, otherwise false.
```
