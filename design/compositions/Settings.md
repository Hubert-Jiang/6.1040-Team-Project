# Settings

## Managing notification preferences and preferred name

A signed-in user [reads their settings](reaction:Settings.Self.GetSettings) by sending their `session`. Binding [current time](computation:now) (from `design/compositions/Auth.md`), `Sessioning.current` resolves `session` to `user`, refusing `UNKNOWN_SESSION` when the session is inactive so requests never self-assert identity. The endpoint reads `Authenticating._getUser` for verified `email` and optional Touchstone `name` (`accountName`), refusing `UNKNOWN_SESSION` if `Authenticating._getUser` returns no row for `user`. It reads `Setting._getSettings` for `user` (`statusUpdatesEnabled` and `remindersEnabled`, each defaulting to `true` when no `Setting` row exists yet) and optional `Profiling._getProfile` for `user` (`preferredName`, absent/`null` when no `Profiling` row exists yet). Using [display name resolution](computation:resolveDisplayName) (from `design/compositions/Profiles.md`), it computes `displayName` (`preferredName -> accountName -> email`) and returns `preferredName`, `displayName`, `email`, `accountName`, `statusUpdatesEnabled`, and `remindersEnabled`.

A signed-in user [saves their settings](reaction:Settings.Self.SaveSettings) by sending their `session`, `statusUpdatesEnabled`, `remindersEnabled`, and optional `preferredName`. After `Sessioning.current` resolves `user` at [current time](computation:now) (refusing `UNKNOWN_SESSION`), `Setting.setSettings` validates and updates `statusUpdatesEnabled` and `remindersEnabled` (`INVALID_SETTINGS` leaves stored settings and profile unchanged). Using [supplied check](computation:isSupplied), when `preferredName` is supplied (including an empty string to clear it), the endpoint reads optional `Profiling._getProfile` for `user` and calls `Profiling.setProfile` with `preferredName`, preserving any existing `dietaryRestrictions`, `budgetPreferences`, `walkPreferenceMinutes`, `cuisinePreferences`, and `notes` when a `Profiling` row exists or supplying empty `[]` sets and absent/`null` optional fields when no profile exists yet; `Profiling.setProfile` enforces the 80-character limit (`INVALID_PROFILE`). When `isSupplied(preferredName)` is false, existing `Profiling` state is left unchanged. If `Profiling.setProfile` refuses after `Setting.setSettings` succeeds, `Setting` already reflects the updated flags while `Profiling` remains unchanged, and retrying `SaveSettings` with valid inputs converges both stores. After `Setting.setSettings` (and `Profiling.setProfile`, when `isSupplied(preferredName)` is true) succeeds, the endpoint reads optional `Profiling._getProfile` for `user` (`whether`) and returns `saved: true` together with the saved `statusUpdatesEnabled`, `remindersEnabled`, and the persisted `preferredName` from `Profiling._getProfile` (or absent/`null` when no profile or no `preferredName` is stored) in both branches.

```endpoints
Settings.Self.GetSettings at /api/settings/me
Settings.Self.SaveSettings at /api/settings/save
```

Shared computation [current time](computation:now) uses `now() : DateTime` declared in `design/compositions/Auth.md`, and [display name resolution](computation:resolveDisplayName) uses `resolveDisplayName(preferredName?: String, accountName?: String, email: String) : String` declared in `design/compositions/Profiles.md`.

```computations
isSupplied(value?: String) : Flag
  Returns true when value is present (even if an empty string), otherwise false.
```
