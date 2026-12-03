import { type Collection, type Db, MongoServerError } from "mongodb";

export class InvalidSettings extends Error {}

interface SettingDoc {
  _id: string;
  statusUpdatesEnabled: boolean;
  remindersEnabled: boolean;
}

const DEFAULT_SETTINGS = {
  statusUpdatesEnabled: true,
  remindersEnabled: true,
} as const;

/** Stores each user's notification preference flags with enabled-by-default semantics. */
export class SettingConcept {
  readonly #settings: Collection<SettingDoc>;

  constructor(database: Db, name = "Setting") {
    this.#settings = database.collection(`${name.toLowerCase()}.settings`);
  }

  /** Saves or replaces the user's notification and reminder flags. */
  async setSettings({
    user,
    statusUpdatesEnabled,
    remindersEnabled,
  }: {
    user: string;
    statusUpdatesEnabled: boolean;
    remindersEnabled: boolean;
  }): Promise<{}> {
    if (
      typeof statusUpdatesEnabled !== "boolean" ||
      typeof remindersEnabled !== "boolean"
    ) {
      throw new InvalidSettings("Notification and reminder preferences must be boolean flags.");
    }

    const doc: SettingDoc = {
      _id: user,
      statusUpdatesEnabled,
      remindersEnabled,
    };

    try {
      await this.#settings.replaceOne({ _id: user }, doc, { upsert: true });
    } catch (error) {
      if (!(error instanceof MongoServerError && error.code === 11000)) throw error;
      await this.#settings.replaceOne({ _id: user }, doc, { upsert: true });
    }
    return {};
  }

  /** Returns the user's stored settings, or true-for-both defaults when no settings row exists. */
  async _getSettings({
    user,
  }: {
    user: string;
  }): Promise<{
    statusUpdatesEnabled: boolean;
    remindersEnabled: boolean;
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
    };
  }
}
