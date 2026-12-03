import { endpoint, receive, respond } from "@mit-sdg/sync-engine/boundary";
import { compute, where } from "@mit-sdg/sync-engine/language";
import { computations, concepts } from "../concepts.ts";

const { Sessioning, Setting } = concepts;

const GetSettings = endpoint(
  "/api/settings/me",
  ({ session, now, user, statusUpdatesEnabled, remindersEnabled, defaultRsvpRemindersEnabled }) =>
    receive({ session })
      .then(where(compute(computations.now, {}, now)).then(Sessioning.current({ session, now }).responds({ subject: user })))
      .then(
        where(
          Setting._getSettings({ user }).is({
            statusUpdatesEnabled,
            remindersEnabled,
            defaultRsvpRemindersEnabled,
          }),
        ).then(respond({ statusUpdatesEnabled, remindersEnabled, defaultRsvpRemindersEnabled })),
      ),
  { input: { required: ["session"] } },
);

const SaveSettings = endpoint(
  "/api/settings/save",
  ({ session, statusUpdatesEnabled, remindersEnabled, defaultRsvpRemindersEnabled, now, user }) =>
    receive({ session, statusUpdatesEnabled, remindersEnabled, defaultRsvpRemindersEnabled })
      .then(where(compute(computations.now, {}, now)).then(Sessioning.current({ session, now }).responds({ subject: user })))
      .then(
        Setting.setSettings({
          user,
          statusUpdatesEnabled,
          remindersEnabled,
          defaultRsvpRemindersEnabled,
        }),
      )
      .then(respond({ saved: true, statusUpdatesEnabled, remindersEnabled, defaultRsvpRemindersEnabled })),
  {
    input: {
      required: ["session", "statusUpdatesEnabled", "remindersEnabled", "defaultRsvpRemindersEnabled"],
    },
  },
);

export const settingsComposition = {
  Self: { GetSettings, SaveSettings },
};
