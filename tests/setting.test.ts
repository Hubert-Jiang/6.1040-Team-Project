import { describe, expect, test } from "bun:test";
import { InvalidSettings, SettingConcept } from "../src/concepts/Setting.ts";
import { testDatabase } from "./support/mongo.ts";

describe("SettingConcept", () => {
  test("principle: defaults to true, saves settings, and replaces them on subsequent updates", async () => {
    const setting = new SettingConcept(await testDatabase());

    const defaults = await setting._getSettings({ user: "bea" });
    expect(defaults).toEqual({
      statusUpdatesEnabled: true,
      remindersEnabled: true,
    });
    expect(Object.keys(defaults).sort()).toEqual([
      "remindersEnabled",
      "statusUpdatesEnabled",
    ]);

    expect(
      await setting.setSettings({
        user: "bea",
        statusUpdatesEnabled: false,
        remindersEnabled: true,
      }),
    ).toEqual({});

    expect(await setting._getSettings({ user: "bea" })).toEqual({
      statusUpdatesEnabled: false,
      remindersEnabled: true,
    });

    expect(
      await setting.setSettings({
        user: "bea",
        statusUpdatesEnabled: true,
        remindersEnabled: false,
      }),
    ).toEqual({});

    expect(await setting._getSettings({ user: "bea" })).toEqual({
      statusUpdatesEnabled: true,
      remindersEnabled: false,
    });

    // Other users still see defaults
    expect(await setting._getSettings({ user: "alice" })).toEqual({
      statusUpdatesEnabled: true,
      remindersEnabled: true,
    });
  });

  test("refuses InvalidSettings for non-boolean flags without mutating stored state", async () => {
    const setting = new SettingConcept(await testDatabase());

    await setting.setSettings({
      user: "bea",
      statusUpdatesEnabled: false,
      remindersEnabled: true,
    });

    const invalidInputs = [
      { statusUpdatesEnabled: "true" as unknown as boolean, remindersEnabled: true },
      { statusUpdatesEnabled: true, remindersEnabled: 1 as unknown as boolean },
      { statusUpdatesEnabled: true, remindersEnabled: null as unknown as boolean },
      { statusUpdatesEnabled: undefined as unknown as boolean, remindersEnabled: false },
    ];

    for (const input of invalidInputs) {
      await expect(setting.setSettings({ user: "bea", ...input })).rejects.toThrow(
        new InvalidSettings("Notification and reminder preferences must be boolean flags."),
      );
    }

    expect(await setting._getSettings({ user: "bea" })).toEqual({
      statusUpdatesEnabled: false,
      remindersEnabled: true,
    });
  });

  test("isolates collections by concept name", async () => {
    const db = await testDatabase();
    const first = new SettingConcept(db, "Setting");
    const second = new SettingConcept(db, "OtherSetting");

    await first.setSettings({
      user: "shared-id",
      statusUpdatesEnabled: false,
      remindersEnabled: false,
    });

    expect(await first._getSettings({ user: "shared-id" })).toEqual({
      statusUpdatesEnabled: false,
      remindersEnabled: false,
    });
    expect(await second._getSettings({ user: "shared-id" })).toEqual({
      statusUpdatesEnabled: true,
      remindersEnabled: true,
    });
  });

  test("handles concurrent setSettings updates for the same user consistently", async () => {
    const setting = new SettingConcept(await testDatabase());

    const payloads = Array.from({ length: 12 }, (_, i) => ({
      user: "racer",
      statusUpdatesEnabled: i % 2 === 0,
      remindersEnabled: i % 3 === 0,
    }));

    await Promise.all(payloads.map((payload) => setting.setSettings(payload)));

    const actual = await setting._getSettings({ user: "racer" });
    expect(
      payloads.some(
        (p) =>
          p.statusUpdatesEnabled === actual.statusUpdatesEnabled &&
          p.remindersEnabled === actual.remindersEnabled,
      ),
    ).toBe(true);
  });
});
