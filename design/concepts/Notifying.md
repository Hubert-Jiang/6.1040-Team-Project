# Notifying

## Purpose

Deliver personalized outbound email invitations and event status updates with calendar attachments and links over opaque scopes and senders, recording an append-only delivery log without owning event lifecycles, reservations, or shareable link tokens.

## Principle

A host sends an invite batch for a gathering to 1 to 20 `(name, email)` recipients with an optional personal note. Each deduplicated recipient receives a personalized email containing explicit `America/New_York` event times, a UTC `.ics` calendar attachment, and a Google Calendar link, and each delivery attempt is recorded in `Deliveries`. When a gathering's status changes or a waitlisted guest is promoted, `notifyEventUpdate` sends a best-effort personalized update email and records `SENT`, `SKIPPED`, or `FAILED` without failing the triggering flow.

## Types

```types
external Scope
  The gathering or resource scope for which outbound notifications are sent.

external Sender
  An authenticated user initiating an outbound invite batch.

UpdateKind is CONFIRMED or BOOKED or CANCELLED or EXPIRED or PROMOTED or DETAILS_UPDATED or HOST_CONFIRM_REMINDER or RSVP_REMINDER or HOST_BOOK_REMINDER or EVENT_REMINDER

opaque RecipientList
  A non-empty list of 1 to 20 `{ name: String, email: String }` recipient pairs.
```

## State

```state
a set of Deliveries with
  a scope Scope
  a kind String
  a recipientEmail String
  a recipientName String
  a status String
  a createdAt DateTime
  Rule: status is SENT, SKIPPED, or FAILED
```

## Actions

```actions
sendInviteBatch (scope: Scope, sender: Sender, senderName: String, eventTitle: String, area: String, confirmedVenue?: String, startTime: DateTime, endTime: DateTime, cutoffTime: DateTime, details?: String, invitePath: String, recipients: RecipientList, note?: String, now: DateTime) : returns (sentCount: Number)
  where recipients has fewer than 1 or more than 20 entries or any trimmed name is empty or exceeds 80 characters or any trimmed email is not a valid @mit.edu address or (note is present and trimmed note exceeds 300 characters)
  then
    refuses INVALID_INVITE_EMAIL "Provide 1 to 20 valid recipient names and @mit.edu email addresses, with an optional note of at most 300 characters."
  where recipients has 1 to 20 valid @mit.edu entries and (note is absent or trimmed note is at most 300 characters) and external email delivery is configured and fails
  then
    record any deliveries attempted before the failure in Deliveries with status FAILED and createdAt now
    refuses EMAIL_DELIVERY_FAILED "Could not send invite emails right now; please try again."
  where recipients has 1 to 20 valid @mit.edu entries and (note is absent or trimmed note is at most 300 characters) and external email delivery succeeds or is unconfigured
  then
    deduplicate recipients case-insensitively by trimmed email and send one personalized invite email per recipient with UTC .ics attachment and Google Calendar link
    add one Delivery in Deliveries per deduplicated recipient with scope, kind "INVITE", recipientEmail, recipientName, status "SENT" or "SKIPPED", and createdAt now
    count the deduplicated recipients in this batch as sentCount
    returns sentCount

notifyEventUpdate (scope: Scope, recipientEmail: String, recipientName: String, updateKind: UpdateKind, eventTitle: String, area: String, confirmedVenue?: String, startTime: DateTime, endTime: DateTime, cutoffTime?: DateTime, invitePath?: String, now: DateTime) : returns ()
  where true
  then
    attempt best-effort delivery of a personalized status update or reminder email for updateKind with UTC .ics attachment and Google Calendar link
    add a Delivery in Deliveries with scope, kind updateKind, recipientEmail, recipientName, status "SENT" on success or "SKIPPED" when unconfigured or "FAILED" on delivery error, and createdAt now
    returns
```

## Queries

```queries
_listDeliveries (scope: Scope) : many (delivery: Delivery, kind: String, recipientEmail: String, recipientName: String, status: String, createdAt: DateTime)
  answers every Delivery in Deliveries for scope with its kind, recipientEmail, recipientName, status, and createdAt
  answers no rows when scope has no deliveries
  orders rows by createdAt descending, then Delivery identity

_hasDelivery (scope: Scope, kind: String, recipientEmail: String) : one (delivered: Flag)
  answers delivered true when Deliveries has a row matching scope, kind, and case-insensitive recipientEmail with status "SENT" or "SKIPPED", otherwise false
```
