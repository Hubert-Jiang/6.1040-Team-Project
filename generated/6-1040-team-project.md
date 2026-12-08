<!-- Generated from the 6.1040 Team Project assembly. Do not edit. -->
<!-- Manifest producer: @mit-sdg/sync-engine@1.2.0; concept specification: sync-engine.concept-specification@1; renderer: @mit-sdg/sync-engine@1.2.0. -->

# 6.1040 Team Project — assembled read-back

_Assembled by sync-engine from registered concepts and composition. Edit the concept_
_specifications and composition source, then regenerate this file._

## Concepts

### Authenticating

Defined in [Authenticating](../design/concepts/Authenticating.md), line 1.

#### Actions

- `authenticate(externalId: String, email: String, name?: String, affiliation?: String) : returns (user: User)`
  - Refuses `INVALID_IDENTITY`: A valid external identifier and email address are required.
  - Refuses `EMAIL_CONFLICT`: That email address is already linked to another external identity.
- `beginOidc(returnTo: String, now: DateTime) : returns (state: String)`
  - Refuses `INVALID_RETURN_TO`: Return path must be a relative application path.
- `consumeOidc(state: String, now: DateTime) : returns (returnTo: String)`
  - Refuses `INVALID_STATE`: Login state is invalid or has expired; please try signing in again.
- `verifyOidcCode(code: String) : returns (externalId: String, email: String, name?: String, affiliation?: String)`
  - Refuses `OIDC_EXCHANGE_FAILED`: Could not verify identity with MIT Touchstone via Petrock.

#### Queries

- `_getUser(user: User) : optional (externalId: String, email: String, domain: String, name?: String, affiliation?: String)`
- `_getUserByEmail(email: String) : optional (user: User, externalId: String, domain: String, name?: String, affiliation?: String)`
- `_hasDomain(user: User, domain: String) : one (matches: Flag)`

#### Instances

- `Authenticating` — instance of `Authenticating` — [Application Types and Instances](../design/types.md), line 7.

### Hosting

Defined in [Hosting](../design/concepts/Hosting.md), line 1.

#### Actions

- `create(host: Host, title: String, startTime: DateTime, endTime: DateTime, cutoffTime: DateTime, details?: String, scope?: String, area: String, confirmedVenue?: String, swipes?: SwipePolicy, rsvpRemindersEnabled?: Flag, now: DateTime) : returns (gathering: Gathering)`
  - Refuses `INVALID_DETAILS`: Gathering title and area must be non-empty, title, area, scope, and confirmedVenue must be at most 100 characters, and details must be at most 300 characters.
  - Refuses `INVALID_SCHEDULE`: Gathering requires valid future cutoff, start, and end times.
  - Refuses `HOST_LIMIT_REACHED`: You already have the maximum number of active unbooked gatherings.
- `confirm(gathering: Gathering, host: Host, now: DateTime) : returns ()`
  - Refuses `NOT_HOST`: Only the gathering's host can confirm it.
  - Refuses `CANNOT_CONFIRM`: This gathering can no longer be confirmed.
- `setVenue(gathering: Gathering, confirmedVenue: String) : returns ()`
  - Refuses `INVALID_DETAILS`: Confirmed venue must be non-empty and at most 100 characters.
  - Refuses `CANNOT_SET_VENUE`: Venue can only be set on an open or confirmed gathering.
- `setRsvpReminders(gathering: Gathering, host: Host, rsvpRemindersEnabled: Flag) : returns ()`
  - Refuses `NOT_HOST`: Only the gathering's host can update RSVP reminder settings.
  - Refuses `CANNOT_SET_RSVP_REMINDERS`: RSVP reminder settings can only be updated on an open or confirmed gathering.
- `updateDetails(gathering: Gathering, host: Host, title: String, area: String, startTime: DateTime, endTime: DateTime, cutoffTime: DateTime, confirmedVenue?: String, details?: String, now: DateTime) : returns ()`
  - Refuses `NOT_HOST`: Only the gathering's host can update this gathering's details.
  - Refuses `CANNOT_EDIT_DETAILS`: Details can only be edited on an open, confirmed, or booked gathering.
  - Refuses `INVALID_DETAILS`: Gathering title and area must be non-empty, title, area, and confirmedVenue must be at most 100 characters, and details must be at most 300 characters.
  - Refuses `INVALID_SCHEDULE`: Gathering requires a future end time with cutoff <= start < end.
- `markBooked(gathering: Gathering, host: Host) : returns ()`
  - Refuses `NOT_HOST`: Only the gathering's host can mark it booked.
  - Refuses `CANNOT_BOOK`: Confirm the gathering and set a venue before marking it booked.
- `cancel(gathering: Gathering, host: Host, now: DateTime) : returns ()`
  - Refuses `NOT_HOST`: Only the gathering's host can cancel this gathering.
  - Refuses `CANNOT_CANCEL`: This gathering has already ended or been cancelled.
- `expireUnconfirmed(gathering: Gathering, now: DateTime) : returns ()`
- `closeEnded(gathering: Gathering, now: DateTime) : returns ()`

#### Queries

- `_getDetails(gathering: Gathering) : optional (host: Host, title: String, status: GatheringStatus, startTime: DateTime, endTime: DateTime, cutoffTime: DateTime, details?: String, scope?: String, area: String, confirmedVenue?: String, swipes?: SwipePolicy, rsvpRemindersEnabled: Flag)`
- `_getHosted(host: Host) : many (gathering: Gathering, title: String, status: GatheringStatus, startTime: DateTime)`
- `_getPastCutoff(now: DateTime) : many (gathering: Gathering, status: GatheringStatus)`
- `_getEnded(now: DateTime) : many (gathering: Gathering)`
- `_getReminderCandidates(now: DateTime, horizon: DateTime) : many (gathering: Gathering, host: Host, title: String, status: GatheringStatus, area: String, confirmedVenue?: String, startTime: DateTime, endTime: DateTime, cutoffTime: DateTime, rsvpRemindersEnabled: Flag)`

#### Instances

- `Hosting` — instance of `Hosting` — [Application Types and Instances](../design/types.md), line 10.
  - `Host` is `Authenticating.User` — [Application Types and Instances](../design/types.md), line 11.

### Inviting

Defined in [Inviting](../design/concepts/Inviting.md), line 1.

#### Actions

- `accept(event: Event, guest: Guest) : returns (acceptance: Acceptance)`
  - Refuses `ALREADY_ACCEPTED`: You have already accepted this invitation.
- `withdraw(event: Event, guest: Guest) : returns ()`
  - Refuses `NOT_ACCEPTED`: You have not accepted this invitation.
- `deferAccept(event: Event, pendingKey: String) : returns ()`
  - Refuses `INVALID_PENDING_KEY`: A non-empty pending key is required.
- `clearPending(event: Event, pendingKey: String) : returns ()`

#### Queries

- `_isAccepted(event: Event, guest: Guest) : one (accepted: Flag)`
- `_getAcceptedGuests(event: Event) : many (guest: Guest)`
- `_getPendingForKey(pendingKey: String) : many (event: Event)`

#### Instances

- `Inviting` — instance of `Inviting` — [Application Types and Instances](../design/types.md), line 18.
  - `Event` is `Hosting.Gathering` — [Application Types and Instances](../design/types.md), line 19.
  - `Guest` is `Authenticating.User` — [Application Types and Instances](../design/types.md), line 20.

### Linking

Defined in [Linking](../design/concepts/Linking.md), line 1.

#### Actions

- `createLink(target: Target, creator: Creator, label?: String, expiresAt?: DateTime, now: DateTime) : returns (link: Link, token: String)`
  - Refuses `INVALID_EXPIRY`: Link expiration must be in the future.
  - Refuses `INVALID_LABEL`: Link label must be 80 characters or fewer.
- `revokeLink(link: Link, creator: Creator) : returns ()`
  - Refuses `NOT_CREATOR`: Only the link creator can revoke this link.
- `activateLink(link: Link, creator: Creator) : returns ()`
  - Refuses `NOT_CREATOR`: Only the link creator can activate this link.
- `revokeAllForTarget(target: Target) : returns ()`

#### Queries

- `_resolve(token: String, now: DateTime) : optional (target: Target, link: Link)`
- `_getActiveToken(target: Target, now: DateTime) : optional (token: String)`
- `_listForTarget(target: Target) : many (link: Link, token: String, label?: String, active: Flag, expiresAt?: DateTime)`

#### Instances

- `Linking` — instance of `Linking` — [Application Types and Instances](../design/types.md), line 15.
  - `Creator` is `Authenticating.User` — [Application Types and Instances](../design/types.md), line 17.
  - `Target` is `Hosting.Gathering` — [Application Types and Instances](../design/types.md), line 16.

### Notifying

Defined in [Notifying](../design/concepts/Notifying.md), line 1.

#### Actions

- `sendInviteBatch(scope: Scope, sender: Sender, senderName: String, eventTitle: String, area: String, confirmedVenue?: String, startTime: DateTime, endTime: DateTime, cutoffTime: DateTime, details?: String, invitePath: String, recipients: RecipientList, note?: String, now: DateTime) : returns (sentCount: Number)`
  - Refuses `INVALID_INVITE_EMAIL`: Provide 1 to 20 valid recipient names and @mit.edu email addresses, with an optional note of at most 300 characters.
  - Refuses `EMAIL_DELIVERY_FAILED`: Could not send invite emails right now; please try again.
- `notifyEventUpdate(scope: Scope, recipientEmail: String, recipientName: String, updateKind: UpdateKind, eventTitle: String, area: String, confirmedVenue?: String, startTime: DateTime, endTime: DateTime, cutoffTime?: DateTime, invitePath?: String, now: DateTime) : returns ()`

#### Queries

- `_listDeliveries(scope: Scope) : many (delivery: Delivery, kind: String, recipientEmail: String, recipientName: String, status: String, createdAt: DateTime)`
- `_hasDelivery(scope: Scope, kind: String, recipientEmail: String) : one (delivered: Flag)`

#### Instances

- `Notifying` — instance of `Notifying` — [Application Types and Instances](../design/types.md), line 26.
  - `Scope` is `Hosting.Gathering` — [Application Types and Instances](../design/types.md), line 27.
  - `Sender` is `Authenticating.User` — [Application Types and Instances](../design/types.md), line 28.

### Polling

Defined in [Polling](../design/concepts/Polling.md), line 1.

#### Actions

- `addOption(scope: Scope, label: String, proposedBy: Participant, now: DateTime) : returns (option: Option)`
  - Refuses `INVALID_OPTION`: Poll option label must be between 1 and 100 non-whitespace characters.
  - Refuses `DUPLICATE_OPTION`: An option with that name already exists in this poll.
  - Refuses `OPTION_LIMIT_REACHED`: A poll can have at most 20 options.
- `castVote(scope: Scope, option: Option, voter: Participant) : returns ()`
  - Refuses `NO_SUCH_OPTION`: Poll option not found in this scope.
- `retractVote(scope: Scope, option: Option, voter: Participant) : returns ()`
- `clearVote(scope: Scope, voter: Participant) : returns ()`
- `removeOption(scope: Scope, option: Option) : returns ()`
  - Refuses `NO_SUCH_OPTION`: Poll option not found in this scope.

#### Queries

- `_listOptions(scope: Scope) : many (option: Option, label: String, proposedBy: Participant, createdAt: DateTime)`
- `_getOption(option: Option) : optional (scope: Scope, label: String, proposedBy: Participant)`
- `_getVoteCount(option: Option) : one (voteCount: Number)`
- `_hasVoted(option: Option, voter: Participant) : one (voted: Flag)`
- `_getOptionLabels(scope: Scope) : one (labels: OptionLabels)`

#### Instances

- `Polling` — instance of `Polling` — [Application Types and Instances](../design/types.md), line 23.
  - `Participant` is `Authenticating.User` — [Application Types and Instances](../design/types.md), line 25.
  - `Scope` is `Hosting.Gathering` — [Application Types and Instances](../design/types.md), line 24.

### Profiling

Defined in [Profiling](../design/concepts/Profiling.md), line 1.

#### Actions

- `setProfile(user: User, preferredName?: String, dietaryRestrictions: DietaryTagSet, budgetPreferences: BudgetTierSet, walkPreferenceMinutes?: Number, cuisinePreferences: CuisineSet, notes?: String, allergies?: String) : returns ()`
  - Refuses `INVALID_DISTANCE`: Preferred travel time must be a positive number up to 1440 minutes.
  - Refuses `INVALID_PROFILE`: Profile contains an invalid dietary tag, budget tier, or text exceeding length limits.
- `clearProfile(user: User) : returns ()`

#### Queries

- `_getProfile(user: User) : optional (preferredName?: String, dietaryRestrictions: DietaryTagSet, budgetPreferences: BudgetTierSet, walkPreferenceMinutes?: Number, cuisinePreferences: CuisineSet, notes?: String, allergies?: String)`

#### Instances

- `Profiling` — instance of `Profiling` — [Application Types and Instances](../design/types.md), line 21.
  - `User` is `Authenticating.User` — [Application Types and Instances](../design/types.md), line 22.

### Reserving

Defined in [Reserving](../design/concepts/Reserving.md), line 1.

#### Actions

- `openPool(resource: Resource, capacity: Number) : returns ()`
  - Refuses `INVALID_POOL`: A reservation pool requires a unique resource and capacity of at least 1.
- `reserve(resource: Resource, user: User) : returns (reservation: Reservation)`
  - Refuses `POOL_CLOSED`: Reservations are locked for this resource.
  - Refuses `ALREADY_RESERVED`: You already hold a reservation for this resource.
  - Refuses `POOL_FULL`: All spots are currently reserved; you may join the waitlist.
- `joinWaitlist(resource: Resource, user: User) : returns ()`
  - Refuses `POOL_CLOSED`: The waitlist is locked for this resource.
  - Refuses `SPOTS_AVAILABLE`: Spots are still open; reserve directly.
  - Refuses `ALREADY_IN_POOL`: You already hold a reservation or waitlist spot.
- `claim(resource: Resource, user: User) : returns (reservation?: Reservation, position?: Number)`
  - Refuses `POOL_CLOSED`: Reservations are locked for this resource.
  - Refuses `ALREADY_IN_POOL`: You already hold a reservation or waitlist spot.
- `cancel(reservation: Reservation) : returns (resource: Resource, user: User, promoted?: User)`
  - Refuses `NO_SUCH_RESERVATION`: Reservation not found.
  - Refuses `CANNOT_CANCEL`: Reservations are locked and can no longer be cancelled.
- `leaveWaitlist(resource: Resource, user: User) : returns ()`
- `lock(resource: Resource) : returns ()`

#### Queries

- `_getAvailability(resource: Resource) : optional (capacity: Number, reservedCount: Number, remaining: Number, waitlistCount: Number, locked: Flag)`
- `_hasReservation(resource: Resource, user: User) : one (reserved: Flag)`
- `_getReservation(resource: Resource, user: User) : optional (reservation: Reservation)`
- `_getReservedUsers(resource: Resource) : many (user: User)`
- `_getPlacesOf(user: User) : many (resource: Resource, seated: Flag)`
- `_getWaitlistPosition(resource: Resource, user: User) : optional (position: Number)`
- `_getWaitlistedUsers(resource: Resource) : many (user: User)`

#### Instances

- `Reserving` — instance of `Reserving` — [Application Types and Instances](../design/types.md), line 12.
  - `Resource` is `Hosting.Gathering` — [Application Types and Instances](../design/types.md), line 13.
  - `User` is `Authenticating.User` — [Application Types and Instances](../design/types.md), line 14.

### Sessioning

Defined in [Sessioning](../design/concepts/Sessioning.md), line 1.

#### Actions

- `start(subject: Subject, lifetime: Number, now: DateTime) : returns (session: Session, expiresAt: DateTime)`
  - Refuses `INVALID_SESSION_LIFETIME`: A session lifetime must be a positive number of milliseconds.
- `current(session: Session, now: DateTime) : returns (subject: Subject)`
  - Refuses `UNKNOWN_SESSION`: This session is not active.
- `end(session: Session, now: DateTime) : returns (ended: Flag)`
  - Refuses `UNKNOWN_SESSION`: This session is not active.

#### Queries

- `_active(session: Session, now: DateTime) : optional (subject: Subject, expiresAt: DateTime)`

#### Instances

- `Sessioning` — instance of `Sessioning` — [Application Types and Instances](../design/types.md), line 8.
  - `Subject` is `Authenticating.User` — [Application Types and Instances](../design/types.md), line 9.

### Setting

Defined in [Setting](../design/concepts/Setting.md), line 1.

#### Actions

- `setSettings(user: User, statusUpdatesEnabled: Flag, remindersEnabled: Flag) : returns ()`
  - Refuses `INVALID_SETTINGS`: Notification and reminder preferences must be boolean flags.

#### Queries

- `_getSettings(user: User) : one (statusUpdatesEnabled: Flag, remindersEnabled: Flag)`

#### Instances

- `Setting` — instance of `Setting` — [Application Types and Instances](../design/types.md), line 29.
  - `User` is `Authenticating.User` — [Application Types and Instances](../design/types.md), line 30.

## Computations

- `buildInvitePath(token: String) : String` — [Notifications](../design/compositions/Notifications.md), line 42.
- `buildPetrockAuthUrl(state: String) : String` — [Auth](../design/compositions/Auth.md), line 39.
- `canRemovePollOption(hosting: Flag, proposedBy: String, viewer: String) : Flag` — [Polls](../design/compositions/Polls.md), line 70.
- `firstName(preferredName?: String, accountName?: String) : String` — [Tables](../design/compositions/Tables.md), line 70.
- `hasSession(session?: String) : Flag` — [Auth](../design/compositions/Auth.md), line 33.
- `hasText(value?: String) : Flag` — [Tables](../design/compositions/Tables.md), line 61.
- `isAcceptingGuests(status: String, locked: Flag, cutoffTime: DateTime, now: DateTime) : Flag` — [Tables](../design/compositions/Tables.md), line 73.
- `isActiveTableStatus(status: String) : Flag` — [Profiles](../design/compositions/Profiles.md), line 33.
- `isInviteSendableStatus(status: String) : Flag` — [Notifications](../design/compositions/Notifications.md), line 39.
- `isPollOpen(status: String, confirmedVenue?: String) : Flag` — [Polls](../design/compositions/Polls.md), line 61.
- `isSupplied(value?: String) : Flag` — [Settings](../design/compositions/Settings.md), line 17.
- `isValidCapacity(capacity?: Number) : Flag` — [Tables](../design/compositions/Tables.md), line 64.
- `isValidLabel(label?: String) : Flag` — [Tables](../design/compositions/Tables.md), line 67.
- `matchesScope(a: String, b: String) : Flag` — [Notifications](../design/compositions/Notifications.md), line 45.
- `matchesUser(a: String, b: String) : Flag` — [Polls](../design/compositions/Polls.md), line 58.
- `normalizeReturnTo(raw?: String) : String` — [Auth](../design/compositions/Auth.md), line 36.
- `now() : DateTime` — [Auth](../design/compositions/Auth.md), line 27.
- `parseTime(raw: String) : DateTime` — [Gatherings](../design/compositions/Gatherings.md), line 33.
- `resolveDisplayName(preferredName?: String, accountName?: String, email: String) : String` — [Profiles](../design/compositions/Profiles.md), line 30.
- `searchVenues(query?: String, area: String) : VenueList` — [Polls](../design/compositions/Polls.md), line 64.
- `sessionLifetimeMs() : Number` — [Auth](../design/compositions/Auth.md), line 30.
- `suggestVenues(title: String, area: String, diners?: DinerList, existingOptions?: OptionLabels) : (queries: QueryList, venues: VenueList)` — [Polls](../design/compositions/Polls.md), line 67.
- `testAccountAffiliation(account?: String) : String` — [Auth](../design/compositions/Auth.md), line 54.
- `testAccountEmail(account?: String) : String` — [Auth](../design/compositions/Auth.md), line 48.
- `testAccountExternalId(account?: String) : String` — [Auth](../design/compositions/Auth.md), line 45.
- `testAccountName(account?: String) : String` — [Auth](../design/compositions/Auth.md), line 51.
- `testLoginEnabled() : Flag` — [Auth](../design/compositions/Auth.md), line 42.

## Formers

_Formers name result shapes evaluated when asked. The source former owns_
_the authored explanation; this section records the generated shape._

### a guest's place at a table

Authored path: `Tables.Joining.GuestPlace`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 40.

```former
Former "a guest's place at a table" — inputs (gathering, guest); bindings (reservation, position); promises exactly one record — forms:
  a record of
    where whether Reserving._getReservation (resource: gathering, user: guest) has (reservation)
    where whether Reserving._getWaitlistPosition (resource: gathering, user: guest) has (position)
    position
    reservation
```

### a participant's profile

Authored path: `Profiles.Table.ParticipantProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 21.

```former
Former "a participant's profile" — inputs (user); bindings (email, accountName, displayName, preferredName, dietaryRestrictions, budgetPreferences, walkPreferenceMinutes, cuisinePreferences, notes, allergies); promises exactly one record — forms:
  a record of
    where Authenticating._getUser (user) has (email)
    where whether Authenticating._getUser (user) has (name: accountName)
    where whether Profiling._getProfile (user) has (allergies, budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, preferredName, walkPreferenceMinutes)
    where displayName is resolveDisplayName (accountName, email, preferredName)
    allergies
    budgetPreferences
    cuisinePreferences
    dietaryRestrictions
    displayName
    notes
    preferredName
    user
    walkPreferenceMinutes
```

### a person's first name

Authored path: `Tables.Viewing.FirstName`.
- Covered by [Tables](../design/compositions/Tables.md), line 24.

```former
Former "a person's first name" — inputs (user); bindings (accountName, preferredName, name); promises exactly one record — forms:
  a record of
    where Authenticating._getUser (user)
    where whether Authenticating._getUser (user) has (name: accountName)
    where whether Profiling._getProfile (user) has (preferredName)
    where name is firstName (accountName, preferredName)
    name
```

### a table's links

Authored path: `Tables.Sharing.TableLinks`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.

```former
Former "a table's links" — inputs (gathering); bindings (link, token, label, active, expiresAt); promises exactly one record — forms:
  a record of
    links: each Linking._listForTarget (target: gathering) has (active, expiresAt, label, link, token)
      form a record of
        active
        expiresAt
        label
        link
        token
```

### the gatherings hosted by (host)

Authored path: `Gatherings.Viewing.Hosted`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 9.

```former
Former "the gatherings hosted by (host)" — inputs (host); bindings (gathering, title, status, startTime); promises exactly one record — forms:
  a record of
    tables: each Hosting._getHosted (host) has (gathering, startTime, status, title)
      form a record of
        gathering
        startTime
        status
        title
```

### the gatherings joined by (guest)

Authored path: `Gatherings.Viewing.Joined`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 9.

```former
Former "the gatherings joined by (guest)" — inputs (guest, now); bindings (gathering, seated, title, status, startTime, token); promises exactly one record — forms:
  a record of
    tables: each Reserving._getPlacesOf (user: guest) has (resource: gathering, seated)
      where Hosting._getDetails (gathering) has (startTime, status, title)
      where Linking._getActiveToken (now, target: gathering) has (token)
      form a record of
        gathering
        seated
        startTime
        status
        title
        token
```

### the host's tables

Authored path: `Tables.Hosting.HostedTables`.
- Covered by [Tables](../design/compositions/Tables.md), line 9.

```former
Former "the host's tables" — inputs (host); bindings (gathering, title, status, startTime); promises exactly one record — forms:
  a record of
    tables: each Hosting._getHosted (host) has (gathering, startTime, status, title)
      form a record of
        gathering
        startTime
        status
        title
```

### the poll options

Authored path: `Polls.Viewing.PollOptions`.
- Covered by [Polls](../design/compositions/Polls.md), line 7.

```former
Former "the poll options" — inputs (gathering, hosting, viewer); bindings (option, label, proposedBy, voteCount, voted, canRemove); promises exactly one record — forms:
  each Polling._listOptions (scope: gathering) has (label, option, proposedBy)
    where Polling._getVoteCount (option) has (voteCount)
    where Polling._hasVoted (option, voter: viewer) has (voted)
    where canRemove is canRemovePollOption (hosting, proposedBy, viewer)
    form a record of
      canRemove
      label
      option
      voteCount
      voted
```

### the seated tablemates

Authored path: `Profiles.Table.SeatedProfiles`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 21.

```former
Former "the seated tablemates" — inputs (gathering); bindings (user); promises exactly one record — forms:
  each Reserving._getReservedUsers (resource: gathering) has (user)
    form a record of
      … former "a participant's profile" with (user)
```

### the seated tablemates with emails

Authored path: `Profiles.Table.SeatedContacts`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 21.

```former
Former "the seated tablemates with emails" — inputs (gathering); bindings (user, email); promises exactly one record — forms:
  each Reserving._getReservedUsers (resource: gathering) has (user)
    where Authenticating._getUser (user) has (email)
    form a record of
      email
      … former "a participant's profile" with (user)
```

### the venues near a gathering

Authored path: `Polls.Searching.NearbyVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 28.

```former
Former "the venues near a gathering" — inputs (gathering, query); bindings (area, venues); promises exactly one record — forms:
  a record of
    where Hosting._getDetails (gathering) has (area)
    where venues is searchVenues (area, query)
    venues
```

### the venues suggested for a gathering

Authored path: `Polls.Searching.GroupVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 32.

```former
Former "the venues suggested for a gathering" — inputs (gathering, diners); bindings (title, area, existingOptions, queries, venues); promises exactly one record — forms:
  a record of
    where Hosting._getDetails (gathering) has (area, title)
    where Polling._getOptionLabels (scope: gathering) has (labels: existingOptions)
    where (queries, venues) is suggestVenues (area, diners, existingOptions, title)
    queries
    venues
```

## Reactions

### Auth.Demo.TestLogin

Authored path: `Auth.Demo.TestLogin`.
- Covered by [Auth](../design/compositions/Auth.md), line 11.
- Covered by [Auth](../design/compositions/Auth.md), line 20.

```reaction
when RequestBoundary.request (account, path: "/auth/test-login", requestId, returnTo)
where
  enabled is testLoginEnabled
  enabled is among [true]
  now is now
  lifetime is sessionLifetimeMs
  safeReturnTo is normalizeReturnTo (raw: returnTo)
  externalId is testAccountExternalId (account)
  email is testAccountEmail (account)
  name is testAccountName (account)
  affiliation is testAccountAffiliation (account)
then
  Authenticating.authenticate (affiliation, email, externalId, name)
```

### Auth.Demo.TestLogin#2

Authored path: `Auth.Demo.TestLogin`.
- Covered by [Auth](../design/compositions/Auth.md), line 11.
- Covered by [Auth](../design/compositions/Auth.md), line 20.

```reaction
when Authenticating.authenticate (affiliation, email, externalId, name, user), asked by Auth.Demo.TestLogin
where
  Authenticating._getUser (user) has (affiliation: resolvedAffiliation, domain, email: resolvedEmail, name: resolvedName)
  now is now
  lifetime is sessionLifetimeMs
then
  Sessioning.start (lifetime, now, subject: user)
```

### Auth.Demo.TestLogin#3

Authored path: `Auth.Demo.TestLogin`.
- Covered by [Auth](../design/compositions/Auth.md), line 11.
- Covered by [Auth](../design/compositions/Auth.md), line 20.

```reaction
when Sessioning.start (lifetime, now, subject: user, session), asked by Auth.Demo.TestLogin#2
where
  Authenticating._getUser (user) has (affiliation: resolvedAffiliation, domain, email: resolvedEmail, name: resolvedName)
  earlier, RequestBoundary.request (account, path: "/auth/test-login", requestId, returnTo)
  safeReturnTo is normalizeReturnTo (raw: returnTo)
then
  RequestBoundary.respond (affiliation: resolvedAffiliation, domain, email: resolvedEmail, name: resolvedName, requestId, returnTo: safeReturnTo, session, user)
```

### Auth.Demo.TestLoginDisabled

Authored path: `Auth.Demo.TestLoginDisabled`.
- Covered by [Auth](../design/compositions/Auth.md), line 11.
- Covered by [Auth](../design/compositions/Auth.md), line 21.

```reaction
when RequestBoundary.request (path: "/auth/test-login", requestId, returnTo)
where
  enabled is testLoginEnabled
  enabled is among [false]
then
  RequestBoundary.respond (error: "TEST_LOGIN_DISABLED", requestId)
```

### Auth.Petrock.Callback

Authored path: `Auth.Petrock.Callback`.
- Covered by [Auth](../design/compositions/Auth.md), line 7.
- Covered by [Auth](../design/compositions/Auth.md), line 19.

```reaction
when RequestBoundary.request (code, path: "/auth/petrock/callback", requestId, state)
where
  now is now
  lifetime is sessionLifetimeMs
then
  Authenticating.consumeOidc (now, state)
```

### Auth.Petrock.Callback#2

Authored path: `Auth.Petrock.Callback`.
- Covered by [Auth](../design/compositions/Auth.md), line 7.
- Covered by [Auth](../design/compositions/Auth.md), line 19.

```reaction
when Authenticating.consumeOidc (now, state, returnTo), asked by Auth.Petrock.Callback
where
  earlier, RequestBoundary.request (code, path: "/auth/petrock/callback", requestId, state)
then
  Authenticating.verifyOidcCode (code)
```

### Auth.Petrock.Callback#3

Authored path: `Auth.Petrock.Callback`.
- Covered by [Auth](../design/compositions/Auth.md), line 7.
- Covered by [Auth](../design/compositions/Auth.md), line 19.

```reaction
when Authenticating.verifyOidcCode (code, affiliation, email, externalId, name), asked by Auth.Petrock.Callback#2
then
  Authenticating.authenticate (affiliation, email, externalId, name)
```

### Auth.Petrock.Callback#4

Authored path: `Auth.Petrock.Callback`.
- Covered by [Auth](../design/compositions/Auth.md), line 7.
- Covered by [Auth](../design/compositions/Auth.md), line 19.

```reaction
when Authenticating.authenticate (affiliation, email, externalId, name, user), asked by Auth.Petrock.Callback#3
where
  Authenticating._getUser (user) has (affiliation: resolvedAffiliation, domain, email: resolvedEmail, name: resolvedName)
  earlier, Authenticating.consumeOidc (now, state, returnTo), asked by Auth.Petrock.Callback
  lifetime is sessionLifetimeMs
then
  Sessioning.start (lifetime, now, subject: user)
```

### Auth.Petrock.Callback#5

Authored path: `Auth.Petrock.Callback`.
- Covered by [Auth](../design/compositions/Auth.md), line 7.
- Covered by [Auth](../design/compositions/Auth.md), line 19.

```reaction
when Sessioning.start (lifetime, now, subject: user, session), asked by Auth.Petrock.Callback#4
where
  Authenticating._getUser (user) has (affiliation: resolvedAffiliation, domain, email: resolvedEmail, name: resolvedName)
  earlier, Authenticating.consumeOidc (now, state, returnTo), asked by Auth.Petrock.Callback
  earlier, RequestBoundary.request (code, path: "/auth/petrock/callback", requestId, state)
then
  RequestBoundary.respond (affiliation: resolvedAffiliation, domain, email: resolvedEmail, name: resolvedName, requestId, returnTo, session, user)
```

### Auth.Petrock.Start

Authored path: `Auth.Petrock.Start`.
- Covered by [Auth](../design/compositions/Auth.md), line 5.
- Covered by [Auth](../design/compositions/Auth.md), line 18.

```reaction
when RequestBoundary.request (path: "/auth/petrock/start", requestId, returnTo)
where
  now is now
  safeReturnTo is normalizeReturnTo (raw: returnTo)
then
  Authenticating.beginOidc (now, returnTo: safeReturnTo)
```

### Auth.Petrock.Start#2

Authored path: `Auth.Petrock.Start`.
- Covered by [Auth](../design/compositions/Auth.md), line 5.
- Covered by [Auth](../design/compositions/Auth.md), line 18.

```reaction
when Authenticating.beginOidc (now, returnTo: safeReturnTo, state), asked by Auth.Petrock.Start
where
  authorizationUrl is buildPetrockAuthUrl (state)
  earlier, RequestBoundary.request (path: "/auth/petrock/start", requestId, returnTo)
then
  RequestBoundary.respond (authorizationUrl, requestId)
```

### Auth.Session.Logout

Authored path: `Auth.Session.Logout`.
- Covered by [Auth](../design/compositions/Auth.md), line 15.
- Covered by [Auth](../design/compositions/Auth.md), line 23.

```reaction
when RequestBoundary.request (path: "/auth/logout", requestId, session)
where
  now is now
then
  Sessioning.end (now, session)
```

### Auth.Session.Logout#2

Authored path: `Auth.Session.Logout`.
- Covered by [Auth](../design/compositions/Auth.md), line 15.
- Covered by [Auth](../design/compositions/Auth.md), line 23.

```reaction
when Sessioning.end (now, session, ended), asked by Auth.Session.Logout
where
  earlier, RequestBoundary.request (path: "/auth/logout", requestId, session)
then
  RequestBoundary.respond (ended, requestId)
```

### Auth.Session.Me:authenticated

Authored path: `Auth.Session.Me`.
- Covered by [Auth](../design/compositions/Auth.md), line 15.
- Covered by [Auth](../design/compositions/Auth.md), line 22.

```reaction
when RequestBoundary.request (path: "/auth/me", requestId, session)
where
  sessionPresent is hasSession (session)
  sessionPresent is among [true]
  testLoginEnabled is testLoginEnabled
  now is now
  Sessioning._active (now, session) has (subject: user)
  Authenticating._getUser (user) has (affiliation, domain, email, name)
then
  RequestBoundary.respond (affiliation, authenticated: true, domain, email, name, requestId, testLoginEnabled, user)
```

### Auth.Session.Me:session-inactive

Authored path: `Auth.Session.Me`.
- Covered by [Auth](../design/compositions/Auth.md), line 15.
- Covered by [Auth](../design/compositions/Auth.md), line 22.

```reaction
when RequestBoundary.request (path: "/auth/me", requestId, session)
where
  sessionPresent is hasSession (session)
  sessionPresent is among [true]
  testLoginEnabled is testLoginEnabled
  now is now
  no Sessioning._active (now, session)
then
  RequestBoundary.respond (authenticated: false, requestId, testLoginEnabled)
```

### Auth.Session.Me:session-missing

Authored path: `Auth.Session.Me`.
- Covered by [Auth](../design/compositions/Auth.md), line 15.
- Covered by [Auth](../design/compositions/Auth.md), line 22.

```reaction
when RequestBoundary.request (path: "/auth/me", requestId, session)
where
  sessionPresent is hasSession (session)
  sessionPresent is among [false]
  testLoginEnabled is testLoginEnabled
then
  RequestBoundary.respond (authenticated: false, requestId, testLoginEnabled)
```

### Auth.Session.Me:user-missing

Authored path: `Auth.Session.Me`.
- Covered by [Auth](../design/compositions/Auth.md), line 15.
- Covered by [Auth](../design/compositions/Auth.md), line 22.

```reaction
when RequestBoundary.request (path: "/auth/me", requestId, session)
where
  sessionPresent is hasSession (session)
  sessionPresent is among [true]
  testLoginEnabled is testLoginEnabled
  now is now
  Sessioning._active (now, session) has (subject: user)
  no Authenticating._getUser (user)
then
  RequestBoundary.respond (authenticated: false, requestId, testLoginEnabled)
```

### DeliverFaultToAsker

```reaction
when any action is faulted, not asked by DeliverFaultToAsker
where
  earlier, RequestBoundary.request (requestId)
then
  RequestBoundary.respondFramework (error: "INTERNAL_ERROR", requestId)
```

### DeliverRefusalToAsker

```reaction
when any action is refused (message), except RequestBoundary
where
  earlier, RequestBoundary.request (requestId)
then
  RequestBoundary.respond (error: message, requestId)
```

### Gatherings.Creating.Create

Authored path: `Gatherings.Creating.Create`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 5.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 24.

```reaction
when RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, path: "/gatherings/create", requestId, session, startTime, title)
where
  now is now
  start is parseTime (raw: startTime)
  end is parseTime (raw: endTime)
  cutoff is parseTime (raw: cutoffTime)
then
  Sessioning.current (now, session)
```

### Gatherings.Creating.Create#2

Authored path: `Gatherings.Creating.Create`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 5.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 24.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Creating.Create
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, path: "/gatherings/create", requestId, session, startTime, title)
  start is parseTime (raw: startTime)
  end is parseTime (raw: endTime)
  cutoff is parseTime (raw: cutoffTime)
then
  Hosting.create (area, confirmedVenue, cutoffTime: cutoff, details, endTime: end, host: user, now, startTime: start, title)
```

### Gatherings.Creating.Create#3

Authored path: `Gatherings.Creating.Create`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 5.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 24.

```reaction
when Hosting.create (area, confirmedVenue, cutoffTime: cutoff, details, endTime: end, host: user, now, startTime: start, title, gathering), asked by Gatherings.Creating.Create#2
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, path: "/gatherings/create", requestId, session, startTime, title)
then
  Reserving.openPool (capacity, resource: gathering)
```

### Gatherings.Creating.Create#4

Authored path: `Gatherings.Creating.Create`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 5.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 24.

```reaction
when Reserving.openPool (capacity, resource: gathering), asked by Gatherings.Creating.Create#3
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, path: "/gatherings/create", requestId, session, startTime, title)
then
  RequestBoundary.respond (gathering, requestId)
```

### Gatherings.Managing.Cancel

Authored path: `Gatherings.Managing.Cancel`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 29.

```reaction
when RequestBoundary.request (gathering, path: "/gatherings/cancel", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Gatherings.Managing.Cancel#2

Authored path: `Gatherings.Managing.Cancel`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 29.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Managing.Cancel
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/cancel", requestId, session)
then
  Hosting.cancel (gathering, host: user, now)
```

### Gatherings.Managing.Cancel#3

Authored path: `Gatherings.Managing.Cancel`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 29.

```reaction
when Hosting.cancel (gathering, host: user, now), asked by Gatherings.Managing.Cancel#2
then
  Reserving.lock (resource: gathering)
```

### Gatherings.Managing.Cancel#4

Authored path: `Gatherings.Managing.Cancel`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 29.

```reaction
when Reserving.lock (resource: gathering), asked by Gatherings.Managing.Cancel#3
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/cancel", requestId, session)
then
  RequestBoundary.respond (requestId)
```

### Gatherings.Managing.Confirm

Authored path: `Gatherings.Managing.Confirm`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 27.

```reaction
when RequestBoundary.request (gathering, path: "/gatherings/confirm", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Gatherings.Managing.Confirm#2

Authored path: `Gatherings.Managing.Confirm`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 27.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Managing.Confirm
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/confirm", requestId, session)
then
  Hosting.confirm (gathering, host: user, now)
```

### Gatherings.Managing.Confirm#3

Authored path: `Gatherings.Managing.Confirm`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 27.

```reaction
when Hosting.confirm (gathering, host: user, now), asked by Gatherings.Managing.Confirm#2
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/confirm", requestId, session)
then
  RequestBoundary.respond (requestId)
```

### Gatherings.Managing.MarkBooked

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when RequestBoundary.request (gathering, path: "/gatherings/book", requestId, session, venue)
where
  now is now
then
  Sessioning.current (now, session)
```

### Gatherings.Managing.MarkBooked:naming-venue#2

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Managing.MarkBooked
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/book", requestId, session, venue)
  named is hasText (value: venue)
  named is among [true]
  Hosting._getDetails (gathering) has (host: user, status)
  status is among ["CONFIRMED"]
then
  Hosting.setVenue (confirmedVenue: venue, gathering)
```

### Gatherings.Managing.MarkBooked:naming-venue#3

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when Hosting.setVenue (confirmedVenue: venue, gathering), asked by Gatherings.Managing.MarkBooked:naming-venue#2
where
  earlier, Sessioning.current (now, session, subject: user), asked by Gatherings.Managing.MarkBooked
then
  Hosting.markBooked (gathering, host: user)
```

### Gatherings.Managing.MarkBooked:naming-venue#4

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when Hosting.markBooked (gathering, host: user), asked by Gatherings.Managing.MarkBooked:naming-venue#3
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/book", requestId, session, venue)
then
  RequestBoundary.respond (requestId)
```

### Gatherings.Managing.MarkBooked:not-confirmed#2

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Managing.MarkBooked
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/book", requestId, session, venue)
  named is hasText (value: venue)
  named is among [true]
  Hosting._getDetails (gathering) has (host: user, status)
  status is among ["OPEN", "BOOKED", "CLOSED", "CANCELLED"]
then
  Hosting.markBooked (gathering, host: user)
```

### Gatherings.Managing.MarkBooked:not-confirmed#3

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when Hosting.markBooked (gathering, host: user), asked by Gatherings.Managing.MarkBooked:not-confirmed#2
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/book", requestId, session, venue)
then
  RequestBoundary.respond (requestId)
```

### Gatherings.Managing.MarkBooked:not-host#2

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Managing.MarkBooked
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/book", requestId, session, venue)
  named is hasText (value: venue)
  named is among [true]
  no Hosting._getDetails (gathering) has (host: user)
then
  Hosting.markBooked (gathering, host: user)
```

### Gatherings.Managing.MarkBooked:not-host#3

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when Hosting.markBooked (gathering, host: user), asked by Gatherings.Managing.MarkBooked:not-host#2
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/book", requestId, session, venue)
then
  RequestBoundary.respond (requestId)
```

### Gatherings.Managing.MarkBooked:venue-already-set#2

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Managing.MarkBooked
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/book", requestId, session, venue)
  named is hasText (value: venue)
  named is among [false]
then
  Hosting.markBooked (gathering, host: user)
```

### Gatherings.Managing.MarkBooked:venue-already-set#3

Authored path: `Gatherings.Managing.MarkBooked`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 17.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 28.

```reaction
when Hosting.markBooked (gathering, host: user), asked by Gatherings.Managing.MarkBooked:venue-already-set#2
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/book", requestId, session, venue)
then
  RequestBoundary.respond (requestId)
```

### Gatherings.Viewing.Mine

Authored path: `Gatherings.Viewing.Mine`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 9.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 25.

```reaction
when RequestBoundary.request (path: "/gatherings/mine", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Gatherings.Viewing.Mine#2

Authored path: `Gatherings.Viewing.Mine`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 9.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 25.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Viewing.Mine
where
  earlier, RequestBoundary.request (path: "/gatherings/mine", requestId, session)
then
  RequestBoundary.respond (hosted: former "the gatherings hosted by (host)" with (host: user), joined: former "the gatherings joined by (guest)" with (guest: user, now), requestId)
```

### Gatherings.Viewing.View

Authored path: `Gatherings.Viewing.View`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 11.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 26.

```reaction
when RequestBoundary.request (gathering, path: "/gatherings/view", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Gatherings.Viewing.View:no-pool#2

Authored path: `Gatherings.Viewing.View`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 11.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 26.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Viewing.View
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/view", requestId, session)
  Hosting._getDetails (gathering) has (host: user)
  no Reserving._getAvailability (resource: gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Gatherings.Viewing.View:not-own-table#2

Authored path: `Gatherings.Viewing.View`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 11.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 26.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Viewing.View
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/view", requestId, session)
  no Hosting._getDetails (gathering) has (host: user)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Gatherings.Viewing.View:own-table#2

Authored path: `Gatherings.Viewing.View`.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 11.
- Covered by [Gatherings](../design/compositions/Gatherings.md), line 26.

```reaction
when Sessioning.current (now, session, subject: user), asked by Gatherings.Viewing.View
where
  earlier, RequestBoundary.request (gathering, path: "/gatherings/view", requestId, session)
  Hosting._getDetails (gathering) has (area, confirmedVenue, cutoffTime, details, endTime, host: user, startTime, status, swipes, title)
  Reserving._getAvailability (resource: gathering) has (capacity, locked, remaining, reservedCount, waitlistCount)
then
  RequestBoundary.respond (area, capacity, confirmedVenue, cutoffTime, details, endTime, locked, remaining, requestId, reservedCount, startTime, status, swipes, title, waitlistCount)
```

### Notifications.Inviting.SendInviteEmails

Authored path: `Notifications.Inviting.SendInviteEmails`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 5.
- Covered by [Notifications](../design/compositions/Notifications.md), line 12.

```reaction
when RequestBoundary.request (gathering, note, path: "/api/links/send-invites", recipients, requestId, session, token)
where
  now is now
then
  Sessioning.current (now, session)
```

### Notifications.Inviting.SendInviteEmails:link-not-found-missing#2

Authored path: `Notifications.Inviting.SendInviteEmails`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 5.
- Covered by [Notifications](../design/compositions/Notifications.md), line 12.

```reaction
when Sessioning.current (now, session, subject: host), asked by Notifications.Inviting.SendInviteEmails
where
  earlier, RequestBoundary.request (gathering, note, path: "/api/links/send-invites", recipients, requestId, session, token)
  Hosting._getDetails (gathering) has (host: tableHost, status)
  isHost is matchesUser (a: tableHost, b: host)
  isHost is among [true]
  sendable is isInviteSendableStatus (status)
  sendable is among [true]
  no Linking._resolve (now, token)
then
  RequestBoundary.respond (error: "LINK_NOT_FOUND", requestId)
```

### Notifications.Inviting.SendInviteEmails:link-not-found-wrong-scope#2

Authored path: `Notifications.Inviting.SendInviteEmails`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 5.
- Covered by [Notifications](../design/compositions/Notifications.md), line 12.

```reaction
when Sessioning.current (now, session, subject: host), asked by Notifications.Inviting.SendInviteEmails
where
  earlier, RequestBoundary.request (gathering, note, path: "/api/links/send-invites", recipients, requestId, session, token)
  Hosting._getDetails (gathering) has (host: tableHost, status)
  isHost is matchesUser (a: tableHost, b: host)
  isHost is among [true]
  sendable is isInviteSendableStatus (status)
  sendable is among [true]
  Linking._resolve (now, token) has (target)
  sameScope is matchesScope (a: target, b: gathering)
  sameScope is among [false]
then
  RequestBoundary.respond (error: "LINK_NOT_FOUND", requestId)
```

### Notifications.Inviting.SendInviteEmails:no-such-table#2

Authored path: `Notifications.Inviting.SendInviteEmails`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 5.
- Covered by [Notifications](../design/compositions/Notifications.md), line 12.

```reaction
when Sessioning.current (now, session, subject: host), asked by Notifications.Inviting.SendInviteEmails
where
  earlier, RequestBoundary.request (gathering, note, path: "/api/links/send-invites", recipients, requestId, session, token)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Notifications.Inviting.SendInviteEmails:not-host#2

Authored path: `Notifications.Inviting.SendInviteEmails`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 5.
- Covered by [Notifications](../design/compositions/Notifications.md), line 12.

```reaction
when Sessioning.current (now, session, subject: host), asked by Notifications.Inviting.SendInviteEmails
where
  earlier, RequestBoundary.request (gathering, note, path: "/api/links/send-invites", recipients, requestId, session, token)
  Hosting._getDetails (gathering) has (host: tableHost)
  isHost is matchesUser (a: tableHost, b: host)
  isHost is among [false]
then
  RequestBoundary.respond (error: "NOT_HOST", requestId)
```

### Notifications.Inviting.SendInviteEmails:send-invites#2

Authored path: `Notifications.Inviting.SendInviteEmails`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 5.
- Covered by [Notifications](../design/compositions/Notifications.md), line 12.

```reaction
when Sessioning.current (now, session, subject: host), asked by Notifications.Inviting.SendInviteEmails
where
  Authenticating._getUser (user: host) has (email: senderEmail)
  whether Authenticating._getUser (user: host) has (name: accountName)
  whether Profiling._getProfile (user: host) has (preferredName)
  senderName is resolveDisplayName (accountName, email: senderEmail, preferredName)
  earlier, RequestBoundary.request (gathering, note, path: "/api/links/send-invites", recipients, requestId, session, token)
  Hosting._getDetails (gathering) has (area, cutoffTime, endTime, host: tableHost, startTime, status, title)
  isHost is matchesUser (a: tableHost, b: host)
  isHost is among [true]
  sendable is isInviteSendableStatus (status)
  sendable is among [true]
  Linking._resolve (now, token) has (target)
  sameScope is matchesScope (a: target, b: gathering)
  sameScope is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  whether Hosting._getDetails (gathering) has (details)
  invitePath is buildInvitePath (token)
then
  Notifying.sendInviteBatch (area, confirmedVenue, cutoffTime, details, endTime, eventTitle: title, invitePath, note, now, recipients, scope: gathering, sender: host, senderName, startTime)
```

### Notifications.Inviting.SendInviteEmails:send-invites#3

Authored path: `Notifications.Inviting.SendInviteEmails`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 5.
- Covered by [Notifications](../design/compositions/Notifications.md), line 12.

```reaction
when Notifying.sendInviteBatch (area, confirmedVenue, cutoffTime, details, endTime, eventTitle: title, invitePath, note, now, recipients, scope: gathering, sender: host, senderName, startTime, sentCount), asked by Notifications.Inviting.SendInviteEmails:send-invites#2
where
  earlier, RequestBoundary.request (gathering, note, path: "/api/links/send-invites", recipients, requestId, session, token)
then
  RequestBoundary.respond (requestId, sentCount)
```

### Notifications.Inviting.SendInviteEmails:table-closed#2

Authored path: `Notifications.Inviting.SendInviteEmails`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 5.
- Covered by [Notifications](../design/compositions/Notifications.md), line 12.

```reaction
when Sessioning.current (now, session, subject: host), asked by Notifications.Inviting.SendInviteEmails
where
  earlier, RequestBoundary.request (gathering, note, path: "/api/links/send-invites", recipients, requestId, session, token)
  Hosting._getDetails (gathering) has (host: tableHost, status)
  isHost is matchesUser (a: tableHost, b: host)
  isHost is among [true]
  sendable is isInviteSendableStatus (status)
  sendable is among [false]
then
  RequestBoundary.respond (error: "TABLE_CLOSED", requestId)
```

### Notifications.Updates.OnHostTableBooked

Authored path: `Notifications.Updates.OnHostTableBooked`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 20.

```reaction
when Hosting.markBooked (gathering)
at the flow's settlement frontier
where
  now is now
  Hosting._getDetails (gathering) has (area, endTime, host, startTime, title)
  Setting._getSettings (user: host) has (statusUpdatesEnabled)
  statusUpdatesEnabled is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  whether Linking._getActiveToken (now, target: gathering) has (token)
  invitePath is buildInvitePath (token)
  Authenticating._getUser (user: host) has (email)
  whether Authenticating._getUser (user: host) has (name: accountName)
  whether Profiling._getProfile (user: host) has (preferredName)
  recipientName is resolveDisplayName (accountName, email, preferredName)
then
  Notifying.notifyEventUpdate (area, confirmedVenue, endTime, eventTitle: title, invitePath, now, recipientEmail: email, recipientName, scope: gathering, startTime, updateKind: "BOOKED")
```

### Notifications.Updates.OnHostTableCancelled

Authored path: `Notifications.Updates.OnHostTableCancelled`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 21.

```reaction
when Hosting.cancel (gathering)
at the flow's settlement frontier
where
  now is now
  Hosting._getDetails (gathering) has (area, endTime, host, startTime, title)
  Setting._getSettings (user: host) has (statusUpdatesEnabled)
  statusUpdatesEnabled is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  whether Linking._getActiveToken (now, target: gathering) has (token)
  invitePath is buildInvitePath (token)
  Authenticating._getUser (user: host) has (email)
  whether Authenticating._getUser (user: host) has (name: accountName)
  whether Profiling._getProfile (user: host) has (preferredName)
  recipientName is resolveDisplayName (accountName, email, preferredName)
then
  Notifying.notifyEventUpdate (area, confirmedVenue, endTime, eventTitle: title, invitePath, now, recipientEmail: email, recipientName, scope: gathering, startTime, updateKind: "CANCELLED")
```

### Notifications.Updates.OnHostTableConfirmed

Authored path: `Notifications.Updates.OnHostTableConfirmed`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 19.

```reaction
when Hosting.confirm (gathering)
at the flow's settlement frontier
where
  now is now
  Hosting._getDetails (gathering) has (area, endTime, host, startTime, title)
  Setting._getSettings (user: host) has (statusUpdatesEnabled)
  statusUpdatesEnabled is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  whether Linking._getActiveToken (now, target: gathering) has (token)
  invitePath is buildInvitePath (token)
  Authenticating._getUser (user: host) has (email)
  whether Authenticating._getUser (user: host) has (name: accountName)
  whether Profiling._getProfile (user: host) has (preferredName)
  recipientName is resolveDisplayName (accountName, email, preferredName)
then
  Notifying.notifyEventUpdate (area, confirmedVenue, endTime, eventTitle: title, invitePath, now, recipientEmail: email, recipientName, scope: gathering, startTime, updateKind: "CONFIRMED")
```

### Notifications.Updates.OnTableBooked

Authored path: `Notifications.Updates.OnTableBooked`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 20.

```reaction
when Hosting.markBooked (gathering)
at the flow's settlement frontier
where
  now is now
  Hosting._getDetails (gathering) has (area, endTime, startTime, title)
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  whether Linking._getActiveToken (now, target: gathering) has (token)
  invitePath is buildInvitePath (token)
  Reserving._getReservedUsers (resource: gathering) has (user)
  Setting._getSettings (user) has (statusUpdatesEnabled)
  statusUpdatesEnabled is among [true]
  Authenticating._getUser (user) has (email)
  whether Authenticating._getUser (user) has (name: accountName)
  whether Profiling._getProfile (user) has (preferredName)
  recipientName is resolveDisplayName (accountName, email, preferredName)
then
  Notifying.notifyEventUpdate (area, confirmedVenue, endTime, eventTitle: title, invitePath, now, recipientEmail: email, recipientName, scope: gathering, startTime, updateKind: "BOOKED")
```

### Notifications.Updates.OnTableCancelled

Authored path: `Notifications.Updates.OnTableCancelled`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 21.

```reaction
when Hosting.cancel (gathering)
at the flow's settlement frontier
where
  now is now
  Hosting._getDetails (gathering) has (area, endTime, startTime, title)
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  whether Linking._getActiveToken (now, target: gathering) has (token)
  invitePath is buildInvitePath (token)
  Reserving._getReservedUsers (resource: gathering) has (user)
  Setting._getSettings (user) has (statusUpdatesEnabled)
  statusUpdatesEnabled is among [true]
  Authenticating._getUser (user) has (email)
  whether Authenticating._getUser (user) has (name: accountName)
  whether Profiling._getProfile (user) has (preferredName)
  recipientName is resolveDisplayName (accountName, email, preferredName)
then
  Notifying.notifyEventUpdate (area, confirmedVenue, endTime, eventTitle: title, invitePath, now, recipientEmail: email, recipientName, scope: gathering, startTime, updateKind: "CANCELLED")
```

### Notifications.Updates.OnTableConfirmed

Authored path: `Notifications.Updates.OnTableConfirmed`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 19.

```reaction
when Hosting.confirm (gathering)
at the flow's settlement frontier
where
  now is now
  Hosting._getDetails (gathering) has (area, endTime, startTime, title)
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  whether Linking._getActiveToken (now, target: gathering) has (token)
  invitePath is buildInvitePath (token)
  Reserving._getReservedUsers (resource: gathering) has (user)
  Setting._getSettings (user) has (statusUpdatesEnabled)
  statusUpdatesEnabled is among [true]
  Authenticating._getUser (user) has (email)
  whether Authenticating._getUser (user) has (name: accountName)
  whether Profiling._getProfile (user) has (preferredName)
  recipientName is resolveDisplayName (accountName, email, preferredName)
then
  Notifying.notifyEventUpdate (area, confirmedVenue, endTime, eventTitle: title, invitePath, now, recipientEmail: email, recipientName, scope: gathering, startTime, updateKind: "CONFIRMED")
```

### Notifications.Updates.OnTableDetailsUpdated

Authored path: `Notifications.Updates.OnTableDetailsUpdated`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 22.

```reaction
when Hosting.updateDetails (gathering)
at the flow's settlement frontier
where
  now is now
  Hosting._getDetails (gathering) has (area, endTime, startTime, title)
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  whether Linking._getActiveToken (now, target: gathering) has (token)
  invitePath is buildInvitePath (token)
  Reserving._getReservedUsers (resource: gathering) has (user)
  Setting._getSettings (user) has (statusUpdatesEnabled)
  statusUpdatesEnabled is among [true]
  Authenticating._getUser (user) has (email)
  whether Authenticating._getUser (user) has (name: accountName)
  whether Profiling._getProfile (user) has (preferredName)
  recipientName is resolveDisplayName (accountName, email, preferredName)
then
  Notifying.notifyEventUpdate (area, confirmedVenue, endTime, eventTitle: title, invitePath, now, recipientEmail: email, recipientName, scope: gathering, startTime, updateKind: "DETAILS_UPDATED")
```

### Notifications.Updates.OnWaitlistPromoted

Authored path: `Notifications.Updates.OnWaitlistPromoted`.
- Covered by [Notifications](../design/compositions/Notifications.md), line 23.

```reaction
when Reserving.cancel (promoted, resource: gathering)
at the flow's settlement frontier
where
  hasPromoted is hasText (value: promoted)
  hasPromoted is among [true]
  Setting._getSettings (user: promoted) has (statusUpdatesEnabled)
  statusUpdatesEnabled is among [true]
  now is now
  Hosting._getDetails (gathering) has (area, endTime, startTime, title)
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  whether Linking._getActiveToken (now, target: gathering) has (token)
  invitePath is buildInvitePath (token)
  Authenticating._getUser (user: promoted) has (email)
  whether Authenticating._getUser (user: promoted) has (name: accountName)
  whether Profiling._getProfile (user: promoted) has (preferredName)
  recipientName is resolveDisplayName (accountName, email, preferredName)
then
  Notifying.notifyEventUpdate (area, confirmedVenue, endTime, eventTitle: title, invitePath, now, recipientEmail: email, recipientName, scope: gathering, startTime, updateKind: "PROMOTED")
```

### Polls.Clearing.ClearVoteOnSeatCancel

Authored path: `Polls.Clearing.ClearVoteOnSeatCancel`.
- Covered by [Polls](../design/compositions/Polls.md), line 53.

```reaction
when Reserving.cancel (resource: gathering, user)
then
  Polling.clearVote (scope: gathering, voter: user)
```

### Polls.Editing.AddOption

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Polls.Editing.AddOption:host-open#2

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.AddOption
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  Polling.addOption (label, now, proposedBy: viewer, scope: gathering)
```

### Polls.Editing.AddOption:host-open#3

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when Polling.addOption (label, now, proposedBy: viewer, scope: gathering, option), asked by Polls.Editing.AddOption:host-open#2
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
then
  RequestBoundary.respond (option, requestId)
```

### Polls.Editing.AddOption:no-such-table#2

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.AddOption
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Polls.Editing.AddOption:not-participant#2

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.AddOption
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [false]
then
  RequestBoundary.respond (error: "NOT_PARTICIPANT", requestId)
```

### Polls.Editing.AddOption:poll-closed-host#2

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.AddOption
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Editing.AddOption:poll-closed-seated#2

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.AddOption
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Editing.AddOption:seated-open#2

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.AddOption
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  Polling.addOption (label, now, proposedBy: viewer, scope: gathering)
```

### Polls.Editing.AddOption:seated-open#3

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when Polling.addOption (label, now, proposedBy: viewer, scope: gathering, option), asked by Polls.Editing.AddOption:seated-open#2
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
then
  RequestBoundary.respond (option, requestId)
```

### Polls.Editing.AddOption:table-inactive#2

Authored path: `Polls.Editing.AddOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 20.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.AddOption
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/tables/poll/add", requestId, session)
  Hosting._getDetails (gathering) has (status)
  active is isActiveTableStatus (status)
  active is among [false]
then
  RequestBoundary.respond (error: "TABLE_INACTIVE", requestId)
```

### Polls.Editing.RemoveOption

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Polls.Editing.RemoveOption:no-such-option-host#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
  no Polling._getOption (option) has (scope: gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_OPTION", requestId)
```

### Polls.Editing.RemoveOption:no-such-option-seated#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
  no Polling._getOption (option) has (scope: gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_OPTION", requestId)
```

### Polls.Editing.RemoveOption:no-such-table#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Polls.Editing.RemoveOption:not-authorized#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
  Polling._getOption (option) has (proposedBy, scope: gathering)
  canRemove is canRemovePollOption (hosting, proposedBy, viewer)
  canRemove is among [false]
then
  RequestBoundary.respond (error: "NOT_AUTHORIZED", requestId)
```

### Polls.Editing.RemoveOption:not-participant#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [false]
then
  RequestBoundary.respond (error: "NOT_PARTICIPANT", requestId)
```

### Polls.Editing.RemoveOption:poll-closed-host#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Editing.RemoveOption:poll-closed-seated#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Editing.RemoveOption:remove-host#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
  Polling._getOption (option) has (proposedBy, scope: gathering)
  canRemove is canRemovePollOption (hosting, proposedBy, viewer)
  canRemove is among [true]
then
  Polling.removeOption (option, scope: gathering)
```

### Polls.Editing.RemoveOption:remove-host#3

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Polling.removeOption (option, scope: gathering), asked by Polls.Editing.RemoveOption:remove-host#2
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
then
  RequestBoundary.respond (removed: true, requestId)
```

### Polls.Editing.RemoveOption:remove-seated#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
  Polling._getOption (option) has (proposedBy, scope: gathering)
  canRemove is canRemovePollOption (hosting, proposedBy, viewer)
  canRemove is among [true]
then
  Polling.removeOption (option, scope: gathering)
```

### Polls.Editing.RemoveOption:remove-seated#3

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Polling.removeOption (option, scope: gathering), asked by Polls.Editing.RemoveOption:remove-seated#2
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
then
  RequestBoundary.respond (removed: true, requestId)
```

### Polls.Editing.RemoveOption:table-inactive#2

Authored path: `Polls.Editing.RemoveOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 23.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Editing.RemoveOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/remove", requestId, session)
  Hosting._getDetails (gathering) has (status)
  active is isActiveTableStatus (status)
  active is among [false]
then
  RequestBoundary.respond (error: "TABLE_INACTIVE", requestId)
```

### Polls.Searching.SearchVenues

Authored path: `Polls.Searching.SearchVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 28.
- Covered by [Polls](../design/compositions/Polls.md), line 39.

```reaction
when RequestBoundary.request (gathering, path: "/api/tables/poll/search", query, requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Polls.Searching.SearchVenues:host-open#2

Authored path: `Polls.Searching.SearchVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 28.
- Covered by [Polls](../design/compositions/Polls.md), line 39.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SearchVenues
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll/search", query, requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  RequestBoundary.respond (found: former "the venues near a gathering" with (gathering, query), requestId)
```

### Polls.Searching.SearchVenues:no-such-table#2

Authored path: `Polls.Searching.SearchVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 28.
- Covered by [Polls](../design/compositions/Polls.md), line 39.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SearchVenues
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll/search", query, requestId, session)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Polls.Searching.SearchVenues:not-participant#2

Authored path: `Polls.Searching.SearchVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 28.
- Covered by [Polls](../design/compositions/Polls.md), line 39.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SearchVenues
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll/search", query, requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [false]
then
  RequestBoundary.respond (error: "NOT_PARTICIPANT", requestId)
```

### Polls.Searching.SearchVenues:poll-closed-host#2

Authored path: `Polls.Searching.SearchVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 28.
- Covered by [Polls](../design/compositions/Polls.md), line 39.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SearchVenues
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll/search", query, requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Searching.SearchVenues:poll-closed-seated#2

Authored path: `Polls.Searching.SearchVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 28.
- Covered by [Polls](../design/compositions/Polls.md), line 39.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SearchVenues
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll/search", query, requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Searching.SearchVenues:seated-open#2

Authored path: `Polls.Searching.SearchVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 28.
- Covered by [Polls](../design/compositions/Polls.md), line 39.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SearchVenues
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll/search", query, requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  RequestBoundary.respond (found: former "the venues near a gathering" with (gathering, query), requestId)
```

### Polls.Searching.SearchVenues:table-inactive#2

Authored path: `Polls.Searching.SearchVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 28.
- Covered by [Polls](../design/compositions/Polls.md), line 39.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SearchVenues
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll/search", query, requestId, session)
  Hosting._getDetails (gathering) has (status)
  active is isActiveTableStatus (status)
  active is among [false]
then
  RequestBoundary.respond (error: "TABLE_INACTIVE", requestId)
```

### Polls.Searching.SuggestVenues

Authored path: `Polls.Searching.SuggestVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 32.
- Covered by [Polls](../design/compositions/Polls.md), line 40.

```reaction
when RequestBoundary.request (diners, gathering, path: "/api/tables/poll/suggest", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Polls.Searching.SuggestVenues:host-open#2

Authored path: `Polls.Searching.SuggestVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 32.
- Covered by [Polls](../design/compositions/Polls.md), line 40.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SuggestVenues
where
  earlier, RequestBoundary.request (diners, gathering, path: "/api/tables/poll/suggest", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  RequestBoundary.respond (requestId, suggested: former "the venues suggested for a gathering" with (diners, gathering))
```

### Polls.Searching.SuggestVenues:no-such-table#2

Authored path: `Polls.Searching.SuggestVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 32.
- Covered by [Polls](../design/compositions/Polls.md), line 40.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SuggestVenues
where
  earlier, RequestBoundary.request (diners, gathering, path: "/api/tables/poll/suggest", requestId, session)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Polls.Searching.SuggestVenues:not-participant#2

Authored path: `Polls.Searching.SuggestVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 32.
- Covered by [Polls](../design/compositions/Polls.md), line 40.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SuggestVenues
where
  earlier, RequestBoundary.request (diners, gathering, path: "/api/tables/poll/suggest", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [false]
then
  RequestBoundary.respond (error: "NOT_PARTICIPANT", requestId)
```

### Polls.Searching.SuggestVenues:poll-closed-host#2

Authored path: `Polls.Searching.SuggestVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 32.
- Covered by [Polls](../design/compositions/Polls.md), line 40.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SuggestVenues
where
  earlier, RequestBoundary.request (diners, gathering, path: "/api/tables/poll/suggest", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Searching.SuggestVenues:poll-closed-seated#2

Authored path: `Polls.Searching.SuggestVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 32.
- Covered by [Polls](../design/compositions/Polls.md), line 40.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SuggestVenues
where
  earlier, RequestBoundary.request (diners, gathering, path: "/api/tables/poll/suggest", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Searching.SuggestVenues:seated-open#2

Authored path: `Polls.Searching.SuggestVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 32.
- Covered by [Polls](../design/compositions/Polls.md), line 40.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SuggestVenues
where
  earlier, RequestBoundary.request (diners, gathering, path: "/api/tables/poll/suggest", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  RequestBoundary.respond (requestId, suggested: former "the venues suggested for a gathering" with (diners, gathering))
```

### Polls.Searching.SuggestVenues:table-inactive#2

Authored path: `Polls.Searching.SuggestVenues`.
- Covered by [Polls](../design/compositions/Polls.md), line 32.
- Covered by [Polls](../design/compositions/Polls.md), line 40.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Searching.SuggestVenues
where
  earlier, RequestBoundary.request (diners, gathering, path: "/api/tables/poll/suggest", requestId, session)
  Hosting._getDetails (gathering) has (status)
  active is isActiveTableStatus (status)
  active is among [false]
then
  RequestBoundary.respond (error: "TABLE_INACTIVE", requestId)
```

### Polls.Venue.ChooseVenue

Authored path: `Polls.Venue.ChooseVenue`.
- Covered by [Polls](../design/compositions/Polls.md), line 45.
- Covered by [Polls](../design/compositions/Polls.md), line 48.

```reaction
when RequestBoundary.request (gathering, option, path: "/api/tables/poll/choose-venue", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Polls.Venue.ChooseVenue:choose-venue#2

Authored path: `Polls.Venue.ChooseVenue`.
- Covered by [Polls](../design/compositions/Polls.md), line 45.
- Covered by [Polls](../design/compositions/Polls.md), line 48.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Venue.ChooseVenue
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/choose-venue", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  active is isActiveTableStatus (status)
  active is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
  Polling._getOption (option) has (label, scope: gathering)
then
  Hosting.setVenue (confirmedVenue: label, gathering)
```

### Polls.Venue.ChooseVenue:choose-venue#3

Authored path: `Polls.Venue.ChooseVenue`.
- Covered by [Polls](../design/compositions/Polls.md), line 45.
- Covered by [Polls](../design/compositions/Polls.md), line 48.

```reaction
when Hosting.setVenue (confirmedVenue: label, gathering), asked by Polls.Venue.ChooseVenue:choose-venue#2
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/choose-venue", requestId, session)
then
  RequestBoundary.respond (confirmedVenue: label, requestId)
```

### Polls.Venue.ChooseVenue:no-such-option#2

Authored path: `Polls.Venue.ChooseVenue`.
- Covered by [Polls](../design/compositions/Polls.md), line 45.
- Covered by [Polls](../design/compositions/Polls.md), line 48.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Venue.ChooseVenue
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/choose-venue", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  active is isActiveTableStatus (status)
  active is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
  no Polling._getOption (option) has (scope: gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_OPTION", requestId)
```

### Polls.Venue.ChooseVenue:no-such-table#2

Authored path: `Polls.Venue.ChooseVenue`.
- Covered by [Polls](../design/compositions/Polls.md), line 45.
- Covered by [Polls](../design/compositions/Polls.md), line 48.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Venue.ChooseVenue
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/choose-venue", requestId, session)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Polls.Venue.ChooseVenue:not-host#2

Authored path: `Polls.Venue.ChooseVenue`.
- Covered by [Polls](../design/compositions/Polls.md), line 45.
- Covered by [Polls](../design/compositions/Polls.md), line 48.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Venue.ChooseVenue
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/choose-venue", requestId, session)
  Hosting._getDetails (gathering) has (host)
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
then
  RequestBoundary.respond (error: "NOT_HOST", requestId)
```

### Polls.Venue.ChooseVenue:poll-closed#2

Authored path: `Polls.Venue.ChooseVenue`.
- Covered by [Polls](../design/compositions/Polls.md), line 45.
- Covered by [Polls](../design/compositions/Polls.md), line 48.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Venue.ChooseVenue
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/choose-venue", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  active is isActiveTableStatus (status)
  active is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Venue.ChooseVenue:table-inactive#2

Authored path: `Polls.Venue.ChooseVenue`.
- Covered by [Polls](../design/compositions/Polls.md), line 45.
- Covered by [Polls](../design/compositions/Polls.md), line 48.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Venue.ChooseVenue
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/choose-venue", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  active is isActiveTableStatus (status)
  active is among [false]
then
  RequestBoundary.respond (error: "TABLE_INACTIVE", requestId)
```

### Polls.Viewing.ViewPoll

Authored path: `Polls.Viewing.ViewPoll`.
- Covered by [Polls](../design/compositions/Polls.md), line 5.
- Covered by [Polls](../design/compositions/Polls.md), line 10.

```reaction
when RequestBoundary.request (gathering, path: "/api/tables/poll", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Polls.Viewing.ViewPoll:host-viewer#2

Authored path: `Polls.Viewing.ViewPoll`.
- Covered by [Polls](../design/compositions/Polls.md), line 5.
- Covered by [Polls](../design/compositions/Polls.md), line 10.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Viewing.ViewPoll
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  open is isPollOpen (confirmedVenue, status)
then
  RequestBoundary.respond (confirmedVenue, hosting, open, options: former "the poll options" with (gathering, hosting, viewer), requestId)
```

### Polls.Viewing.ViewPoll:no-such-table#2

Authored path: `Polls.Viewing.ViewPoll`.
- Covered by [Polls](../design/compositions/Polls.md), line 5.
- Covered by [Polls](../design/compositions/Polls.md), line 10.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Viewing.ViewPoll
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll", requestId, session)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Polls.Viewing.ViewPoll:not-participant#2

Authored path: `Polls.Viewing.ViewPoll`.
- Covered by [Polls](../design/compositions/Polls.md), line 5.
- Covered by [Polls](../design/compositions/Polls.md), line 10.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Viewing.ViewPoll
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [false]
then
  RequestBoundary.respond (error: "NOT_PARTICIPANT", requestId)
```

### Polls.Viewing.ViewPoll:seated-viewer#2

Authored path: `Polls.Viewing.ViewPoll`.
- Covered by [Polls](../design/compositions/Polls.md), line 5.
- Covered by [Polls](../design/compositions/Polls.md), line 10.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Viewing.ViewPoll
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  open is isPollOpen (confirmedVenue, status)
then
  RequestBoundary.respond (confirmedVenue, hosting, open, options: former "the poll options" with (gathering, hosting, viewer), requestId)
```

### Polls.Viewing.ViewPoll:table-inactive#2

Authored path: `Polls.Viewing.ViewPoll`.
- Covered by [Polls](../design/compositions/Polls.md), line 5.
- Covered by [Polls](../design/compositions/Polls.md), line 10.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Viewing.ViewPoll
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/poll", requestId, session)
  Hosting._getDetails (gathering) has (status)
  active is isActiveTableStatus (status)
  active is among [false]
then
  RequestBoundary.respond (error: "TABLE_INACTIVE", requestId)
```

### Polls.Voting.ClearVote

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Polls.Voting.ClearVote:host-open#2

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.ClearVote
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  Polling.retractVote (option, scope: gathering, voter: viewer)
```

### Polls.Voting.ClearVote:host-open#3

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when Polling.retractVote (option, scope: gathering, voter: viewer), asked by Polls.Voting.ClearVote:host-open#2
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
then
  RequestBoundary.respond (cleared: true, requestId)
```

### Polls.Voting.ClearVote:no-such-table#2

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.ClearVote
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Polls.Voting.ClearVote:not-participant#2

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.ClearVote
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [false]
then
  RequestBoundary.respond (error: "NOT_PARTICIPANT", requestId)
```

### Polls.Voting.ClearVote:poll-closed-host#2

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.ClearVote
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Voting.ClearVote:poll-closed-seated#2

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.ClearVote
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Voting.ClearVote:seated-open#2

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.ClearVote
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  Polling.retractVote (option, scope: gathering, voter: viewer)
```

### Polls.Voting.ClearVote:seated-open#3

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when Polling.retractVote (option, scope: gathering, voter: viewer), asked by Polls.Voting.ClearVote:seated-open#2
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
then
  RequestBoundary.respond (cleared: true, requestId)
```

### Polls.Voting.ClearVote:table-inactive#2

Authored path: `Polls.Voting.ClearVote`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 22.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.ClearVote
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/unvote", requestId, session)
  Hosting._getDetails (gathering) has (status)
  active is isActiveTableStatus (status)
  active is among [false]
then
  RequestBoundary.respond (error: "TABLE_INACTIVE", requestId)
```

### Polls.Voting.VoteOption

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Polls.Voting.VoteOption:host-open#2

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.VoteOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  Polling.castVote (option, scope: gathering, voter: viewer)
```

### Polls.Voting.VoteOption:host-open#3

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when Polling.castVote (option, scope: gathering, voter: viewer), asked by Polls.Voting.VoteOption:host-open#2
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
then
  RequestBoundary.respond (requestId, voted: true)
```

### Polls.Voting.VoteOption:no-such-table#2

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.VoteOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Polls.Voting.VoteOption:not-participant#2

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.VoteOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [false]
then
  RequestBoundary.respond (error: "NOT_PARTICIPANT", requestId)
```

### Polls.Voting.VoteOption:poll-closed-host#2

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.VoteOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Voting.VoteOption:poll-closed-seated#2

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.VoteOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [false]
then
  RequestBoundary.respond (error: "POLL_CLOSED", requestId)
```

### Polls.Voting.VoteOption:seated-open#2

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.VoteOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  hosting is matchesUser (a: host, b: viewer)
  hosting is among [false]
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
  whether Hosting._getDetails (gathering) has (confirmedVenue)
  pollOpen is isPollOpen (confirmedVenue, status)
  pollOpen is among [true]
then
  Polling.castVote (option, scope: gathering, voter: viewer)
```

### Polls.Voting.VoteOption:seated-open#3

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when Polling.castVote (option, scope: gathering, voter: viewer), asked by Polls.Voting.VoteOption:seated-open#2
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
then
  RequestBoundary.respond (requestId, voted: true)
```

### Polls.Voting.VoteOption:table-inactive#2

Authored path: `Polls.Voting.VoteOption`.
- Covered by [Polls](../design/compositions/Polls.md), line 17.
- Covered by [Polls](../design/compositions/Polls.md), line 21.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Polls.Voting.VoteOption
where
  earlier, RequestBoundary.request (gathering, option, path: "/api/tables/poll/vote", requestId, session)
  Hosting._getDetails (gathering) has (status)
  active is isActiveTableStatus (status)
  active is among [false]
then
  RequestBoundary.respond (error: "TABLE_INACTIVE", requestId)
```

### Profiles.Self.ClearProfile

Authored path: `Profiles.Self.ClearProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 9.
- Covered by [Profiles](../design/compositions/Profiles.md), line 14.

```reaction
when RequestBoundary.request (path: "/api/profiles/clear", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Profiles.Self.ClearProfile#2

Authored path: `Profiles.Self.ClearProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 9.
- Covered by [Profiles](../design/compositions/Profiles.md), line 14.

```reaction
when Sessioning.current (now, session, subject: user), asked by Profiles.Self.ClearProfile
then
  Profiling.clearProfile (user)
```

### Profiles.Self.ClearProfile#3

Authored path: `Profiles.Self.ClearProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 9.
- Covered by [Profiles](../design/compositions/Profiles.md), line 14.

```reaction
when Profiling.clearProfile (user), asked by Profiles.Self.ClearProfile#2
where
  earlier, RequestBoundary.request (path: "/api/profiles/clear", requestId, session)
then
  RequestBoundary.respond (cleared: true, requestId)
```

### Profiles.Self.GetProfile

Authored path: `Profiles.Self.GetProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 5.
- Covered by [Profiles](../design/compositions/Profiles.md), line 12.

```reaction
when RequestBoundary.request (path: "/api/profiles/me", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Profiles.Self.GetProfile:unknown-user#2

Authored path: `Profiles.Self.GetProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 5.
- Covered by [Profiles](../design/compositions/Profiles.md), line 12.

```reaction
when Sessioning.current (now, session, subject: user), asked by Profiles.Self.GetProfile
where
  no Authenticating._getUser (user)
  earlier, RequestBoundary.request (path: "/api/profiles/me", requestId, session)
then
  RequestBoundary.respond (error: "UNKNOWN_SESSION", requestId)
```

### Profiles.Self.GetProfile:with-profile#2

Authored path: `Profiles.Self.GetProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 5.
- Covered by [Profiles](../design/compositions/Profiles.md), line 12.

```reaction
when Sessioning.current (now, session, subject: user), asked by Profiles.Self.GetProfile
where
  Authenticating._getUser (user) has (email)
  whether Authenticating._getUser (user) has (name: accountName)
  Profiling._getProfile (user) has (allergies, budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, preferredName, walkPreferenceMinutes)
  displayName is resolveDisplayName (accountName, email, preferredName)
  earlier, RequestBoundary.request (path: "/api/profiles/me", requestId, session)
then
  RequestBoundary.respond (accountName, allergies, budgetPreferences, cuisinePreferences, dietaryRestrictions, displayName, email, notes, preferredName, requestId, walkPreferenceMinutes)
```

### Profiles.Self.GetProfile:without-profile#2

Authored path: `Profiles.Self.GetProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 5.
- Covered by [Profiles](../design/compositions/Profiles.md), line 12.

```reaction
when Sessioning.current (now, session, subject: user), asked by Profiles.Self.GetProfile
where
  Authenticating._getUser (user) has (email)
  whether Authenticating._getUser (user) has (name: accountName)
  no Profiling._getProfile (user)
  displayName is resolveDisplayName (accountName, email, preferredName: null)
  earlier, RequestBoundary.request (path: "/api/profiles/me", requestId, session)
then
  RequestBoundary.respond (accountName, allergies: null, budgetPreferences: [], cuisinePreferences: [], dietaryRestrictions: [], displayName, email, notes: null, preferredName: null, requestId, walkPreferenceMinutes: null)
```

### Profiles.Self.SaveProfile

Authored path: `Profiles.Self.SaveProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 7.
- Covered by [Profiles](../design/compositions/Profiles.md), line 13.

```reaction
when RequestBoundary.request (allergies, budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, path: "/api/profiles/save", preferredName, requestId, session, walkPreferenceMinutes)
where
  now is now
then
  Sessioning.current (now, session)
```

### Profiles.Self.SaveProfile#2

Authored path: `Profiles.Self.SaveProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 7.
- Covered by [Profiles](../design/compositions/Profiles.md), line 13.

```reaction
when Sessioning.current (now, session, subject: user), asked by Profiles.Self.SaveProfile
where
  earlier, RequestBoundary.request (allergies, budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, path: "/api/profiles/save", preferredName, requestId, session, walkPreferenceMinutes)
then
  Profiling.setProfile (allergies, budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, preferredName, user, walkPreferenceMinutes)
```

### Profiles.Self.SaveProfile#3

Authored path: `Profiles.Self.SaveProfile`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 7.
- Covered by [Profiles](../design/compositions/Profiles.md), line 13.

```reaction
when Profiling.setProfile (allergies, budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, preferredName, user, walkPreferenceMinutes), asked by Profiles.Self.SaveProfile#2
where
  earlier, RequestBoundary.request (allergies, budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, path: "/api/profiles/save", preferredName, requestId, session, walkPreferenceMinutes)
then
  RequestBoundary.respond (requestId, saved: true)
```

### Profiles.Table.ViewTableProfiles

Authored path: `Profiles.Table.ViewTableProfiles`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 19.
- Covered by [Profiles](../design/compositions/Profiles.md), line 24.

```reaction
when RequestBoundary.request (gathering, path: "/api/tables/profiles", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Profiles.Table.ViewTableProfiles:host-viewer#2

Authored path: `Profiles.Table.ViewTableProfiles`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 19.
- Covered by [Profiles](../design/compositions/Profiles.md), line 24.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Profiles.Table.ViewTableProfiles
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/profiles", requestId, session)
  Hosting._getDetails (gathering) has (host: viewer, status)
  active is isActiveTableStatus (status)
  active is among [true]
then
  RequestBoundary.respond (host: former "a participant's profile" with (user: viewer), requestId, seated: former "the seated tablemates with emails" with (gathering))
```

### Profiles.Table.ViewTableProfiles:no-such-table#2

Authored path: `Profiles.Table.ViewTableProfiles`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 19.
- Covered by [Profiles](../design/compositions/Profiles.md), line 24.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Profiles.Table.ViewTableProfiles
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/profiles", requestId, session)
  no Hosting._getDetails (gathering)
then
  RequestBoundary.respond (error: "NO_SUCH_TABLE", requestId)
```

### Profiles.Table.ViewTableProfiles:not-participant#2

Authored path: `Profiles.Table.ViewTableProfiles`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 19.
- Covered by [Profiles](../design/compositions/Profiles.md), line 24.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Profiles.Table.ViewTableProfiles
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/profiles", requestId, session)
  Hosting._getDetails (gathering) has (status)
  active is isActiveTableStatus (status)
  active is among [true]
  no Hosting._getDetails (gathering) has (host: viewer)
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [false]
then
  RequestBoundary.respond (error: "NOT_PARTICIPANT", requestId)
```

### Profiles.Table.ViewTableProfiles:seated-viewer#2

Authored path: `Profiles.Table.ViewTableProfiles`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 19.
- Covered by [Profiles](../design/compositions/Profiles.md), line 24.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Profiles.Table.ViewTableProfiles
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/profiles", requestId, session)
  Hosting._getDetails (gathering) has (host, status)
  active is isActiveTableStatus (status)
  active is among [true]
  no Hosting._getDetails (gathering) has (host: viewer)
  Reserving._hasReservation (resource: gathering, user: viewer) has (reserved)
  reserved is among [true]
then
  RequestBoundary.respond (host: former "a participant's profile" with (user: host), requestId, seated: former "the seated tablemates" with (gathering))
```

### Profiles.Table.ViewTableProfiles:table-inactive#2

Authored path: `Profiles.Table.ViewTableProfiles`.
- Covered by [Profiles](../design/compositions/Profiles.md), line 19.
- Covered by [Profiles](../design/compositions/Profiles.md), line 24.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Profiles.Table.ViewTableProfiles
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/profiles", requestId, session)
  Hosting._getDetails (gathering) has (status)
  active is isActiveTableStatus (status)
  active is among [false]
then
  RequestBoundary.respond (error: "TABLE_INACTIVE", requestId)
```

### Settings.Self.GetSettings

Authored path: `Settings.Self.GetSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 5.
- Covered by [Settings](../design/compositions/Settings.md), line 10.

```reaction
when RequestBoundary.request (path: "/api/settings/me", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Settings.Self.GetSettings:unknown-user#2

Authored path: `Settings.Self.GetSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 5.
- Covered by [Settings](../design/compositions/Settings.md), line 10.

```reaction
when Sessioning.current (now, session, subject: user), asked by Settings.Self.GetSettings
where
  no Authenticating._getUser (user)
  earlier, RequestBoundary.request (path: "/api/settings/me", requestId, session)
then
  RequestBoundary.respond (error: "UNKNOWN_SESSION", requestId)
```

### Settings.Self.GetSettings:with-user#2

Authored path: `Settings.Self.GetSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 5.
- Covered by [Settings](../design/compositions/Settings.md), line 10.

```reaction
when Sessioning.current (now, session, subject: user), asked by Settings.Self.GetSettings
where
  Authenticating._getUser (user) has (email)
  whether Authenticating._getUser (user) has (name: accountName)
  Setting._getSettings (user) has (remindersEnabled, statusUpdatesEnabled)
  whether Profiling._getProfile (user) has (preferredName)
  displayName is resolveDisplayName (accountName, email, preferredName)
  earlier, RequestBoundary.request (path: "/api/settings/me", requestId, session)
then
  RequestBoundary.respond (accountName, displayName, email, preferredName, remindersEnabled, requestId, statusUpdatesEnabled)
```

### Settings.Self.SaveSettings

Authored path: `Settings.Self.SaveSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 7.
- Covered by [Settings](../design/compositions/Settings.md), line 11.

```reaction
when RequestBoundary.request (path: "/api/settings/save", preferredName, remindersEnabled, requestId, session, statusUpdatesEnabled)
where
  now is now
then
  Sessioning.current (now, session)
```

### Settings.Self.SaveSettings#2

Authored path: `Settings.Self.SaveSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 7.
- Covered by [Settings](../design/compositions/Settings.md), line 11.

```reaction
when Sessioning.current (now, session, subject: user), asked by Settings.Self.SaveSettings
where
  earlier, RequestBoundary.request (path: "/api/settings/save", preferredName, remindersEnabled, requestId, session, statusUpdatesEnabled)
then
  Setting.setSettings (remindersEnabled, statusUpdatesEnabled, user)
```

### Settings.Self.SaveSettings:with-existing-profile#3

Authored path: `Settings.Self.SaveSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 7.
- Covered by [Settings](../design/compositions/Settings.md), line 11.

```reaction
when Setting.setSettings (remindersEnabled, statusUpdatesEnabled, user), asked by Settings.Self.SaveSettings#2
where
  Profiling._getProfile (user) has (budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, walkPreferenceMinutes)
  earlier, RequestBoundary.request (path: "/api/settings/save", preferredName, remindersEnabled, requestId, session, statusUpdatesEnabled)
  supplied is isSupplied (value: preferredName)
  supplied is among [true]
then
  Profiling.setProfile (budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, preferredName, user, walkPreferenceMinutes)
```

### Settings.Self.SaveSettings:with-existing-profile#4

Authored path: `Settings.Self.SaveSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 7.
- Covered by [Settings](../design/compositions/Settings.md), line 11.

```reaction
when Profiling.setProfile (budgetPreferences, cuisinePreferences, dietaryRestrictions, notes, preferredName, user, walkPreferenceMinutes), asked by Settings.Self.SaveSettings:with-existing-profile#3
at the flow's settlement frontier
where
  supplied is isSupplied (value: preferredName)
  supplied is among [true]
  Setting._getSettings (user) has (remindersEnabled: settledRemindersEnabled, statusUpdatesEnabled: settledStatusUpdatesEnabled)
  whether Profiling._getProfile (user) has (preferredName: settledPreferredName)
  earlier, RequestBoundary.request (path: "/api/settings/save", preferredName, remindersEnabled, requestId, session, statusUpdatesEnabled)
then
  RequestBoundary.respond (preferredName: settledPreferredName, remindersEnabled: settledRemindersEnabled, requestId, saved: true, statusUpdatesEnabled: settledStatusUpdatesEnabled)
```

### Settings.Self.SaveSettings:without-existing-profile#3

Authored path: `Settings.Self.SaveSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 7.
- Covered by [Settings](../design/compositions/Settings.md), line 11.

```reaction
when Setting.setSettings (remindersEnabled, statusUpdatesEnabled, user), asked by Settings.Self.SaveSettings#2
where
  no Profiling._getProfile (user)
  earlier, RequestBoundary.request (path: "/api/settings/save", preferredName, remindersEnabled, requestId, session, statusUpdatesEnabled)
  supplied is isSupplied (value: preferredName)
  supplied is among [true]
then
  Profiling.setProfile (budgetPreferences: [], cuisinePreferences: [], dietaryRestrictions: [], preferredName, user)
```

### Settings.Self.SaveSettings:without-existing-profile#4

Authored path: `Settings.Self.SaveSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 7.
- Covered by [Settings](../design/compositions/Settings.md), line 11.

```reaction
when Profiling.setProfile (budgetPreferences: [], cuisinePreferences: [], dietaryRestrictions: [], preferredName, user), asked by Settings.Self.SaveSettings:without-existing-profile#3
at the flow's settlement frontier
where
  supplied is isSupplied (value: preferredName)
  supplied is among [true]
  Setting._getSettings (user) has (remindersEnabled: settledRemindersEnabled, statusUpdatesEnabled: settledStatusUpdatesEnabled)
  whether Profiling._getProfile (user) has (preferredName: settledPreferredName)
  earlier, RequestBoundary.request (path: "/api/settings/save", preferredName, remindersEnabled, requestId, session, statusUpdatesEnabled)
then
  RequestBoundary.respond (preferredName: settledPreferredName, remindersEnabled: settledRemindersEnabled, requestId, saved: true, statusUpdatesEnabled: settledStatusUpdatesEnabled)
```

### Settings.Self.SaveSettings:without-preferred-name#3

Authored path: `Settings.Self.SaveSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 7.
- Covered by [Settings](../design/compositions/Settings.md), line 11.

```reaction
when Setting.setSettings (remindersEnabled, statusUpdatesEnabled, user), asked by Settings.Self.SaveSettings#2
where
  Setting._getSettings (user) has (remindersEnabled: savedRemindersEnabled, statusUpdatesEnabled: savedStatusUpdatesEnabled)
  whether Profiling._getProfile (user) has (preferredName: savedPreferredName)
  earlier, RequestBoundary.request (path: "/api/settings/save", preferredName, remindersEnabled, requestId, session, statusUpdatesEnabled)
  supplied is isSupplied (value: preferredName)
  supplied is among [false]
then
  RequestBoundary.respond (preferredName: savedPreferredName, remindersEnabled: savedRemindersEnabled, requestId, saved: true, statusUpdatesEnabled: savedStatusUpdatesEnabled)
```

### Settings.Self.SaveSettings:without-preferred-name#4

Authored path: `Settings.Self.SaveSettings`.
- Covered by [Settings](../design/compositions/Settings.md), line 7.
- Covered by [Settings](../design/compositions/Settings.md), line 11.

```reaction
when RequestBoundary.respond (preferredName: savedPreferredName, remindersEnabled: savedRemindersEnabled, requestId, saved: true, statusUpdatesEnabled: savedStatusUpdatesEnabled), asked by Settings.Self.SaveSettings:without-preferred-name#3
at the flow's settlement frontier
where
  earlier, Sessioning.current (now, session, subject: user), asked by Settings.Self.SaveSettings
  Setting._getSettings (user) has (remindersEnabled: settledRemindersEnabled, statusUpdatesEnabled: settledStatusUpdatesEnabled)
  whether Profiling._getProfile (user) has (preferredName: settledPreferredName)
  earlier, RequestBoundary.request (path: "/api/settings/save", preferredName, remindersEnabled, requestId, session, statusUpdatesEnabled)
  supplied is isSupplied (value: preferredName)
  supplied is among [true]
then
  RequestBoundary.respond (preferredName: settledPreferredName, remindersEnabled: settledRemindersEnabled, requestId, saved: true, statusUpdatesEnabled: settledStatusUpdatesEnabled)
```

### Tables.Hosting.CreateTable

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Hosting.CreateTable:host-in-scope#2

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Hosting.CreateTable
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
  capacityOk is isValidCapacity (capacity)
  capacityOk is among [true]
  labelOk is isValidLabel (label: linkLabel)
  labelOk is among [true]
  scoped is hasText (value: scope)
  scoped is among [true]
  Authenticating._hasDomain (domain: scope, user: host) has (matches)
  matches is among [true]
  start is parseTime (raw: startTime)
  end is parseTime (raw: endTime)
  cutoff is parseTime (raw: cutoffTime)
then
  Hosting.create (area, confirmedVenue, cutoffTime: cutoff, details, endTime: end, host, now, rsvpRemindersEnabled, scope, startTime: start, swipes, title)
```

### Tables.Hosting.CreateTable:host-in-scope#3

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Hosting.create (area, confirmedVenue, cutoffTime: cutoff, details, endTime: end, host, now, rsvpRemindersEnabled, scope, startTime: start, swipes, title, gathering), asked by Tables.Hosting.CreateTable:host-in-scope#2
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
then
  Reserving.openPool (capacity, resource: gathering)
```

### Tables.Hosting.CreateTable:host-in-scope#4

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Reserving.openPool (capacity, resource: gathering), asked by Tables.Hosting.CreateTable:host-in-scope#3
where
  earlier, Sessioning.current (now, session, subject: host), asked by Tables.Hosting.CreateTable
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
then
  Linking.createLink (creator: host, label: linkLabel, now, target: gathering)
```

### Tables.Hosting.CreateTable:host-in-scope#5

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Linking.createLink (creator: host, label: linkLabel, now, target: gathering, link, token), asked by Tables.Hosting.CreateTable:host-in-scope#4
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
then
  RequestBoundary.respond (gathering, link, requestId, token)
```

### Tables.Hosting.CreateTable:host-out-of-scope#2

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Hosting.CreateTable
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
  capacityOk is isValidCapacity (capacity)
  capacityOk is among [true]
  labelOk is isValidLabel (label: linkLabel)
  labelOk is among [true]
  scoped is hasText (value: scope)
  scoped is among [true]
  Authenticating._hasDomain (domain: scope, user: host) has (matches)
  matches is among [false]
then
  RequestBoundary.respond (error: "SCOPE_MISMATCH", requestId)
```

### Tables.Hosting.CreateTable:invalid-capacity#2

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Hosting.CreateTable
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
  capacityOk is isValidCapacity (capacity)
  capacityOk is among [false]
then
  RequestBoundary.respond (error: "INVALID_CAPACITY", requestId)
```

### Tables.Hosting.CreateTable:invalid-label#2

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Hosting.CreateTable
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
  capacityOk is isValidCapacity (capacity)
  capacityOk is among [true]
  labelOk is isValidLabel (label: linkLabel)
  labelOk is among [false]
then
  RequestBoundary.respond (error: "INVALID_LABEL", requestId)
```

### Tables.Hosting.CreateTable:open-to-anyone#2

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Hosting.CreateTable
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
  capacityOk is isValidCapacity (capacity)
  capacityOk is among [true]
  labelOk is isValidLabel (label: linkLabel)
  labelOk is among [true]
  scoped is hasText (value: scope)
  scoped is among [false]
  start is parseTime (raw: startTime)
  end is parseTime (raw: endTime)
  cutoff is parseTime (raw: cutoffTime)
then
  Hosting.create (area, confirmedVenue, cutoffTime: cutoff, details, endTime: end, host, now, rsvpRemindersEnabled, scope, startTime: start, swipes, title)
```

### Tables.Hosting.CreateTable:open-to-anyone#3

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Hosting.create (area, confirmedVenue, cutoffTime: cutoff, details, endTime: end, host, now, rsvpRemindersEnabled, scope, startTime: start, swipes, title, gathering), asked by Tables.Hosting.CreateTable:open-to-anyone#2
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
then
  Reserving.openPool (capacity, resource: gathering)
```

### Tables.Hosting.CreateTable:open-to-anyone#4

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Reserving.openPool (capacity, resource: gathering), asked by Tables.Hosting.CreateTable:open-to-anyone#3
where
  earlier, Sessioning.current (now, session, subject: host), asked by Tables.Hosting.CreateTable
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
then
  Linking.createLink (creator: host, label: linkLabel, now, target: gathering)
```

### Tables.Hosting.CreateTable:open-to-anyone#5

Authored path: `Tables.Hosting.CreateTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 5.
- Covered by [Tables](../design/compositions/Tables.md), line 16.

```reaction
when Linking.createLink (creator: host, label: linkLabel, now, target: gathering, link, token), asked by Tables.Hosting.CreateTable:open-to-anyone#4
where
  earlier, RequestBoundary.request (area, capacity, confirmedVenue, cutoffTime, details, endTime, linkLabel, path: "/api/tables/create", requestId, rsvpRemindersEnabled, scope, session, startTime, swipes, title)
then
  RequestBoundary.respond (gathering, link, requestId, token)
```

### Tables.Hosting.MyTables

Authored path: `Tables.Hosting.MyTables`.
- Covered by [Tables](../design/compositions/Tables.md), line 9.
- Covered by [Tables](../design/compositions/Tables.md), line 17.

```reaction
when RequestBoundary.request (path: "/api/tables/mine", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Hosting.MyTables#2

Authored path: `Tables.Hosting.MyTables`.
- Covered by [Tables](../design/compositions/Tables.md), line 9.
- Covered by [Tables](../design/compositions/Tables.md), line 17.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Hosting.MyTables
where
  earlier, RequestBoundary.request (path: "/api/tables/mine", requestId, session)
then
  RequestBoundary.respond (hosted: former "the host's tables" with (host), requestId)
```

### Tables.Hosting.SetRsvpReminders

Authored path: `Tables.Hosting.SetRsvpReminders`.
- Covered by [Tables](../design/compositions/Tables.md), line 11.
- Covered by [Tables](../design/compositions/Tables.md), line 18.

```reaction
when RequestBoundary.request (gathering, path: "/api/tables/set-rsvp-reminders", requestId, rsvpRemindersEnabled, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Hosting.SetRsvpReminders#2

Authored path: `Tables.Hosting.SetRsvpReminders`.
- Covered by [Tables](../design/compositions/Tables.md), line 11.
- Covered by [Tables](../design/compositions/Tables.md), line 18.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Hosting.SetRsvpReminders
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/set-rsvp-reminders", requestId, rsvpRemindersEnabled, session)
then
  Hosting.setRsvpReminders (gathering, host, rsvpRemindersEnabled)
```

### Tables.Hosting.SetRsvpReminders#3

Authored path: `Tables.Hosting.SetRsvpReminders`.
- Covered by [Tables](../design/compositions/Tables.md), line 11.
- Covered by [Tables](../design/compositions/Tables.md), line 18.

```reaction
when Hosting.setRsvpReminders (gathering, host, rsvpRemindersEnabled), asked by Tables.Hosting.SetRsvpReminders#2
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/set-rsvp-reminders", requestId, rsvpRemindersEnabled, session)
then
  RequestBoundary.respond (requestId, rsvpRemindersEnabled, saved: true)
```

### Tables.Hosting.UpdateDetails

Authored path: `Tables.Hosting.UpdateDetails`.
- Covered by [Tables](../design/compositions/Tables.md), line 13.
- Covered by [Tables](../design/compositions/Tables.md), line 19.

```reaction
when RequestBoundary.request (area, confirmedVenue, cutoffTime, details, endTime, gathering, path: "/api/tables/update-details", requestId, session, startTime, title)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Hosting.UpdateDetails#2

Authored path: `Tables.Hosting.UpdateDetails`.
- Covered by [Tables](../design/compositions/Tables.md), line 13.
- Covered by [Tables](../design/compositions/Tables.md), line 19.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Hosting.UpdateDetails
where
  earlier, RequestBoundary.request (area, confirmedVenue, cutoffTime, details, endTime, gathering, path: "/api/tables/update-details", requestId, session, startTime, title)
  start is parseTime (raw: startTime)
  end is parseTime (raw: endTime)
  cutoff is parseTime (raw: cutoffTime)
then
  Hosting.updateDetails (area, confirmedVenue, cutoffTime: cutoff, details, endTime: end, gathering, host, now, startTime: start, title)
```

### Tables.Hosting.UpdateDetails#3

Authored path: `Tables.Hosting.UpdateDetails`.
- Covered by [Tables](../design/compositions/Tables.md), line 13.
- Covered by [Tables](../design/compositions/Tables.md), line 19.

```reaction
when Hosting.updateDetails (area, confirmedVenue, cutoffTime: cutoff, details, endTime: end, gathering, host, now, startTime: start, title), asked by Tables.Hosting.UpdateDetails#2
where
  earlier, RequestBoundary.request (area, confirmedVenue, cutoffTime, details, endTime, gathering, path: "/api/tables/update-details", requestId, session, startTime, title)
then
  RequestBoundary.respond (requestId, saved: true)
```

### Tables.Joining.AcceptTable

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when RequestBoundary.request (path: "/api/tables/accept", requestId, session, token)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Joining.AcceptTable:guest-in-scope#2

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.AcceptTable
where
  earlier, RequestBoundary.request (path: "/api/tables/accept", requestId, session, token)
  Linking._resolve (now, token) has (target: gathering)
  no Hosting._getDetails (gathering) has (host: guest)
  Hosting._getDetails (gathering) has (cutoffTime, status)
  Reserving._getAvailability (resource: gathering) has (locked)
  accepting is isAcceptingGuests (cutoffTime, locked, now, status)
  accepting is among [true]
  Hosting._getDetails (gathering) has (scope)
  scoped is hasText (value: scope)
  scoped is among [true]
  Authenticating._hasDomain (domain: scope, user: guest) has (matches)
  matches is among [true]
then
  Inviting.accept (event: gathering, guest)
```

### Tables.Joining.AcceptTable:guest-in-scope#3

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Inviting.accept (event: gathering, guest), asked by Tables.Joining.AcceptTable:guest-in-scope#2
then
  Reserving.claim (resource: gathering, user: guest)
```

### Tables.Joining.AcceptTable:guest-in-scope#4

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Reserving.claim (resource: gathering, user: guest), asked by Tables.Joining.AcceptTable:guest-in-scope#3
where
  earlier, RequestBoundary.request (path: "/api/tables/accept", requestId, session, token)
then
  RequestBoundary.respond (gathering, place: former "a guest's place at a table" with (gathering, guest), requestId)
```

### Tables.Joining.AcceptTable:guest-out-of-scope#2

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.AcceptTable
where
  earlier, RequestBoundary.request (path: "/api/tables/accept", requestId, session, token)
  Linking._resolve (now, token) has (target: gathering)
  no Hosting._getDetails (gathering) has (host: guest)
  Hosting._getDetails (gathering) has (cutoffTime, status)
  Reserving._getAvailability (resource: gathering) has (locked)
  accepting is isAcceptingGuests (cutoffTime, locked, now, status)
  accepting is among [true]
  Hosting._getDetails (gathering) has (scope)
  scoped is hasText (value: scope)
  scoped is among [true]
  Authenticating._hasDomain (domain: scope, user: guest) has (matches)
  matches is among [false]
then
  RequestBoundary.respond (error: "SCOPE_MISMATCH", requestId)
```

### Tables.Joining.AcceptTable:link-unknown#2

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.AcceptTable
where
  earlier, RequestBoundary.request (path: "/api/tables/accept", requestId, session, token)
  no Linking._resolve (now, token)
then
  RequestBoundary.respond (error: "LINK_NOT_FOUND", requestId)
```

### Tables.Joining.AcceptTable:open-to-anyone#2

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.AcceptTable
where
  earlier, RequestBoundary.request (path: "/api/tables/accept", requestId, session, token)
  Linking._resolve (now, token) has (target: gathering)
  no Hosting._getDetails (gathering) has (host: guest)
  Hosting._getDetails (gathering) has (cutoffTime, status)
  Reserving._getAvailability (resource: gathering) has (locked)
  accepting is isAcceptingGuests (cutoffTime, locked, now, status)
  accepting is among [true]
  Hosting._getDetails (gathering) has (scope)
  scoped is hasText (value: scope)
  scoped is among [false]
then
  Inviting.accept (event: gathering, guest)
```

### Tables.Joining.AcceptTable:open-to-anyone#3

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Inviting.accept (event: gathering, guest), asked by Tables.Joining.AcceptTable:open-to-anyone#2
then
  Reserving.claim (resource: gathering, user: guest)
```

### Tables.Joining.AcceptTable:open-to-anyone#4

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Reserving.claim (resource: gathering, user: guest), asked by Tables.Joining.AcceptTable:open-to-anyone#3
where
  earlier, RequestBoundary.request (path: "/api/tables/accept", requestId, session, token)
then
  RequestBoundary.respond (gathering, place: former "a guest's place at a table" with (gathering, guest), requestId)
```

### Tables.Joining.AcceptTable:own-table#2

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.AcceptTable
where
  earlier, RequestBoundary.request (path: "/api/tables/accept", requestId, session, token)
  Linking._resolve (now, token) has (target: gathering)
  Hosting._getDetails (gathering) has (host: guest)
then
  RequestBoundary.respond (error: "OWN_TABLE", requestId)
```

### Tables.Joining.AcceptTable:table-closed#2

Authored path: `Tables.Joining.AcceptTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 32.
- Covered by [Tables](../design/compositions/Tables.md), line 43.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.AcceptTable
where
  earlier, RequestBoundary.request (path: "/api/tables/accept", requestId, session, token)
  Linking._resolve (now, token) has (target: gathering)
  no Hosting._getDetails (gathering) has (host: guest)
  Hosting._getDetails (gathering) has (cutoffTime, status)
  Reserving._getAvailability (resource: gathering) has (locked)
  accepting is isAcceptingGuests (cutoffTime, locked, now, status)
  accepting is among [false]
then
  RequestBoundary.respond (error: "TABLE_CLOSED", requestId)
```

### Tables.Joining.MyPlace

Authored path: `Tables.Joining.MyPlace`.
- Covered by [Tables](../design/compositions/Tables.md), line 40.
- Covered by [Tables](../design/compositions/Tables.md), line 46.

```reaction
when RequestBoundary.request (gathering, path: "/api/tables/place", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Joining.MyPlace:host#2

Authored path: `Tables.Joining.MyPlace`.
- Covered by [Tables](../design/compositions/Tables.md), line 40.
- Covered by [Tables](../design/compositions/Tables.md), line 46.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Tables.Joining.MyPlace
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/place", requestId, session)
  Hosting._getDetails (gathering) has (host: viewer)
then
  RequestBoundary.respond (hosting: true, place: former "a guest's place at a table" with (gathering, guest: viewer), requestId)
```

### Tables.Joining.MyPlace:not-host#2

Authored path: `Tables.Joining.MyPlace`.
- Covered by [Tables](../design/compositions/Tables.md), line 40.
- Covered by [Tables](../design/compositions/Tables.md), line 46.

```reaction
when Sessioning.current (now, session, subject: viewer), asked by Tables.Joining.MyPlace
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/place", requestId, session)
  no Hosting._getDetails (gathering) has (host: viewer)
then
  RequestBoundary.respond (hosting: false, place: former "a guest's place at a table" with (gathering, guest: viewer), requestId)
```

### Tables.Joining.RemoveGuest

Authored path: `Tables.Joining.RemoveGuest`.
- Covered by [Tables](../design/compositions/Tables.md), line 36.
- Covered by [Tables](../design/compositions/Tables.md), line 45.

```reaction
when RequestBoundary.request (gathering, guest, path: "/api/tables/remove-guest", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Joining.RemoveGuest:not-host#2

Authored path: `Tables.Joining.RemoveGuest`.
- Covered by [Tables](../design/compositions/Tables.md), line 36.
- Covered by [Tables](../design/compositions/Tables.md), line 45.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Joining.RemoveGuest
where
  earlier, RequestBoundary.request (gathering, guest, path: "/api/tables/remove-guest", requestId, session)
  no Hosting._getDetails (gathering) has (host)
then
  RequestBoundary.respond (error: "NOT_HOST", requestId)
```

### Tables.Joining.RemoveGuest:not-seated#2

Authored path: `Tables.Joining.RemoveGuest`.
- Covered by [Tables](../design/compositions/Tables.md), line 36.
- Covered by [Tables](../design/compositions/Tables.md), line 45.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Joining.RemoveGuest
where
  earlier, RequestBoundary.request (gathering, guest, path: "/api/tables/remove-guest", requestId, session)
  Hosting._getDetails (gathering) has (host)
  no Reserving._getReservation (resource: gathering, user: guest)
then
  RequestBoundary.respond (error: "NOT_ACCEPTED", requestId)
```

### Tables.Joining.RemoveGuest:seated#2

Authored path: `Tables.Joining.RemoveGuest`.
- Covered by [Tables](../design/compositions/Tables.md), line 36.
- Covered by [Tables](../design/compositions/Tables.md), line 45.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Joining.RemoveGuest
where
  earlier, RequestBoundary.request (gathering, guest, path: "/api/tables/remove-guest", requestId, session)
  Hosting._getDetails (gathering) has (host)
  Reserving._getReservation (resource: gathering, user: guest) has (reservation)
then
  Reserving.cancel (reservation)
```

### Tables.Joining.RemoveGuest:seated#3

Authored path: `Tables.Joining.RemoveGuest`.
- Covered by [Tables](../design/compositions/Tables.md), line 36.
- Covered by [Tables](../design/compositions/Tables.md), line 45.

```reaction
when Reserving.cancel (reservation), asked by Tables.Joining.RemoveGuest:seated#2
where
  earlier, RequestBoundary.request (gathering, guest, path: "/api/tables/remove-guest", requestId, session)
then
  Inviting.withdraw (event: gathering, guest)
```

### Tables.Joining.RemoveGuest:seated#4

Authored path: `Tables.Joining.RemoveGuest`.
- Covered by [Tables](../design/compositions/Tables.md), line 36.
- Covered by [Tables](../design/compositions/Tables.md), line 45.

```reaction
when Inviting.withdraw (event: gathering, guest), asked by Tables.Joining.RemoveGuest:seated#3
where
  earlier, RequestBoundary.request (gathering, guest, path: "/api/tables/remove-guest", requestId, session)
then
  RequestBoundary.respond (removed: true, requestId)
```

### Tables.Joining.WithdrawTable

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when RequestBoundary.request (gathering, path: "/api/tables/withdraw", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Joining.WithdrawTable:holding-nothing#2

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.WithdrawTable
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/withdraw", requestId, session)
  no Reserving._getReservation (resource: gathering, user: guest)
  no Reserving._getWaitlistPosition (resource: gathering, user: guest)
then
  Inviting.withdraw (event: gathering, guest)
```

### Tables.Joining.WithdrawTable:holding-nothing#3

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when Inviting.withdraw (event: gathering, guest), asked by Tables.Joining.WithdrawTable:holding-nothing#2
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/withdraw", requestId, session)
then
  RequestBoundary.respond (requestId, withdrawn: true)
```

### Tables.Joining.WithdrawTable:seated#2

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.WithdrawTable
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/withdraw", requestId, session)
  Reserving._getReservation (resource: gathering, user: guest) has (reservation)
then
  Reserving.cancel (reservation)
```

### Tables.Joining.WithdrawTable:seated#3

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when Reserving.cancel (reservation), asked by Tables.Joining.WithdrawTable:seated#2
where
  earlier, Sessioning.current (now, session, subject: guest), asked by Tables.Joining.WithdrawTable
  earlier, RequestBoundary.request (gathering, path: "/api/tables/withdraw", requestId, session)
then
  Inviting.withdraw (event: gathering, guest)
```

### Tables.Joining.WithdrawTable:seated#4

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when Inviting.withdraw (event: gathering, guest), asked by Tables.Joining.WithdrawTable:seated#3
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/withdraw", requestId, session)
then
  RequestBoundary.respond (requestId, withdrawn: true)
```

### Tables.Joining.WithdrawTable:waitlist-locked#2

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.WithdrawTable
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/withdraw", requestId, session)
  Reserving._getWaitlistPosition (resource: gathering, user: guest)
  Reserving._getAvailability (resource: gathering) has (locked)
  locked is among [true]
then
  RequestBoundary.respond (error: "TABLE_CLOSED", requestId)
```

### Tables.Joining.WithdrawTable:waitlisted#2

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when Sessioning.current (now, session, subject: guest), asked by Tables.Joining.WithdrawTable
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/withdraw", requestId, session)
  Reserving._getWaitlistPosition (resource: gathering, user: guest)
  Reserving._getAvailability (resource: gathering) has (locked)
  locked is among [false]
then
  Reserving.leaveWaitlist (resource: gathering, user: guest)
```

### Tables.Joining.WithdrawTable:waitlisted#3

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when Reserving.leaveWaitlist (resource: gathering, user: guest), asked by Tables.Joining.WithdrawTable:waitlisted#2
then
  Inviting.withdraw (event: gathering, guest)
```

### Tables.Joining.WithdrawTable:waitlisted#4

Authored path: `Tables.Joining.WithdrawTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 34.
- Covered by [Tables](../design/compositions/Tables.md), line 44.

```reaction
when Inviting.withdraw (event: gathering, guest), asked by Tables.Joining.WithdrawTable:waitlisted#3
where
  earlier, RequestBoundary.request (gathering, path: "/api/tables/withdraw", requestId, session)
then
  RequestBoundary.respond (requestId, withdrawn: true)
```

### Tables.Sharing.ActivateLink

Authored path: `Tables.Sharing.ActivateLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 57.

```reaction
when RequestBoundary.request (link, path: "/api/links/activate", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Sharing.ActivateLink#2

Authored path: `Tables.Sharing.ActivateLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 57.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Sharing.ActivateLink
where
  earlier, RequestBoundary.request (link, path: "/api/links/activate", requestId, session)
then
  Linking.activateLink (creator: host, link)
```

### Tables.Sharing.ActivateLink#3

Authored path: `Tables.Sharing.ActivateLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 57.

```reaction
when Linking.activateLink (creator: host, link), asked by Tables.Sharing.ActivateLink#2
where
  earlier, RequestBoundary.request (link, path: "/api/links/activate", requestId, session)
then
  RequestBoundary.respond (activated: true, requestId)
```

### Tables.Sharing.CreateLink

Authored path: `Tables.Sharing.CreateLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 54.

```reaction
when RequestBoundary.request (gathering, label, path: "/api/links/create", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Sharing.CreateLink:is-host#2

Authored path: `Tables.Sharing.CreateLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 54.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Sharing.CreateLink
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/links/create", requestId, session)
  Hosting._getDetails (gathering) has (host)
then
  Linking.createLink (creator: host, label, now, target: gathering)
```

### Tables.Sharing.CreateLink:is-host#3

Authored path: `Tables.Sharing.CreateLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 54.

```reaction
when Linking.createLink (creator: host, label, now, target: gathering, link, token), asked by Tables.Sharing.CreateLink:is-host#2
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/links/create", requestId, session)
then
  RequestBoundary.respond (link, requestId, token)
```

### Tables.Sharing.CreateLink:not-host#2

Authored path: `Tables.Sharing.CreateLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 54.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Sharing.CreateLink
where
  earlier, RequestBoundary.request (gathering, label, path: "/api/links/create", requestId, session)
  no Hosting._getDetails (gathering) has (host)
then
  RequestBoundary.respond (error: "NOT_HOST", requestId)
```

### Tables.Sharing.ListLinks

Authored path: `Tables.Sharing.ListLinks`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 55.

```reaction
when RequestBoundary.request (gathering, path: "/api/links/list", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Sharing.ListLinks:is-host#2

Authored path: `Tables.Sharing.ListLinks`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 55.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Sharing.ListLinks
where
  earlier, RequestBoundary.request (gathering, path: "/api/links/list", requestId, session)
  Hosting._getDetails (gathering) has (host)
then
  RequestBoundary.respond (requestId, shared: former "a table's links" with (gathering))
```

### Tables.Sharing.ListLinks:not-host#2

Authored path: `Tables.Sharing.ListLinks`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 55.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Sharing.ListLinks
where
  earlier, RequestBoundary.request (gathering, path: "/api/links/list", requestId, session)
  no Hosting._getDetails (gathering) has (host)
then
  RequestBoundary.respond (error: "NOT_HOST", requestId)
```

### Tables.Sharing.RevokeLink

Authored path: `Tables.Sharing.RevokeLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 56.

```reaction
when RequestBoundary.request (link, path: "/api/links/revoke", requestId, session)
where
  now is now
then
  Sessioning.current (now, session)
```

### Tables.Sharing.RevokeLink#2

Authored path: `Tables.Sharing.RevokeLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 56.

```reaction
when Sessioning.current (now, session, subject: host), asked by Tables.Sharing.RevokeLink
where
  earlier, RequestBoundary.request (link, path: "/api/links/revoke", requestId, session)
then
  Linking.revokeLink (creator: host, link)
```

### Tables.Sharing.RevokeLink#3

Authored path: `Tables.Sharing.RevokeLink`.
- Covered by [Tables](../design/compositions/Tables.md), line 51.
- Covered by [Tables](../design/compositions/Tables.md), line 56.

```reaction
when Linking.revokeLink (creator: host, link), asked by Tables.Sharing.RevokeLink#2
where
  earlier, RequestBoundary.request (link, path: "/api/links/revoke", requestId, session)
then
  RequestBoundary.respond (requestId, revoked: true)
```

### Tables.Viewing.ViewTable:link-active

Authored path: `Tables.Viewing.ViewTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 24.
- Covered by [Tables](../design/compositions/Tables.md), line 27.

```reaction
when RequestBoundary.request (path: "/api/tables/view", requestId, token)
where
  now is now
  Linking._resolve (now, token) has (target: gathering)
  Hosting._getDetails (gathering) has (area, confirmedVenue, cutoffTime, details, endTime, host, rsvpRemindersEnabled, scope, startTime, status, swipes, title)
  Reserving._getAvailability (resource: gathering) has (capacity, locked, remaining, reservedCount, waitlistCount)
then
  RequestBoundary.respond (area, capacity, confirmedVenue, cutoffTime, details, endTime, gathering, host: former "a person's first name" with (user: host), locked, remaining, requestId, reservedCount, rsvpRemindersEnabled, scope, startTime, status, swipes, title, waitlistCount)
```

### Tables.Viewing.ViewTable:link-unknown

Authored path: `Tables.Viewing.ViewTable`.
- Covered by [Tables](../design/compositions/Tables.md), line 24.
- Covered by [Tables](../design/compositions/Tables.md), line 27.

```reaction
when RequestBoundary.request (path: "/api/tables/view", requestId, token)
where
  now is now
  no Linking._resolve (now, token)
then
  RequestBoundary.respond (error: "LINK_NOT_FOUND", requestId)
```

## Endpoint input contracts

Before recording an action ask, the boundary rejects a body that is not an
object or lacks a required key. The response uses `INVALID_INPUT` and names
the path or missing key. A declared default fills an absent key. Endpoints
not listed here have no explicit input contract.

- `/api/links/activate` — requires `session`, `link`
- `/api/links/create` — requires `session`, `gathering`; fills `label` with null when absent
- `/api/links/list` — requires `session`, `gathering`
- `/api/links/revoke` — requires `session`, `link`
- `/api/links/send-invites` — requires `session`, `gathering`, `token`, `recipients`; fills `note` with "" when absent
- `/api/profiles/clear` — requires `session`
- `/api/profiles/me` — requires `session`
- `/api/profiles/save` — requires `session`; fills `allergies` with null when absent; fills `budgetPreferences` with [] when absent; fills `cuisinePreferences` with [] when absent; fills `dietaryRestrictions` with [] when absent; fills `notes` with null when absent; fills `preferredName` with null when absent; fills `walkPreferenceMinutes` with null when absent
- `/api/settings/me` — requires `session`
- `/api/settings/save` — requires `session`, `statusUpdatesEnabled`, `remindersEnabled`; fills `preferredName` with null when absent
- `/api/tables/accept` — requires `session`, `token`
- `/api/tables/create` — requires `session`, `title`, `area`, `startTime`, `endTime`, `cutoffTime`, `capacity`; fills `confirmedVenue` with null when absent; fills `details` with null when absent; fills `linkLabel` with null when absent; fills `rsvpRemindersEnabled` with null when absent; fills `scope` with null when absent; fills `swipes` with null when absent
- `/api/tables/mine` — requires `session`
- `/api/tables/place` — requires `session`, `gathering`
- `/api/tables/poll` — requires `session`, `gathering`
- `/api/tables/poll/add` — requires `session`, `gathering`, `label`
- `/api/tables/poll/choose-venue` — requires `session`, `gathering`, `option`
- `/api/tables/poll/remove` — requires `session`, `gathering`, `option`
- `/api/tables/poll/search` — requires `session`, `gathering`; fills `query` with null when absent
- `/api/tables/poll/suggest` — requires `session`, `gathering`; fills `diners` with null when absent
- `/api/tables/poll/unvote` — requires `session`, `gathering`, `option`
- `/api/tables/poll/vote` — requires `session`, `gathering`, `option`
- `/api/tables/profiles` — requires `session`, `gathering`
- `/api/tables/remove-guest` — requires `session`, `gathering`, `guest`
- `/api/tables/set-rsvp-reminders` — requires `session`, `gathering`, `rsvpRemindersEnabled`
- `/api/tables/update-details` — requires `session`, `gathering`, `title`, `area`, `startTime`, `endTime`, `cutoffTime`; fills `confirmedVenue` with null when absent; fills `details` with null when absent
- `/api/tables/view` — requires `token`
- `/api/tables/withdraw` — requires `session`, `gathering`
- `/auth/logout` — requires `session`
- `/auth/me` — fills `session` with null when absent
- `/auth/petrock/callback` — requires `code`, `state`
- `/auth/petrock/start` — fills `returnTo` with null when absent
- `/auth/test-login` — fills `account` with null when absent; fills `returnTo` with null when absent
- `/gatherings/book` — requires `session`, `gathering`; fills `venue` with null when absent
- `/gatherings/cancel` — requires `session`, `gathering`
- `/gatherings/confirm` — requires `session`, `gathering`
- `/gatherings/create` — requires `session`, `title`, `area`, `startTime`, `endTime`, `cutoffTime`, `capacity`; fills `confirmedVenue` with "" when absent; fills `details` with "" when absent
- `/gatherings/mine` — requires `session`
- `/gatherings/view` — requires `session`, `gathering`
