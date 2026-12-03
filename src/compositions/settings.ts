import { endpoint, receive, respond } from "@mit-sdg/sync-engine/boundary";
import { compute, is, no, where, whether } from "@mit-sdg/sync-engine/language";
import { computations, concepts } from "../concepts.ts";

const { Authenticating, Profiling, Sessioning, Setting } = concepts;

const GetSettings = endpoint(
  "/api/settings/me",
  ({ session, now, user, email, accountName, displayName, preferredName, statusUpdatesEnabled, remindersEnabled }) =>
    receive({ session })
      .then(where(compute(computations.now, {}, now)).then(Sessioning.current({ session, now }).responds({ subject: user })))
      .then(
        where(no(Authenticating._getUser({ user })))
          .then(respond({ error: "UNKNOWN_SESSION" }))
          .named("unknown-user"),
        where(
          Authenticating._getUser({ user }).is({ email }),
          whether(Authenticating._getUser({ user }).is({ name: accountName })),
          Setting._getSettings({ user }).is({ statusUpdatesEnabled, remindersEnabled }),
          whether(Profiling._getProfile({ user }).is({ preferredName })),
          compute(computations.resolveDisplayName, { preferredName, accountName, email }, displayName),
        )
          .then(
            respond({
              preferredName,
              displayName,
              email,
              accountName,
              statusUpdatesEnabled,
              remindersEnabled,
            }),
          )
          .named("with-user"),
      ),
  { input: { required: ["session"] } },
);

const SaveSettings = endpoint(
  "/api/settings/save",
  ({
    session,
    statusUpdatesEnabled,
    remindersEnabled,
    preferredName,
    now,
    user,
    supplied,
    dietaryRestrictions,
    budgetPreferences,
    walkPreferenceMinutes,
    cuisinePreferences,
    notes,
    savedPreferredName,
    savedStatusUpdatesEnabled,
    savedRemindersEnabled,
    settledPreferredName,
    settledStatusUpdatesEnabled,
    settledRemindersEnabled,
  }) =>
    receive({ session, statusUpdatesEnabled, remindersEnabled, preferredName })
      .then(where(compute(computations.now, {}, now)).then(Sessioning.current({ session, now }).responds({ subject: user })))
      .then(Setting.setSettings({ user, statusUpdatesEnabled, remindersEnabled }))
      .then(
        where(
          compute(computations.isSupplied, { value: preferredName }, supplied),
          is.among(supplied, [false]),
          Setting._getSettings({ user }).is({
            statusUpdatesEnabled: savedStatusUpdatesEnabled,
            remindersEnabled: savedRemindersEnabled,
          }),
          whether(Profiling._getProfile({ user }).is({ preferredName: savedPreferredName })),
        )
          .then(
            respond({
              saved: true,
              statusUpdatesEnabled: savedStatusUpdatesEnabled,
              remindersEnabled: savedRemindersEnabled,
              preferredName: savedPreferredName,
            }),
          )
          .named("without-preferred-name"),
        where(
          compute(computations.isSupplied, { value: preferredName }, supplied),
          is.among(supplied, [true]),
          Profiling._getProfile({ user }).is({
            dietaryRestrictions,
            budgetPreferences,
            walkPreferenceMinutes,
            cuisinePreferences,
            notes,
          }),
        ).then(
          Profiling.setProfile({
            user,
            preferredName,
            dietaryRestrictions,
            budgetPreferences,
            walkPreferenceMinutes,
            cuisinePreferences,
            notes,
          }),
        ).named("with-existing-profile"),
        where(
          compute(computations.isSupplied, { value: preferredName }, supplied),
          is.among(supplied, [true]),
          no(Profiling._getProfile({ user })),
        ).then(
          Profiling.setProfile({
            user,
            preferredName,
            dietaryRestrictions: [],
            budgetPreferences: [],
            cuisinePreferences: [],
          }),
        ).named("without-existing-profile"),
      )
      .afterFlowSettles()
      .where(
        compute(computations.isSupplied, { value: preferredName }, supplied),
        is.among(supplied, [true]),
        Setting._getSettings({ user }).is({
          statusUpdatesEnabled: settledStatusUpdatesEnabled,
          remindersEnabled: settledRemindersEnabled,
        }),
        whether(Profiling._getProfile({ user }).is({ preferredName: settledPreferredName })),
      )
      .then(
        respond({
          saved: true,
          statusUpdatesEnabled: settledStatusUpdatesEnabled,
          remindersEnabled: settledRemindersEnabled,
          preferredName: settledPreferredName,
        }),
      ),
  {
    input: {
      required: ["session", "statusUpdatesEnabled", "remindersEnabled"],
      defaults: { preferredName: null },
    },
  },
);

export const settingsComposition = {
  Self: { GetSettings, SaveSettings },
};
