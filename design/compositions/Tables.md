# Tables

## Creating a table

A signed-in host [creates a table](reaction:Tables.Hosting.CreateTable) by sending their `session` with a title, an area, a start, end, and RSVP cutoff time, a seat `capacity` (open seats besides the host's own), and optionally details, a domain `scope` such as `mit.edu`, a `confirmedVenue`, a dining hall `swipes` policy (`HOST_SWIPES` when the host swipes guests in, `BRING_OWN` when guests bring their own swipe; any other value is rejected as an invalid request), `rsvpRemindersEnabled`, and a label for the first link. Binding [current time](computation:now), the endpoint resolves the host through `Sessioning.current`, refusing `UNKNOWN_SESSION` when the session is not active. It then checks the capacity with [capacity validation](computation:isValidCapacity) before anything is created, answering `INVALID_CAPACITY` for anything other than a whole number from 1 to 50, and checks the optional link label with [label validation](computation:isValidLabel) before anything is created, refusing `INVALID_LABEL` when a supplied label exceeds 80 trimmed characters, so neither refusal leaves a table without a seat pool or an orphaned table without a link. When a scope is given ([text presence check](computation:hasText)), the host must belong to it: `Authenticating._hasDomain` must match, or the endpoint answers `SCOPE_MISMATCH` and creates nothing. The three times are read from ISO strings by [time parsing](computation:parseTime); an unreadable time becomes an invalid date that `Hosting.create` refuses as `INVALID_SCHEDULE`.

`Hosting.create` makes the gathering with optional `rsvpRemindersEnabled` (defaulting to `true` in `Hosting.create` when absent, and refusing `INVALID_DETAILS` when required fields are empty or fields exceed length limits, `INVALID_SCHEDULE`, or `HOST_LIMIT_REACHED`), `Reserving.openPool` opens its pool with the capacity, and `Linking.createLink` issues the first shareable link, labeled with the optional link label. The endpoint returns the `gathering`, the `link`, and its `token`.

A signed-in host can [list their tables](reaction:Tables.Hosting.MyTables). The answer uses the [host's tables](former:Tables.Hosting.HostedTables), every gathering from `Hosting._getHosted` with its identity, title, status, and start time, latest start first.

A signed-in host can [update RSVP reminder settings](reaction:Tables.Hosting.SetRsvpReminders) for one of their tables by sending `session`, `gathering`, and `rsvpRemindersEnabled`. Binding [current time](computation:now), `Sessioning.current` resolves `host` (refusing `UNKNOWN_SESSION`), and `Hosting.setRsvpReminders` enforces host ownership (`NOT_HOST` for unknown gatherings or non-hosts) and active invite-sendable status (`CANNOT_SET_RSVP_REMINDERS` when `BOOKED`, `CLOSED`, or `CANCELLED`) with no partial effect, returning `saved: true` and `rsvpRemindersEnabled` only after `Hosting.setRsvpReminders` succeeds.

A signed-in host can [update details](reaction:Tables.Hosting.UpdateDetails) for an active gathering (`OPEN`, `CONFIRMED`, or `BOOKED`) by sending `session`, `gathering`, `title`, `area`, `startTime`, `endTime`, `cutoffTime`, and optional `confirmedVenue` and `details`. Binding [current time](computation:now), `Sessioning.current` resolves `host` (refusing `UNKNOWN_SESSION`), [time parsing](computation:parseTime) reads `startTime`, `endTime`, and `cutoffTime`, and `Hosting.updateDetails` enforces host ownership (`NOT_HOST`), active-status editability (`CANNOT_EDIT_DETAILS`), field length and non-emptiness (`INVALID_DETAILS`), and schedule ordering (`INVALID_SCHEDULE` unless `cutoffTime <= startTime < endTime` and `now < endTime`) with no partial effect, returning `saved: true` only after `Hosting.updateDetails` succeeds.

```endpoints
Tables.Hosting.CreateTable at /api/tables/create
Tables.Hosting.MyTables at /api/tables/mine
Tables.Hosting.SetRsvpReminders at /api/tables/set-rsvp-reminders
Tables.Hosting.UpdateDetails at /api/tables/update-details
```

## Viewing a table by link

Anyone holding a link token can [view the table](reaction:Tables.Viewing.ViewTable) without signing in. Binding [current time](computation:now), `Linking._resolve` turns an active, unexpired token into its gathering; the endpoint then answers the gathering's details from `Hosting._getDetails` (title, status, times, details, scope, area, confirmed venue, swipe policy, and `rsvpRemindersEnabled`) and the live seat counts from `Reserving._getAvailability` (capacity, reserved count, remaining seats, waitlist count, and whether seats are locked). It also answers the `host` as [a person's first name](former:Tables.Viewing.FirstName), so a guest can see whose table it is before joining: the [first name](computation:firstName) of the host's preferred name from `Profiling._getProfile` when they set one, and otherwise of their account name from `Authenticating._getUser`, never their email. The guests at the table are not named here. A revoked, expired, or made-up token answers `LINK_NOT_FOUND` and reveals nothing about any table.

```endpoints
Tables.Viewing.ViewTable at /api/tables/view
```

## Joining a table

A signed-in guest holding a link can [accept the table](reaction:Tables.Joining.AcceptTable) by sending their `session` and the link `token`. Using the [current time](computation:now), `Sessioning.current` resolves the guest, and `Linking._resolve` turns the token into its gathering. A revoked, expired, or made-up token answers `LINK_NOT_FOUND`. The table's own host answers `OWN_TABLE`, since the host's seat is not part of the pool. The endpoint then reads the gathering's status, cutoff, and scope from `Hosting._getDetails` and whether seats are locked from `Reserving._getAvailability`, and [checks the table still takes guests](computation:isAcceptingGuests): it must be OPEN or CONFIRMED, unlocked, and not past its cutoff, or the endpoint answers `TABLE_CLOSED`. When the table has a scope ([text presence check](computation:hasText)), `Authenticating._hasDomain` must match the guest, or the endpoint answers `SCOPE_MISMATCH`. Otherwise `Inviting.accept` records the acceptance, refusing `ALREADY_ACCEPTED` for a second accept, and `Reserving.claim` gives the guest a seat if one is open and a waitlist place if not, in one atomic step. The answer carries the `gathering` and the guest's `place`, from [a guest's place at a table](former:Tables.Joining.GuestPlace): the `reservation` from `Reserving._getReservation` when seated and the 1-based waitlist `position` from `Reserving._getWaitlistPosition` when waiting, the other one blank.

A guest who accepted can [withdraw](reaction:Tables.Joining.WithdrawTable) by sending their `session` and the `gathering`, after `Sessioning.current` resolves them with the [current time](computation:now). A seated guest's reservation is released first with `Reserving.cancel`, which refuses `CANNOT_CANCEL` once seats are locked and otherwise hands the seat to the first guest on the waitlist in the same step; `Inviting.withdraw` then removes the acceptance. A waitlisted guest leaves the waitlist with `Reserving.leaveWaitlist` before `Inviting.withdraw`, unless seats are locked, which answers `TABLE_CLOSED`. A guest holding neither is passed straight to `Inviting.withdraw`, which refuses `NOT_ACCEPTED` when there is nothing to withdraw. A withdrawn guest can accept again later.

The host can [remove a seated guest](reaction:Tables.Joining.RemoveGuest) by sending their `session`, the `gathering`, and the `guest`, after `Sessioning.current` resolves them with the [current time](computation:now). A caller that `Hosting._getDetails` does not name as the gathering's host is answered `NOT_HOST`, and a `guest` with no reservation from `Reserving._getReservation` is answered `NOT_ACCEPTED`. Otherwise the endpoint looks the reservation up itself and follows the seated guest's own withdrawal: `Reserving.cancel` releases the seat, refusing `CANNOT_CANCEL` once seats are locked and handing the seat to the first waiting guest, and `Inviting.withdraw` removes the acceptance, so the guest's poll votes are cleared and a promoted guest is notified as in any withdrawal. A removed guest can accept again through a link that is still active, so the host revokes the link when the guest should stay out.

Accepting before signing in needs no extra endpoint. The table page sends a signed-out guest to login with a `returnTo` such as `/t/<token>?accept=1`, which `/auth/test-login` and the Petrock flow already carry across the redirect, and the page calls the accept endpoint when the guest lands back on it.

A signed-in viewer can [check their own place](reaction:Tables.Joining.MyPlace) at a table by sending their `session` and the `gathering`, after `Sessioning.current` resolves them with the [current time](computation:now). The answer says whether `Hosting._getDetails` names them as the host (`hosting`), and gives their `place` from [a guest's place at a table](former:Tables.Joining.GuestPlace), so the table page knows whether to show the host's link panel, an Accept button, or a Withdraw button.

```endpoints
Tables.Joining.AcceptTable at /api/tables/accept
Tables.Joining.WithdrawTable at /api/tables/withdraw
Tables.Joining.RemoveGuest at /api/tables/remove-guest
Tables.Joining.MyPlace at /api/tables/place
```

## Sharing links

Only the table's host can manage its links. Each of these endpoints resolves the host through `Sessioning.current` with [current time](computation:now) first, refusing `UNKNOWN_SESSION` when the session is not active. A host can [create another link](reaction:Tables.Sharing.CreateLink) for one of their gatherings with an optional label, for example one per group chat; `Hosting._getDetails` must name the session's user as host, or the endpoint answers `NOT_HOST`, and `Linking.createLink` refuses `INVALID_LABEL` when a supplied label exceeds 80 characters. A host can [list a table's links](reaction:Tables.Sharing.ListLinks) under the same check, answered by [a table's links](former:Tables.Sharing.TableLinks): every link from `Linking._listForTarget` with its identity, token, label, whether it is active, and its expiry, active links first. A host can [revoke a link](reaction:Tables.Sharing.RevokeLink); `Linking.revokeLink` refuses `NOT_CREATOR` for anyone but the link's creator, and a revoked link stops resolving while the table's other links keep working. A host can also [activate a link](reaction:Tables.Sharing.ActivateLink) by sending their `session` and `link`; after `Sessioning.current` resolves the host, `Linking.activateLink` refuses `NOT_CREATOR` for an unknown link or anyone other than the link's creator with no partial effect, and otherwise sets the link active (idempotently if already active) so unexpired tokens resolve again, returning `activated: true`.

```endpoints
Tables.Sharing.CreateLink at /api/links/create
Tables.Sharing.ListLinks at /api/links/list
Tables.Sharing.RevokeLink at /api/links/revoke
Tables.Sharing.ActivateLink at /api/links/activate
```

```computations
hasText(value?: String) : Flag
  Returns true when an optional string is supplied and not blank, otherwise false.

isValidCapacity(capacity?: Number) : Flag
  Returns true when capacity is a whole number from 1 to 50, otherwise false.

isValidLabel(label?: String) : Flag
  Returns true when label is absent or trimmed label is at most 80 characters, otherwise false.

firstName(preferredName?: String, accountName?: String) : String
  Returns the first word of preferredName when it is not blank and not an email address, otherwise the first word of accountName under the same rule, otherwise "Someone". A trailing comma, semicolon, or colon is dropped.

isAcceptingGuests(status: String, locked: Flag, cutoffTime: DateTime, now: DateTime) : Flag
  Returns true when status is OPEN or CONFIRMED, locked is false, and now is not after cutoffTime, otherwise false.
```
