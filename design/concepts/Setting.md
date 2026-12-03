# Setting

## Purpose

Store each user's notification and default hosting preference flags with enabled-by-default semantics, independently of authentication identity, shareable dining profiles, or outbound delivery logs.

## Principle

Bea signs in with no stored `Settings` row yet, so `_getSettings` returns `statusUpdatesEnabled: true`, `remindersEnabled: true`, and `defaultRsvpRemindersEnabled: true`. She saves `setSettings` with `statusUpdatesEnabled: false`, `remindersEnabled: true`, and `defaultRsvpRemindersEnabled: false`; subsequent `_getSettings` reads return those exact values, and another `setSettings` call replaces them.

## Types

```types
external User
  An authenticated user whose notification and hosting-default preferences are stored.
```

## State

```state
a set of Settings with
  a unique User
  a statusUpdatesEnabled Flag
  a remindersEnabled Flag
  a defaultRsvpRemindersEnabled Flag
```

## Actions

```actions
setSettings (user: User, statusUpdatesEnabled: Flag, remindersEnabled: Flag, defaultRsvpRemindersEnabled: Flag) : returns ()
  where statusUpdatesEnabled is not a Flag or remindersEnabled is not a Flag or defaultRsvpRemindersEnabled is not a Flag
  then
    refuses INVALID_SETTINGS "Notification and reminder preferences must be boolean flags."
  where statusUpdatesEnabled is a Flag and remindersEnabled is a Flag and defaultRsvpRemindersEnabled is a Flag
  then
    add or update the Setting in Settings for user with statusUpdatesEnabled, remindersEnabled, and defaultRsvpRemindersEnabled
    returns
```

## Queries

```queries
_getSettings (user: User) : one (statusUpdatesEnabled: Flag, remindersEnabled: Flag, defaultRsvpRemindersEnabled: Flag)
  answers statusUpdatesEnabled, remindersEnabled, and defaultRsvpRemindersEnabled from user's Setting in Settings when present
  answers true for all three flags when user has no Setting in Settings
```
