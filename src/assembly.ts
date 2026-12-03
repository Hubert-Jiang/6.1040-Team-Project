import { assemble } from "@mit-sdg/sync-engine/assembly";
import type { Db } from "mongodb";
import type { PetrockClient } from "./auth/petrock.ts";
import { authComposition } from "./compositions/auth.ts";
import { tablesComposition } from "./compositions/tables.ts";
import { gatheringsComposition } from "./compositions/gatherings.ts";
import { notificationsComposition } from "./compositions/notifications.ts";
import { pollsComposition } from "./compositions/polls.ts";
import { profilesComposition } from "./compositions/profiles.ts";
import { settingsComposition } from "./compositions/settings.ts";
import { applicationConceptSet } from "./concepts.ts";
import type { EmailClient } from "./email/brevo.ts";

// Allows static artifact generation (`sync-engine artifacts pin`) without opening a live Mongo connection.
const inspectionDb = { collection: () => ({ createIndex: () => Promise.resolve() }) } as unknown as Db;

export function assembleApplication({
  database = inspectionDb,
  petrock,
  emailClient,
  publicOrigin,
}: { database?: Db; petrock?: PetrockClient; emailClient?: EmailClient; publicOrigin?: string } = {}) {
  return assemble({
    conceptSet: applicationConceptSet,
    instances: applicationConceptSet.implementations("mongo", { database, petrock, emailClient, publicOrigin }),
    composition: {
      Auth: authComposition,
      Gatherings: gatheringsComposition,
      Tables: tablesComposition,
      Profiles: profilesComposition,
      Polls: pollsComposition,
      Notifications: notificationsComposition,
      Settings: settingsComposition,
    },
  });
}
