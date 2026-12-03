# Settings

## Managing notification and reminder preferences

A signed-in user [reads their notification settings](reaction:Settings.Self.GetSettings) by sending their `session`. Binding [current time](computation:now) (from `design/compositions/Auth.md`), `Sessioning.current` resolves `session` to `user`, refusing `UNKNOWN_SESSION` when the session is inactive so requests never self-assert identity. The endpoint reads `Setting._getSettings` for `user` and returns `statusUpdatesEnabled`, `remindersEnabled`, and `defaultRsvpRemindersEnabled` (each defaulting to `true` when no `Setting` row exists yet).

A signed-in user [saves their notification settings](reaction:Settings.Self.SaveSettings) by sending their `session`, `statusUpdatesEnabled`, `remindersEnabled`, and `defaultRsvpRemindersEnabled`. After `Sessioning.current` resolves `user` at [current time](computation:now) (refusing `UNKNOWN_SESSION`), `Setting.setSettings` is the sole mutator and validates that all three fields are boolean flags (`INVALID_SETTINGS` leaves stored settings unchanged). The endpoint returns `saved: true` together with the saved `statusUpdatesEnabled`, `remindersEnabled`, and `defaultRsvpRemindersEnabled` only after `Setting.setSettings` succeeds. Changes to `defaultRsvpRemindersEnabled` apply to newly created tables and do not retroactively alter existing gatherings.

```endpoints
Settings.Self.GetSettings at /api/settings/me
Settings.Self.SaveSettings at /api/settings/save
```

Shared computation [current time](computation:now) uses `now() : DateTime` declared in `design/compositions/Auth.md`.
