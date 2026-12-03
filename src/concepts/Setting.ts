import { type Collection, type Db, MongoServerError } from "mongodb";

export class InvalidSettings extends Error {}

interface SettingDoc {
  _id: string;
  statusUpdatesEnabled: boolean;
  remindersEnabled: boolean;
  defaultRsvpRemindersEnabled: boolean;
}

const DEFAULT_SETTINGS = {
  statusUpdatesEnabled: true,
  remindersEnabled: true,
  defaultRsvpRemindersEnabled: true,
} as const;

/** Stores each user's notification and default hosting preference flags with enabled-by-default semantics. */
export class SettingConcept {
  readonly #settings: Collection<SettingDoc>;

  constructor(database: Db, name = "Setting") {
    this.#settings = database.collection(`${name.toLowerCase()}.settings`);
  }

  /** Saves or replaces the user's notification and default RSVP reminder flags. */
  async setSettings({
    user,
    statusUpdatesEnabled,
    remindersEnabled,
    defaultRsvpRemindersEnabled,
  }: {
    user: string;
    statusUpdatesEnabled: boolean;
    remindersEnabled: boolean;
    defaultRsvpRemindersEnabled: boolean;
  }): Promise<{}> {
    if (
      typeof statusUpdatesEnabled !== "boolean" ||
      typeof remindersEnabled !== "boolean" ||
      typeof defaultRsvpRemindersEnabled !== "boolean"
    ) {
      throw new InvalidSettings("Notification and reminder preferences must be boolean flags.");
    }

    const doc: SettingDoc = {
      _id: user,
      statusUpdatesEnabled,
      remindersEnabled,
      defaultRsvpRemindersEnabled,
    };

    try {
      await this.#settings.replaceOne({ _id: user }, doc, { upsert: true });
    } catch (error) {
      if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
      await this.#settings.replaceOne({ _id: user }, doc, { upsert: true });
    }
    return {};
  }

  /** Returns the user's stored settings, or all-true defaults when no settings row exists. */
  async _getSettings({
    user,
  }: {
    user: string;
  }): Promise<{
    statusUpdatesEnabled: boolean;
    remindersEnabled: boolean;
    defaultRsvpRemindersEnabled: boolean;
  }> {
    if (typeof user !== "string" || !user) {
      return { ...DEFAULT_SETTINGS };
    }
    const found = await this.#settings.findOne({ _id: user });
    if (!found) {
      return { ...DEFAULT_SETTINGS };
    }
    return {
      statusUpdatesEnabled: found.statusUpdatesEnabled,
      remindersEnabled: found.remindersEnabled,
      defaultRsvpRemindersEnabled: found.defaultRsvpRemindersEnabled,
    };
  }
}
