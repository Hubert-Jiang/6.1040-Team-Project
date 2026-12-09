import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { createHttpClient, type HttpClientError } from "@mit-sdg/sync-engine-http/client";
import type { Client } from "@mit-sdg/sync-engine/client";
import type { Db } from "mongodb";
import type { AppWireHttp } from "../generated/wire.ts";
import { AuthenticatingConcept } from "../src/concepts/Authenticating.ts";
import { SessioningConcept } from "../src/concepts/Sessioning.ts";
import { startHost } from "../src/host.ts";
import { calendarHref, googleCalendarHref } from "../web/commitment.ts";
import { DINING_HALLS, DINING_HOURS_URL } from "../web/dining-halls.ts";
import { createLiveRefresher, type EventListenerTarget, type VisibilityDocumentTarget } from "../web/live-refresh.ts";
import { encodeQrMatrix, qrMatrixToPath, renderQrSvgData } from "../web/qr.ts";
import { testDatabase } from "./support/mongo.ts";

function createTestHarness() {
  const focusListeners = new Set<() => void>();
  const pageHideListeners = new Set<() => void>();
  const visibilityListeners = new Set<() => void>();
  let visibilityState = "visible";

  const windowTarget: EventListenerTarget<"focus" | "pagehide"> = {
    addEventListener(type, listener) {
      if (type === "focus") focusListeners.add(listener);
      if (type === "pagehide") pageHideListeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "focus") focusListeners.delete(listener);
      if (type === "pagehide") pageHideListeners.delete(listener);
    },
  };

  const documentTarget: VisibilityDocumentTarget = {
    get visibilityState() {
      return visibilityState;
    },
    addEventListener(type, listener) {
      if (type === "visibilitychange") visibilityListeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "visibilitychange") visibilityListeners.delete(listener);
    },
  };

  let nextTimerId = 1;
  const intervals = new Map<number, { fn: () => void; ms: number }>();
  let clearedCount = 0;

  const setIntervalFn = (fn: () => void, ms: number) => {
    const id = nextTimerId++;
    intervals.set(id, { fn, ms });
    return id as unknown as ReturnType<typeof setInterval>;
  };

  const clearIntervalFn = (id: ReturnType<typeof setInterval>) => {
    if (intervals.delete(id as unknown as number)) {
      clearedCount += 1;
    }
  };

  return {
    windowTarget,
    documentTarget,
    setIntervalFn,
    clearIntervalFn,
    get focusListenerCount() {
      return focusListeners.size;
    },
    get pageHideListenerCount() {
      return pageHideListeners.size;
    },
    get visibilityListenerCount() {
      return visibilityListeners.size;
    },
    get activeIntervalCount() {
      return intervals.size;
    },
    get clearedCount() {
      return clearedCount;
    },
    get registeredIntervalMs() {
      return Array.from(intervals.values()).map((entry) => entry.ms);
    },
    tick() {
      for (const entry of intervals.values()) {
        entry.fn();
      }
    },
    emitFocus() {
      for (const listener of focusListeners) {
        listener();
      }
    },
    emitPageHide() {
      for (const listener of Array.from(pageHideListeners)) {
        listener();
      }
    },
    setVisibility(next: "visible" | "hidden") {
      visibilityState = next;
      for (const listener of visibilityListeners) {
        listener();
      }
    },
  };
}

describe("createLiveRefresher", () => {
  test("polls at 2500 ms by default and invokes refresh on each tick", async () => {
    const harness = createTestHarness();
    let calls = 0;
    const refresher = createLiveRefresher({
      refresh: () => {
        calls += 1;
      },
      windowTarget: harness.windowTarget,
      documentTarget: harness.documentTarget,
      setIntervalFn: harness.setIntervalFn,
      clearIntervalFn: harness.clearIntervalFn,
    });

    refresher.start();
    expect(harness.registeredIntervalMs).toEqual([2500]);
    expect(calls).toBe(0);

    harness.tick();
    await Promise.resolve();
    expect(calls).toBe(1);

    harness.tick();
    await Promise.resolve();
    expect(calls).toBe(2);

    refresher.stop();
  });

  test("triggers immediate refresh on window focus and when tab becomes visible", async () => {
    const harness = createTestHarness();
    let calls = 0;
    const refresher = createLiveRefresher({
      refresh: () => {
        calls += 1;
      },
      windowTarget: harness.windowTarget,
      documentTarget: harness.documentTarget,
      setIntervalFn: harness.setIntervalFn,
      clearIntervalFn: harness.clearIntervalFn,
    });

    refresher.start();
    harness.emitFocus();
    await Promise.resolve();
    expect(calls).toBe(1);

    // Transitioning to hidden must not refresh; transitioning back to visible must refresh immediately.
    harness.setVisibility("hidden");
    await Promise.resolve();
    expect(calls).toBe(1);

    harness.setVisibility("visible");
    await Promise.resolve();
    expect(calls).toBe(2);

    refresher.stop();
  });

  test("pauses while hidden or while isPaused() returns true", async () => {
    const harness = createTestHarness();
    let paused = false;
    let calls = 0;
    const refresher = createLiveRefresher({
      refresh: () => {
        calls += 1;
      },
      isPaused: () => paused,
      windowTarget: harness.windowTarget,
      documentTarget: harness.documentTarget,
      setIntervalFn: harness.setIntervalFn,
      clearIntervalFn: harness.clearIntervalFn,
    });

    refresher.start();

    harness.setVisibility("hidden");
    harness.tick();
    harness.emitFocus();
    await Promise.resolve();
    expect(calls).toBe(0);

    harness.setVisibility("visible");
    await Promise.resolve();
    expect(calls).toBe(1);

    paused = true;
    harness.tick();
    harness.emitFocus();
    await refresher.trigger();
    expect(calls).toBe(1);

    paused = false;
    harness.tick();
    await Promise.resolve();
    expect(calls).toBe(2);

    refresher.stop();
  });

  test("enforces single-flight non-overlapping execution", async () => {
    const harness = createTestHarness();
    let calls = 0;
    let release!: () => void;
    const refresher = createLiveRefresher({
      refresh: () => {
        calls += 1;
        return new Promise<void>((resolve) => {
          release = resolve;
        });
      },
      windowTarget: harness.windowTarget,
      documentTarget: harness.documentTarget,
      setIntervalFn: harness.setIntervalFn,
      clearIntervalFn: harness.clearIntervalFn,
    });

    refresher.start();
    const first = refresher.trigger();
    harness.tick();
    harness.emitFocus();
    const overlapping = refresher.trigger();
    expect(calls).toBe(1);

    release();
    await Promise.all([first, overlapping]);

    harness.tick();
    await Promise.resolve();
    expect(calls).toBe(2);
    release();
    await Promise.resolve();

    refresher.stop();
  });

  test("catches refresh errors so subsequent ticks and events keep running", async () => {
    const harness = createTestHarness();
    let calls = 0;
    const refresher = createLiveRefresher({
      refresh: async () => {
        calls += 1;
        if (calls === 1) {
          throw new Error("transient network failure");
        }
      },
      windowTarget: harness.windowTarget,
      documentTarget: harness.documentTarget,
      setIntervalFn: harness.setIntervalFn,
      clearIntervalFn: harness.clearIntervalFn,
    });

    refresher.start();
    await refresher.trigger();
    expect(calls).toBe(1);

    harness.tick();
    await Promise.resolve();
    expect(calls).toBe(2);

    refresher.stop();
  });

  test("stop() clears intervals, detaches listeners, and ignores further triggers", async () => {
    const harness = createTestHarness();
    let calls = 0;
    const refresher = createLiveRefresher({
      refresh: () => {
        calls += 1;
      },
      windowTarget: harness.windowTarget,
      documentTarget: harness.documentTarget,
      setIntervalFn: harness.setIntervalFn,
      clearIntervalFn: harness.clearIntervalFn,
    });

    refresher.start();
    expect(harness.activeIntervalCount).toBe(1);
    expect(harness.focusListenerCount).toBe(1);
    expect(harness.pageHideListenerCount).toBe(1);
    expect(harness.visibilityListenerCount).toBe(1);

    refresher.stop();
    refresher.stop();
    expect(harness.activeIntervalCount).toBe(0);
    expect(harness.clearedCount).toBe(1);
    expect(harness.focusListenerCount).toBe(0);
    expect(harness.pageHideListenerCount).toBe(0);
    expect(harness.visibilityListenerCount).toBe(0);

    harness.tick();
    harness.emitFocus();
    await refresher.trigger();
    expect(calls).toBe(0);
  });

  test("pagehide stops createLiveRefresher and detaches all listeners", async () => {
    const harness = createTestHarness();
    let calls = 0;
    const refresher = createLiveRefresher({
      refresh: () => {
        calls += 1;
      },
      windowTarget: harness.windowTarget,
      documentTarget: harness.documentTarget,
      setIntervalFn: harness.setIntervalFn,
      clearIntervalFn: harness.clearIntervalFn,
    });

    refresher.start();
    expect(harness.activeIntervalCount).toBe(1);
    expect(harness.focusListenerCount).toBe(1);
    expect(harness.pageHideListenerCount).toBe(1);
    expect(harness.visibilityListenerCount).toBe(1);

    harness.emitPageHide();
    expect(harness.activeIntervalCount).toBe(0);
    expect(harness.clearedCount).toBe(1);
    expect(harness.focusListenerCount).toBe(0);
    expect(harness.pageHideListenerCount).toBe(0);
    expect(harness.visibilityListenerCount).toBe(0);

    harness.tick();
    harness.emitFocus();
    harness.setVisibility("visible");
    await refresher.trigger();
    expect(calls).toBe(0);
  });
});

describe("live occupancy HTTP readback", () => {
  let server: ReturnType<typeof startHost> | undefined;
  let client: Client<AppWireHttp, HttpClientError>;
  let database: Db;

  beforeEach(async () => {
    process.env.ENABLE_TEST_LOGIN = "true";
    process.env.NODE_ENV = "test";
    server?.stop(true);
    database = await testDatabase();
    server = startHost({ hostname: "127.0.0.1", port: 0, database });
    client = createHttpClient<AppWireHttp>({ baseUrl: `http://127.0.0.1:${server.port}/` });
  }, 30_000);

  afterAll(() => {
    server?.stop(true);
  });

  async function signIn(email: string) {
    const { user } = await new AuthenticatingConcept(database).authenticate({ externalId: email, email });
    const { session } = await new SessioningConcept(database).start({ subject: user, lifetime: 60 * 60_000, now: new Date() });
    return { user, session };
  }

  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60_000).toISOString();

  async function createTable(session: string, capacity: number) {
    const created = await client.api.tables.create({
      session,
      title: "Live Occupancy Dinner",
      area: "Kendall Square",
      cutoffTime: hoursFromNow(24),
      startTime: hoursFromNow(48),
      endTime: hoursFromNow(50),
      capacity,
    });
    if ("error" in created) throw new Error(`create refused: ${created.error}`);
    return created;
  }

  test("accept, waitlist, withdraw, and waitlist promotion update tables.view, tables.place, and gatherings.view immediately", async () => {
    const host = await signIn("host@mit.edu");
    const guestA = await signIn("guesta@mit.edu");
    const guestB = await signIn("guestb@mit.edu");
    const table = await createTable(host.session, 1);

    const initialPublic = await client.api.tables.view({ token: table.token });
    if ("error" in initialPublic) throw new Error(initialPublic.error);
    expect([initialPublic.remaining, initialPublic.reservedCount, initialPublic.waitlistCount]).toEqual([1, 0, 0]);

    const initialHost = await client.gatherings.view({ session: host.session, gathering: table.gathering });
    if ("error" in initialHost) throw new Error(initialHost.error);
    expect([initialHost.reservedCount, initialHost.waitlistCount]).toEqual([0, 0]);

    // Guest A accepts the only seat.
    const acceptA = await client.api.tables.accept({ session: guestA.session, token: table.token });
    if ("error" in acceptA) throw new Error(acceptA.error);
    expect(typeof acceptA.place.reservation).toBe("string");
    expect(acceptA.place.position).toBeNull();

    const afterAcceptAPublic = await client.api.tables.view({ token: table.token });
    if ("error" in afterAcceptAPublic) throw new Error(afterAcceptAPublic.error);
    expect([afterAcceptAPublic.remaining, afterAcceptAPublic.reservedCount, afterAcceptAPublic.waitlistCount]).toEqual([0, 1, 0]);

    const placeA = await client.api.tables.place({ session: guestA.session, gathering: table.gathering });
    expect(placeA).toEqual({
      hosting: false,
      place: { reservation: acceptA.place.reservation, position: null },
    });

    const afterAcceptAHost = await client.gatherings.view({ session: host.session, gathering: table.gathering });
    if ("error" in afterAcceptAHost) throw new Error(afterAcceptAHost.error);
    expect([afterAcceptAHost.reservedCount, afterAcceptAHost.waitlistCount]).toEqual([1, 0]);

    // Guest B joins the waitlist at position 1.
    const acceptB = await client.api.tables.accept({ session: guestB.session, token: table.token });
    if ("error" in acceptB) throw new Error(acceptB.error);
    expect(acceptB.place.reservation).toBeNull();
    expect(acceptB.place.position).toBe(1);

    const afterAcceptBPublic = await client.api.tables.view({ token: table.token });
    if ("error" in afterAcceptBPublic) throw new Error(afterAcceptBPublic.error);
    expect([afterAcceptBPublic.remaining, afterAcceptBPublic.reservedCount, afterAcceptBPublic.waitlistCount]).toEqual([0, 1, 1]);

    const placeBWaitlisted = await client.api.tables.place({ session: guestB.session, gathering: table.gathering });
    expect(placeBWaitlisted).toEqual({
      hosting: false,
      place: { reservation: null, position: 1 },
    });

    const afterAcceptBHost = await client.gatherings.view({ session: host.session, gathering: table.gathering });
    if ("error" in afterAcceptBHost) throw new Error(afterAcceptBHost.error);
    expect([afterAcceptBHost.reservedCount, afterAcceptBHost.waitlistCount]).toEqual([1, 1]);

    // Guest A withdraws, immediately promoting Guest B from the waitlist into the seat.
    expect(await client.api.tables.withdraw({ session: guestA.session, gathering: table.gathering })).toEqual({ withdrawn: true });

    const afterWithdrawAPublic = await client.api.tables.view({ token: table.token });
    if ("error" in afterWithdrawAPublic) throw new Error(afterWithdrawAPublic.error);
    expect([afterWithdrawAPublic.remaining, afterWithdrawAPublic.reservedCount, afterWithdrawAPublic.waitlistCount]).toEqual([0, 1, 0]);

    const placeAAfterWithdraw = await client.api.tables.place({ session: guestA.session, gathering: table.gathering });
    expect(placeAAfterWithdraw).toEqual({
      hosting: false,
      place: { reservation: null, position: null },
    });

    const placeBPromoted = await client.api.tables.place({ session: guestB.session, gathering: table.gathering });
    if ("error" in placeBPromoted) throw new Error(placeBPromoted.error);
    expect(placeBPromoted.hosting).toBe(false);
    expect(typeof placeBPromoted.place.reservation).toBe("string");
    expect(placeBPromoted.place.position).toBeNull();

    const afterWithdrawAHost = await client.gatherings.view({ session: host.session, gathering: table.gathering });
    if ("error" in afterWithdrawAHost) throw new Error(afterWithdrawAHost.error);
    expect([afterWithdrawAHost.reservedCount, afterWithdrawAHost.waitlistCount]).toEqual([1, 0]);

    // Guest B withdraws, freeing the seat.
    expect(await client.api.tables.withdraw({ session: guestB.session, gathering: table.gathering })).toEqual({ withdrawn: true });

    const afterWithdrawBPublic = await client.api.tables.view({ token: table.token });
    if ("error" in afterWithdrawBPublic) throw new Error(afterWithdrawBPublic.error);
    expect([afterWithdrawBPublic.remaining, afterWithdrawBPublic.reservedCount, afterWithdrawBPublic.waitlistCount]).toEqual([1, 0, 0]);

    const placeBAfterWithdraw = await client.api.tables.place({ session: guestB.session, gathering: table.gathering });
    expect(placeBAfterWithdraw).toEqual({
      hosting: false,
      place: { reservation: null, position: null },
    });

    const afterWithdrawBHost = await client.gatherings.view({ session: host.session, gathering: table.gathering });
    if ("error" in afterWithdrawBHost) throw new Error(afterWithdrawBHost.error);
    expect([afterWithdrawBHost.reservedCount, afterWithdrawBHost.waitlistCount]).toEqual([0, 0]);
  });

  test("refuses host accepting their own table with CONFLICT and confirms hosting via tables.place", async () => {
    const host = await signIn("host@mit.edu");
    const table = await createTable(host.session, 2);

    expect(await client.api.tables.accept({ session: host.session, token: table.token })).toMatchObject({ error: "CONFLICT" });
    expect(await client.api.tables.place({ session: host.session, gathering: table.gathering })).toEqual({
      hosting: true,
      place: { reservation: null, position: null },
    });

    const publicView = await client.api.tables.view({ token: table.token });
    if ("error" in publicView) throw new Error(publicView.error);
    expect([publicView.remaining, publicView.reservedCount, publicView.waitlistCount]).toEqual([2, 0, 0]);

    const hostView = await client.gatherings.view({ session: host.session, gathering: table.gathering });
    if ("error" in hostView) throw new Error(hostView.error);
    expect([hostView.reservedCount, hostView.waitlistCount]).toEqual([0, 0]);
  });

  test("revoking a link causes subsequent tables.view readback to return NOT_FOUND", async () => {
    const host = await signIn("host@mit.edu");
    const table = await createTable(host.session, 2);

    expect(await client.api.links.revoke({ session: host.session, link: table.link })).toEqual({ revoked: true });
    expect(await client.api.tables.view({ token: table.token })).toMatchObject({ error: "NOT_FOUND" });
  });

  test("toggling a share link off and back on updates links.list and restores tables.view, while refusing non-creators and invalid sessions", async () => {
    const host = await signIn("host@mit.edu");
    const other = await signIn("other@mit.edu");
    const table = await createTable(host.session, 2);

    const initialList = await client.api.links.list({ session: host.session, gathering: table.gathering });
    if ("error" in initialList) throw new Error(initialList.error);
    expect(initialList.shared.links.map((entry) => ({ link: entry.link, active: entry.active }))).toEqual([
      { link: table.link, active: true },
    ]);

    expect(await client.api.links.revoke({ session: host.session, link: table.link })).toEqual({ revoked: true });
    expect(await client.api.tables.view({ token: table.token })).toMatchObject({ error: "NOT_FOUND" });

    const offList = await client.api.links.list({ session: host.session, gathering: table.gathering });
    if ("error" in offList) throw new Error(offList.error);
    expect(offList.shared.links.map((entry) => ({ link: entry.link, active: entry.active }))).toEqual([
      { link: table.link, active: false },
    ]);

    expect(await client.api.links.activate({ session: other.session, link: table.link })).toMatchObject({ error: "FORBIDDEN" });
    expect(await client.api.links.activate({ session: "missing-session", link: table.link })).toMatchObject({ error: "UNAUTHORIZED" });

    expect(await client.api.links.activate({ session: host.session, link: table.link })).toEqual({ activated: true });

    const onList = await client.api.links.list({ session: host.session, gathering: table.gathering });
    if ("error" in onList) throw new Error(onList.error);
    expect(onList.shared.links.map((entry) => ({ link: entry.link, active: entry.active }))).toEqual([
      { link: table.link, active: true },
    ]);

    const restoredView = await client.api.tables.view({ token: table.token });
    if ("error" in restoredView) throw new Error(restoredView.error);
    expect(restoredView.gathering).toBe(table.gathering);
    expect(restoredView.title).toBe("Live Occupancy Dinner");
  });

  test("serves the built SPA HTML on GET /invite/sample-token", async () => {
    const response = await fetch(`http://127.0.0.1:${server!.port}/invite/sample-token`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain('<div id="app"></div>');
  });

  test("serves the built SPA HTML on GET /profile", async () => {
    const response = await fetch(`http://127.0.0.1:${server!.port}/profile`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain('<div id="app"></div>');
  });

  test("serves the built SPA HTML on GET /host", async () => {
    const response = await fetch(`http://127.0.0.1:${server!.port}/host`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain('<div id="app"></div>');
  });

  test("supports progressive hosting flow via /api/tables/create with scope, capacity, initial link, and host limit", async () => {
    const host = await signIn("wizard-host@mit.edu");
    const outsider = await signIn("wizard-outsider@harvard.edu");
    const classmate = await signIn("wizard-classmate@mit.edu");

    // Mismatched domain scope is refused FORBIDDEN.
    expect(
      await client.api.tables.create({
        session: host.session,
        title: "Scoped Dinner",
        area: "Kendall Square",
        cutoffTime: hoursFromNow(24),
        startTime: hoursFromNow(48),
        endTime: hoursFromNow(50),
        capacity: 4,
        scope: "harvard.edu",
      }),
    ).toMatchObject({ error: "FORBIDDEN" });

    // Valid scoped table with initial link label creates table + link atomically.
    const created = await client.api.tables.create({
      session: host.session,
      title: "MIT Study Break",
      area: "On campus",
      cutoffTime: hoursFromNow(24),
      startTime: hoursFromNow(48),
      endTime: hoursFromNow(50),
      capacity: 4,
      scope: "mit.edu",
      linkLabel: "Dorm chat",
      details: "Bring snacks",
    });
    if ("error" in created) throw new Error(`create failed: ${created.error}`);

    const listed = await client.api.links.list({ session: host.session, gathering: created.gathering });
    if ("error" in listed) throw new Error(listed.error);
    expect(listed.shared.links).toHaveLength(1);
    expect(listed.shared.links[0]).toMatchObject({
      link: created.link,
      token: created.token,
      label: "Dorm chat",
      active: true,
    });

    const publicView = await client.api.tables.view({ token: created.token });
    if ("error" in publicView) throw new Error(publicView.error);
    expect(publicView.scope).toBe("mit.edu");
    expect(publicView.capacity).toBe(4);
    expect(publicView.confirmedVenue ?? null).toBeNull();

    // Domain scope blocks non-matching domain and permits matching domain.
    expect(await client.api.tables.accept({ session: outsider.session, token: created.token })).toMatchObject({ error: "FORBIDDEN" });
    const accepted = await client.api.tables.accept({ session: classmate.session, token: created.token });
    expect("error" in accepted).toBe(false);

    // Host can create up to 3 active unbooked tables; 4th is refused CONFLICT until one is booked or cancelled.
    const second = await client.api.tables.create({
      session: host.session,
      title: "Second Table",
      area: "Central Square",
      cutoffTime: hoursFromNow(24),
      startTime: hoursFromNow(72),
      endTime: hoursFromNow(74),
      capacity: 3,
    });
    if ("error" in second) throw new Error(second.error);
    const third = await client.api.tables.create({
      session: host.session,
      title: "Third Table",
      area: "Harvard Square",
      cutoffTime: hoursFromNow(24),
      startTime: hoursFromNow(96),
      endTime: hoursFromNow(98),
      capacity: 2,
    });
    if ("error" in third) throw new Error(third.error);

    expect(
      await client.api.tables.create({
        session: host.session,
        title: "Fourth Table",
        area: "Kendall Square",
        cutoffTime: hoursFromNow(24),
        startTime: hoursFromNow(120),
        endTime: hoursFromNow(122),
        capacity: 2,
      }),
    ).toMatchObject({ error: "CONFLICT" });

    expect(await client.gatherings.cancel({ session: host.session, gathering: third.gathering })).toEqual({});
    const replacement = await client.api.tables.create({
      session: host.session,
      title: "Replacement Table",
      area: "Kendall Square",
      cutoffTime: hoursFromNow(24),
      startTime: hoursFromNow(120),
      endTime: hoursFromNow(122),
      capacity: 2,
    });
    expect("error" in replacement).toBe(false);
  });

  test("exercises progressive wizard call pattern: include-self capacity math, one-step table + link creation, and starting poll option seeding", async () => {
    const computeGuestCapacity = (seatsInput: number, includeSelf: boolean) =>
      includeSelf ? seatsInput - 1 : seatsInput;

    // Include-self math maps 2..51 total party -> 1..50 guest spots; guest-only maps 1..50 directly.
    expect(computeGuestCapacity(5, true)).toBe(4);
    expect(computeGuestCapacity(2, true)).toBe(1);
    expect(computeGuestCapacity(51, true)).toBe(50);
    expect(computeGuestCapacity(4, false)).toBe(4);
    expect(computeGuestCapacity(1, false)).toBe(1);
    expect(computeGuestCapacity(50, false)).toBe(50);
    // Toggling includeSelf adjusts seatsInput by +/-1 so guestCapacity stays invariant.
    const guestSpotsBeforeToggle = computeGuestCapacity(5, true);
    const adjustedSeatsGuestOnly = 5 - 1;
    expect(computeGuestCapacity(adjustedSeatsGuestOnly, false)).toBe(guestSpotsBeforeToggle);

    const host = await signIn("progressive-seed-host@mit.edu");
    const guest = await signIn("progressive-seed-guest@mit.edu");

    // Out-of-range computed guest capacities (e.g. includeSelf=true with seatsInput=1 -> 0, or 52 -> 51) are refused.
    expect(
      await client.api.tables.create({
        session: host.session,
        title: "Too Small Party",
        area: "Central Square",
        cutoffTime: hoursFromNow(12),
        startTime: hoursFromNow(24),
        endTime: hoursFromNow(26),
        capacity: computeGuestCapacity(1, true),
      }),
    ).toMatchObject({ error: "INVALID_REQUEST" });
    expect(
      await client.api.tables.create({
        session: host.session,
        title: "Too Large Party",
        area: "Central Square",
        cutoffTime: hoursFromNow(12),
        startTime: hoursFromNow(24),
        endTime: hoursFromNow(26),
        capacity: computeGuestCapacity(52, true),
      }),
    ).toMatchObject({ error: "INVALID_REQUEST" });

    // Step 1: Create decide-together table + initial named share link in a single call.
    const created = await client.api.tables.create({
      session: host.session,
      title: "Friday Ramen Run",
      area: "Central Square",
      cutoffTime: hoursFromNow(20),
      startTime: hoursFromNow(24),
      endTime: hoursFromNow(25.5),
      capacity: computeGuestCapacity(5, true),
      details: "Splitting appetizers",
      scope: "mit.edu",
      linkLabel: "Dorm group chat",
    });
    if ("error" in created) throw new Error(`wizard create failed: ${created.error}`);

    // Step 2: Seed starting poll options sequentially, deduplicating case-insensitively like HostFlowView.
    const rawSeeds = ["Santouka", "Yume Wo Katare", "santouka"];
    const seen = new Set<string>();
    for (const raw of rawSeeds) {
      const trimmed = raw.trim();
      if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
      seen.add(trimmed.toLowerCase());
      const seeded = await client.api.tables.poll.add({
        session: host.session,
        gathering: created.gathering,
        label: trimmed,
      });
      if ("error" in seeded) throw new Error(`seed poll option failed: ${seeded.error}`);
    }

    // Landing on /tables/:id immediately sees the active initial link, 4 guest spots, and open seeded poll.
    const hostTable = await client.gatherings.view({ session: host.session, gathering: created.gathering });
    if ("error" in hostTable) throw new Error(hostTable.error);
    expect(hostTable.capacity).toBe(4);
    expect(hostTable.reservedCount).toBe(0);
    expect(hostTable.confirmedVenue ?? null).toBeNull();

    const linksList = await client.api.links.list({ session: host.session, gathering: created.gathering });
    if ("error" in linksList) throw new Error(linksList.error);
    expect(linksList.shared.links).toEqual([
      expect.objectContaining({
        link: created.link,
        token: created.token,
        label: "Dorm group chat",
        active: true,
      }),
    ]);

    // Seated guest joining through the immediately created invite link can vote on the host's seeded options.
    const accepted = await client.api.tables.accept({ session: guest.session, token: created.token });
    if ("error" in accepted) throw new Error(accepted.error);
    const guestPoll = await client.api.tables.poll({ session: guest.session, gathering: created.gathering });
    if ("error" in guestPoll) throw new Error(guestPoll.error);
    expect(guestPoll.open).toBe(true);
    expect(guestPoll.options.map((opt) => opt.label)).toEqual(["Santouka", "Yume Wo Katare"]);
  });

  test("supports profile me, save, clear, and refusals over the typed HTTP client", async () => {
    const alice = await signIn("alice@mit.edu");

    const initial = await client.api.profiles.me({ session: alice.session });
    expect(initial).toEqual({
      email: "alice@mit.edu",
      accountName: null,
      displayName: "alice@mit.edu",
      preferredName: null,
      dietaryRestrictions: [],
      budgetPreferences: [],
      walkPreferenceMinutes: null,
      cuisinePreferences: [],
      notes: null,
      allergies: null,
    });

    expect(
      await client.api.profiles.save({
        session: alice.session,
        preferredName: "Ali",
        dietaryRestrictions: ["VEGETARIAN", "NUT_FREE", "SHELLFISH_FREE"],
        budgetPreferences: ["BUDGET", "MODERATE"],
        walkPreferenceMinutes: 15,
        cuisinePreferences: ["Thai", "Ramen"],
        notes: "Mild spice please",
        allergies: "Peanuts",
      }),
    ).toEqual({ saved: true });

    const saved = await client.api.profiles.me({ session: alice.session });
    expect(saved).toEqual({
      email: "alice@mit.edu",
      accountName: null,
      displayName: "Ali",
      preferredName: "Ali",
      dietaryRestrictions: ["VEGETARIAN", "NUT_FREE", "SHELLFISH_FREE"],
      budgetPreferences: ["BUDGET", "MODERATE"],
      walkPreferenceMinutes: 15,
      cuisinePreferences: ["Thai", "Ramen"],
      notes: "Mild spice please",
      allergies: "Peanuts",
    });

    // Optional fields can be cleared individually by omitting them / passing empty lists.
    expect(
      await client.api.profiles.save({
        session: alice.session,
        dietaryRestrictions: [],
        budgetPreferences: [],
        cuisinePreferences: [],
      }),
    ).toEqual({ saved: true });

    const afterNullSave = await client.api.profiles.me({ session: alice.session });
    if ("error" in afterNullSave) throw new Error(afterNullSave.error);
    expect(afterNullSave.displayName).toBe("alice@mit.edu");
    expect(afterNullSave.preferredName ?? null).toBeNull();
    expect(afterNullSave.walkPreferenceMinutes ?? null).toBeNull();
    expect(afterNullSave.notes ?? null).toBeNull();
    expect(afterNullSave.dietaryRestrictions).toEqual([]);
    expect(afterNullSave.budgetPreferences).toEqual([]);
    expect(afterNullSave.cuisinePreferences).toEqual([]);

    // Accepts upper boundary 1440 minutes and refuses invalid walk minutes and oversized fields, and invalid sessions.
    expect(
      await client.api.profiles.save({
        session: alice.session,
        walkPreferenceMinutes: 1440,
      }),
    ).toEqual({ saved: true });
    const atMaxWalk = await client.api.profiles.me({ session: alice.session });
    if ("error" in atMaxWalk) throw new Error(atMaxWalk.error);
    expect(atMaxWalk.walkPreferenceMinutes).toBe(1440);

    expect(
      await client.api.profiles.save({
        session: alice.session,
        walkPreferenceMinutes: 0,
      }),
    ).toMatchObject({ error: "INVALID_REQUEST" });
    expect(
      await client.api.profiles.save({
        session: alice.session,
        walkPreferenceMinutes: 1441,
      }),
    ).toMatchObject({ error: "INVALID_REQUEST" });
    expect(
      await client.api.profiles.save({
        session: alice.session,
        preferredName: "x".repeat(81),
      }),
    ).toMatchObject({ error: "INVALID_REQUEST" });
    expect(
      await client.api.profiles.save({
        session: alice.session,
        notes: "x".repeat(501),
      }),
    ).toMatchObject({ error: "INVALID_REQUEST" });
    expect(await client.api.profiles.me({ session: "missing-session" })).toMatchObject({ error: "UNAUTHORIZED" });
    expect(await client.api.profiles.clear({ session: "missing-session" })).toMatchObject({ error: "UNAUTHORIZED" });

    expect(await client.api.profiles.clear({ session: alice.session })).toEqual({ cleared: true });
  });

  test("enforces input sanity limits across tables.create, gatherings.create, and links.create", async () => {
    const host = await signIn("sanity-host@mit.edu");
    const baseInput = {
      session: host.session,
      title: "Valid Title",
      area: "Kendall Square",
      cutoffTime: hoursFromNow(24),
      startTime: hoursFromNow(48),
      endTime: hoursFromNow(50),
      capacity: 4,
    };

    expect(await client.api.tables.create({ ...baseInput, title: "t".repeat(101) })).toMatchObject({ error: "INVALID_REQUEST" });
    expect(await client.api.tables.create({ ...baseInput, area: "a".repeat(101) })).toMatchObject({ error: "INVALID_REQUEST" });
    expect(await client.api.tables.create({ ...baseInput, confirmedVenue: "v".repeat(101) })).toMatchObject({ error: "INVALID_REQUEST" });
    expect(await client.api.tables.create({ ...baseInput, details: "d".repeat(301) })).toMatchObject({ error: "INVALID_REQUEST" });
    const longDomain = `${"s".repeat(97)}.edu`;
    const longScopeHost = await signIn(`scope-host@${longDomain}`);
    expect(await client.api.tables.create({ ...baseInput, session: longScopeHost.session, scope: longDomain })).toMatchObject({
      error: "INVALID_REQUEST",
    });
    expect(await client.api.tables.create({ ...baseInput, linkLabel: "l".repeat(81) })).toMatchObject({ error: "INVALID_REQUEST" });
    expect(await client.api.tables.create({ ...baseInput, capacity: 0 })).toMatchObject({ error: "INVALID_REQUEST" });
    expect(await client.api.tables.create({ ...baseInput, capacity: 51 })).toMatchObject({ error: "INVALID_REQUEST" });

    expect(await client.gatherings.create({ ...baseInput, title: "t".repeat(101) })).toMatchObject({ error: "INVALID_REQUEST" });
    expect(await client.gatherings.create({ ...baseInput, details: "d".repeat(301) })).toMatchObject({ error: "INVALID_REQUEST" });
    expect(await client.gatherings.create({ ...baseInput, capacity: 0 })).toMatchObject({ error: "INVALID_REQUEST" });

    const created = await client.api.tables.create({
      ...baseInput,
      title: "t".repeat(100),
      area: "a".repeat(100),
      confirmedVenue: "v".repeat(100),
      details: "d".repeat(300),
      linkLabel: "l".repeat(80),
      capacity: 50,
    });
    if ("error" in created) throw new Error(`boundary create refused: ${created.error}`);

    expect(
      await client.api.links.create({
        session: host.session,
        gathering: created.gathering,
        label: "l".repeat(81),
      }),
    ).toMatchObject({ error: "INVALID_REQUEST" });

    const maxLabel = "m".repeat(80);
    const createdLink = await client.api.links.create({
      session: host.session,
      gathering: created.gathering,
      label: maxLabel,
    });
    if ("error" in createdLink) throw new Error(`boundary link refused: ${createdLink.error}`);

    const listed = await client.api.links.list({ session: host.session, gathering: created.gathering });
    if ("error" in listed) throw new Error(listed.error);
    expect(listed.shared.links.some((entry) => entry.link === createdLink.link && entry.label === maxLabel)).toBe(true);
  });

  test("serves built web/dist assets cleanly and aligns Vue components with input sanity limits", async () => {
    const indexResponse = await fetch(`http://127.0.0.1:${server!.port}/`);
    expect(indexResponse.status).toBe(200);
    const html = await indexResponse.text();
    const scriptMatch = html.match(/src="(\/assets\/[^"]+\.js)"/);
    const styleMatch = html.match(/href="(\/assets\/[^"]+\.css)"/);
    expect(scriptMatch).not.toBeNull();
    expect(styleMatch).not.toBeNull();

    const jsResponse = await fetch(`http://127.0.0.1:${server!.port}${scriptMatch![1]}`);
    expect(jsResponse.status).toBe(200);
    expect(jsResponse.headers.get("content-type")).toContain("javascript");
    const jsBody = await jsResponse.text();
    expect(jsBody).toContain("up to 1440 minutes");
    expect(jsBody).toContain("Link name must be 80 characters or fewer.");
    expect(jsBody).toContain("guest spots from 1 to 50");
    expect(jsBody).toContain("What are you hosting?");
    expect(jsBody).toContain("When is it?");
    expect(jsBody).toContain("How many seats?");
    expect(jsBody).toContain("Have a venue in mind?");
    expect(jsBody).toContain("Anything else?");
    expect(jsBody).toContain("restaurant suggestions tailored to everyone's dining profiles.");
    expect(jsBody).toContain("Set up dining profile");
    expect(jsBody).toContain("Edit dining profile");
    expect(jsBody).toContain("Group suggestions use everyone's dining profiles.");
    expect(jsBody).toContain("Mediterranean");
    expect(jsBody).toContain("Vietnamese");
    expect(jsBody).toContain("Host a table");
    expect(jsBody).toContain("Continue table draft");
    expect(jsBody).toContain("+ Create a new link");
    expect(jsBody).toContain("Already booked a venue directly?");

    const cssResponse = await fetch(`http://127.0.0.1:${server!.port}${styleMatch![1]}`);
    expect(cssResponse.status).toBe(200);
    expect(cssResponse.headers.get("content-type")).toContain("css");
    const cssBody = await cssResponse.text();
    expect(cssBody.length).toBeGreaterThan(0);

    const webDir = path.resolve(import.meta.dir, "../web");
    const webComponentsDir = path.join(webDir, "components");
    const appSource = readFileSync(path.join(webDir, "app.ts"), "utf8");
    const homeSource = readFileSync(path.join(webComponentsDir, "HomeView.vue"), "utf8");
    const hostFlowSource = readFileSync(path.join(webComponentsDir, "HostFlowView.vue"), "utf8");
    const tableSource = readFileSync(path.join(webComponentsDir, "TableView.vue"), "utf8");
    const inviteSource = readFileSync(path.join(webComponentsDir, "InviteView.vue"), "utf8");
    const pollSource = readFileSync(path.join(webComponentsDir, "TablePoll.vue"), "utf8");
    const rosterSource = readFileSync(path.join(webComponentsDir, "TableRoster.vue"), "utf8");
    const profileSource = readFileSync(path.join(webComponentsDir, "ProfileView.vue"), "utf8");

    expect(jsBody).toContain("Location poll");
    expect(jsBody).toContain("Suggest a spot (e.g. Flour Bakery)");
    expect(jsBody).toContain("That location is already in the poll.");
    expect(jsBody).toContain("Voting closed because the table's venue is already set.");
    expect(cssBody).toContain("poll-option-main");
    expect(cssBody).toContain("poll-vote-btn");
    expect(cssBody).toContain("step-pips");
    expect(cssBody).toContain("summary-chip");
    expect(cssBody).toContain("copy-btn-primary");
    expect(cssBody).toContain("past-details");

    expect(appSource).toContain('path: "/host"');
    expect(appSource).toContain("HostFlowView");

    expect(homeSource).toContain('to="/host"');
    expect(homeSource).toContain("Host a table");
    expect(homeSource).toContain("Continue table draft");
    expect(homeSource).toContain("You have 3 active tables");
    expect(homeSource).toContain("past-details");
    expect(homeSource).toContain("Dining profile");
    expect(homeSource).toContain("Set up dining profile");
    expect(homeSource).toContain("Edit dining profile");
    expect(homeSource).toContain("client.api.profiles.me");
    expect(homeSource).toContain("DIETARY_OPTIONS");
    expect(homeSource).toContain("BUDGET_OPTIONS");
    expect(homeSource).not.toContain("createTable");

    expect(hostFlowSource).toContain("seat.hostDraft");
    expect(hostFlowSource).toContain("computeGuestCapacity");
    expect(hostFlowSource).toContain('["On campus", "Central Square", "Kendall Square"]');
    expect(hostFlowSource).not.toContain("Guest spots only");
    expect(hostFlowSource).not.toContain("quickSeatChoices");
    expect(hostFlowSource).not.toContain("Only allow @");
    expect(hostFlowSource).toContain('min="2" max="51"');
    expect(hostFlowSource).toContain("restaurant suggestions tailored to everyone's dining profiles.");
    expect(hostFlowSource).not.toContain("coming soon");
    expect(hostFlowSource).toContain('maxlength="100"');
    expect(hostFlowSource).toContain('maxlength="300"');
    expect(hostFlowSource).toContain('maxlength="80"');
    expect(hostFlowSource).toContain("client.api.tables.create");
    expect(hostFlowSource).toContain("client.api.tables.poll.add");

    expect(tableSource).toContain('maxlength="80"');
    expect(tableSource).toContain("Link name must be 80 characters or fewer.");
    expect(tableSource).toContain("Invite links");
    expect(tableSource).toContain("+ Create a new link");
    expect(tableSource).toContain("copy-btn-primary");
    expect(tableSource).toContain("Already booked a venue directly?");
    expect(tableSource).toContain("table.reservedCount + 1");
    expect(tableSource).toContain("table.capacity + 1");
    expect(tableSource).toContain("seats taken");
    expect(inviteSource).toContain("table.capacity + 1");
    expect(inviteSource).toContain("seats left");
    expect(inviteSource).toContain("table.capacity - table.remaining + 1");
    const tableTemplate = tableSource.slice(tableSource.indexOf("<template>"));
    const inviteTemplate = inviteSource.slice(inviteSource.indexOf("<template>"));
    expect(tableTemplate.indexOf("Invite links")).toBeGreaterThan(-1);
    expect(tableTemplate.indexOf("Invite links")).toBeLessThan(tableTemplate.indexOf("<TablePoll"));
    expect(tableTemplate.indexOf("<TablePoll")).toBeGreaterThan(-1);
    expect(tableTemplate.indexOf("<TablePoll")).toBeLessThan(tableTemplate.indexOf("<TableRoster"));
    expect(tableTemplate).toContain(':gathering="tableId"');
    expect(tableTemplate).toContain(':edit-profile-to="profileReturnTo"');
    expect(tableTemplate).not.toContain('table?.gathering');
    expect(inviteTemplate.indexOf("<TablePoll")).toBeGreaterThan(-1);
    expect(inviteTemplate.indexOf("<TablePoll")).toBeLessThan(inviteTemplate.indexOf("<TableRoster"));
    expect(inviteTemplate).toContain(':edit-profile-to="profileReturnTo"');
    expect(pollSource).toContain('maxlength="100"');
    expect(pollSource).toContain("editProfileTo");
    expect(pollSource).toContain("Group suggestions use everyone's dining profiles.");
    expect(pollSource).toContain("poll-summary");
    expect(pollSource).toContain("This closes the poll and cannot be undone.");
    expect(pollSource).toContain("Confirm venue");
    expect(rosterSource).toContain("roster.seated.length === 0");
    expect(profileSource).toContain('min="1" max="1440"');
    expect(profileSource).toContain("Max travel time must be a positive number up to 1440 minutes.");
    expect(profileSource).toContain("CUISINE_PRESETS");
    expect(profileSource).toContain("toggleCuisinePreset");

    const inviteEmailPanelSource = readFileSync(path.join(webComponentsDir, "InviteEmailPanel.vue"), "utf8");
    const commitmentSource = readFileSync(path.join(webDir, "commitment.ts"), "utf8");
    expect(jsBody).toContain("Email personalized invites");
    expect(jsBody).toContain("Download .ics");
    expect(jsBody).toContain("Add to Google Calendar");
    expect(jsBody).toContain("+ Add another person");
    expect(jsBody).toContain("Optional note included in each email");
    expect(cssBody).toContain("email-preview");
    expect(cssBody).toContain("recipient-row");
    expect(cssBody).toContain("calendar-links");

    expect(commitmentSource).toContain("buildIcsDataHref");
    expect(commitmentSource).toContain("buildGoogleCalendarUrl");
    expect(commitmentSource).toContain("googleCalendarHref");
    expect(inviteEmailPanelSource).toContain('client.api.links["send-invites"]');
    expect(inviteEmailPanelSource).toContain('maxlength="80"');
    expect(inviteEmailPanelSource).toContain('maxlength="300"');
    expect(tableSource).toContain("InviteEmailPanel");
    expect(tableSource).toContain("calendarHref");
    expect(tableSource).toContain("googleCalendarHref");
    expect(inviteSource).toContain("googleCalendarHref");
    expect(inviteSource).toContain("Add to Google Calendar");
    expect(inviteSource).toContain("Download .ics");

    expect(jsBody).toContain("Scan to open invite");
    expect(jsBody).toContain("Show QR code for ");
    expect(cssBody).toContain("qr-widget");
    expect(cssBody).toContain("qr-svg-wrap");
    expect(tableSource).toContain("renderQrSvgData");
    expect(tableSource).toContain("qr-btn");
    expect(tableSource).toContain("qr-widget");
    expect(tableSource).toContain("Scan to open invite");
  });

  test("encodes invite URLs into valid ISO/IEC 18004 QR matrices and SVG paths", () => {
    const sampleUrl = "http://127.0.0.1:8080/invite/sample-token";
    const matrix = encodeQrMatrix(sampleUrl);
    const size = matrix.length;
    expect(size).toBeGreaterThanOrEqual(21);
    expect((size - 21) % 4).toBe(0);
    expect(matrix.every((row) => row.length === size)).toBe(true);

    // Verify 7x7 finder patterns at top-left, top-right, and bottom-left.
    const checkFinderAt = (top: number, left: number) => {
      for (let dr = 0; dr < 7; dr += 1) {
        for (let dc = 0; dc < 7; dc += 1) {
          const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          expect(matrix[top + dr]![left + dc]).toBe(onBorder || inInner);
        }
      }
    };
    checkFinderAt(0, 0);
    checkFinderAt(0, size - 7);
    checkFinderAt(size - 7, 0);

    // Verify dark module at (size - 8, 8).
    expect(matrix[size - 8]![8]).toBe(true);

    const svgData = renderQrSvgData(sampleUrl);
    expect(svgData.size).toBe(size);
    expect(svgData.path.length).toBeGreaterThan(0);
    expect(svgData.path).toBe(qrMatrixToPath(matrix, 4));
    expect(svgData.path.startsWith("M")).toBe(true);

    // Also verify a longer URL (>125 bytes, version >= 7) encodes cleanly.
    const longUrl = `https://example.mit.edu/invite/${"a".repeat(120)}`;
    const longSvg = renderQrSvgData(longUrl);
    expect(longSvg.size).toBeGreaterThanOrEqual(45);
    expect((longSvg.size - 21) % 4).toBe(0);
    expect(longSvg.path.length).toBeGreaterThan(0);

    // Oversized payloads throw rather than silently truncating.
    expect(() => encodeQrMatrix("x".repeat(250))).toThrow();
  });

  test("live table roster updates across seat accept, waitlist promotion, withdrawal, profile edits, and closes on cancel", async () => {
    const host = await signIn("host-roster@mit.edu");
    const guestA = await signIn("guesta-roster@mit.edu");
    const guestB = await signIn("guestb-roster@mit.edu");
    const outsider = await signIn("outsider-roster@mit.edu");

    await client.api.profiles.save({
      session: host.session,
      preferredName: "Host Pat",
      budgetPreferences: ["MODERATE"],
    });
    await client.api.profiles.save({
      session: guestA.session,
      preferredName: "Guest A",
      dietaryRestrictions: ["HALAL", "SHELLFISH_FREE"],
      walkPreferenceMinutes: 10,
      cuisinePreferences: ["Mediterranean"],
      notes: "No cilantro",
    });

    const table = await createTable(host.session, 1);

    // Host can see initial roster with empty seated list.
    const hostInitial = await client.api.tables.profiles({ session: host.session, gathering: table.gathering });
    expect(hostInitial).toEqual({
      host: {
        user: host.user,
        displayName: "Host Pat",
        preferredName: "Host Pat",
        dietaryRestrictions: [],
        budgetPreferences: ["MODERATE"],
        walkPreferenceMinutes: null,
        cuisinePreferences: [],
        notes: null,
        allergies: null,
      },
      seated: [],
    });

    // Outsider cannot read roster.
    expect(await client.api.tables.profiles({ session: outsider.session, gathering: table.gathering })).toMatchObject({
      error: "FORBIDDEN",
    });

    // Guest A accepts the seat and can view the roster.
    const acceptA = await client.api.tables.accept({ session: guestA.session, token: table.token });
    if ("error" in acceptA) throw new Error(acceptA.error);
    const guestARoster = await client.api.tables.profiles({ session: guestA.session, gathering: table.gathering });
    expect(guestARoster).toEqual({
      host: {
        user: host.user,
        displayName: "Host Pat",
        preferredName: "Host Pat",
        dietaryRestrictions: [],
        budgetPreferences: ["MODERATE"],
        walkPreferenceMinutes: null,
        cuisinePreferences: [],
        notes: null,
        allergies: null,
      },
      seated: [
        {
          user: guestA.user,
          displayName: "Guest A",
          preferredName: "Guest A",
          dietaryRestrictions: ["HALAL", "SHELLFISH_FREE"],
          budgetPreferences: [],
          walkPreferenceMinutes: 10,
          cuisinePreferences: ["Mediterranean"],
          notes: "No cilantro",
          allergies: null,
        },
      ],
    });

    // Waitlisted-only Guest B is refused FORBIDDEN until promoted.
    const acceptB = await client.api.tables.accept({ session: guestB.session, token: table.token });
    if ("error" in acceptB) throw new Error(acceptB.error);
    expect(acceptB.place.position).toBe(1);
    expect(await client.api.tables.profiles({ session: guestB.session, gathering: table.gathering })).toMatchObject({
      error: "FORBIDDEN",
    });

    // Guest A withdraws: Guest A loses roster access, Guest B is promoted and gains roster access.
    expect(await client.api.tables.withdraw({ session: guestA.session, gathering: table.gathering })).toEqual({ withdrawn: true });
    expect(await client.api.tables.profiles({ session: guestA.session, gathering: table.gathering })).toMatchObject({
      error: "FORBIDDEN",
    });
    const guestBRoster = await client.api.tables.profiles({ session: guestB.session, gathering: table.gathering });
    if ("error" in guestBRoster) throw new Error(guestBRoster.error);
    expect(guestBRoster.seated.map((entry) => entry.user)).toEqual([guestB.user]);

    // Cancelling the table transitions /api/tables/profiles to CONFLICT.
    expect(await client.gatherings.cancel({ session: host.session, gathering: table.gathering })).toEqual({});
    expect(await client.api.tables.profiles({ session: host.session, gathering: table.gathering })).toMatchObject({
      error: "CONFLICT",
    });
    expect(await client.api.tables.profiles({ session: host.session, gathering: "missing-gathering" })).toMatchObject({
      error: "NOT_FOUND",
    });
    expect(await client.api.tables.profiles({ session: "missing-session", gathering: table.gathering })).toMatchObject({
      error: "UNAUTHORIZED",
    });
  });

  test("returns transport fault union when profile request is aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const aborted = await client.api.profiles.me({ session: "any" }, { signal: controller.signal });
    expect("error" in aborted).toBe(true);
    if ("error" in aborted) {
      expect(aborted.error).toBe("ABORTED");
    }
  });

  test("live table location poll supports proposals, voting, withdrawal vote cleanup, host choose-venue, and refusals", async () => {
    const host = await signIn("poll-host@mit.edu");
    const guestA = await signIn("poll-guesta@mit.edu");
    const guestB = await signIn("poll-guestb@mit.edu");
    const outsider = await signIn("poll-outsider@mit.edu");

    const table = await createTable(host.session, 1);

    // Initially open and empty for host; outsider and missing session/table are refused.
    const initialPoll = await client.api.tables.poll({ session: host.session, gathering: table.gathering });
    if ("error" in initialPoll) throw new Error(initialPoll.error);
    expect(initialPoll.open).toBe(true);
    expect(initialPoll.confirmedVenue ?? null).toBeNull();
    expect(initialPoll.hosting).toBe(true);
    expect(initialPoll.options).toEqual([]);
    expect(await client.api.tables.poll({ session: outsider.session, gathering: table.gathering })).toMatchObject({
      error: "FORBIDDEN",
    });
    expect(await client.api.tables.poll({ session: "missing-session", gathering: table.gathering })).toMatchObject({
      error: "UNAUTHORIZED",
    });
    expect(await client.api.tables.poll({ session: host.session, gathering: "missing-gathering" })).toMatchObject({
      error: "NOT_FOUND",
    });

    // Guest A accepts the single seat; Guest B joins the waitlist.
    const acceptA = await client.api.tables.accept({ session: guestA.session, token: table.token });
    if ("error" in acceptA) throw new Error(acceptA.error);
    const acceptB = await client.api.tables.accept({ session: guestB.session, token: table.token });
    if ("error" in acceptB) throw new Error(acceptB.error);
    expect(acceptB.place.position).toBe(1);

    // Waitlisted Guest B cannot view or mutate the poll.
    expect(await client.api.tables.poll({ session: guestB.session, gathering: table.gathering })).toMatchObject({
      error: "FORBIDDEN",
    });
    expect(
      await client.api.tables.poll.add({ session: guestB.session, gathering: table.gathering, label: "Veggie Galaxy" }),
    ).toMatchObject({ error: "FORBIDDEN" });

    // Seated Guest A adds an option and votes for it; Host adds another option.
    const addedFlour = await client.api.tables.poll.add({
      session: guestA.session,
      gathering: table.gathering,
      label: "Flour Bakery",
    });
    if ("error" in addedFlour) throw new Error(addedFlour.error);
    expect(await client.api.tables.poll.vote({ session: guestA.session, gathering: table.gathering, option: addedFlour.option })).toEqual({
      voted: true,
    });

    const addedTatte = await client.api.tables.poll.add({
      session: host.session,
      gathering: table.gathering,
      label: "Tatte",
    });
    if ("error" in addedTatte) throw new Error(addedTatte.error);

    // Validation and duplicate refusals.
    expect(await client.api.tables.poll.add({ session: host.session, gathering: table.gathering, label: "   " })).toMatchObject({
      error: "INVALID_REQUEST",
    });
    expect(
      await client.api.tables.poll.add({ session: host.session, gathering: table.gathering, label: "flour bakery" }),
    ).toMatchObject({ error: "CONFLICT" });

    // Guest A sees canRemove=true only for their own option; cannot remove host's option.
    const pollForGuestA = await client.api.tables.poll({ session: guestA.session, gathering: table.gathering });
    if ("error" in pollForGuestA) throw new Error(pollForGuestA.error);
    expect(pollForGuestA.open).toBe(true);
    expect(pollForGuestA.confirmedVenue ?? null).toBeNull();
    expect(pollForGuestA.hosting).toBe(false);
    expect(pollForGuestA.options).toEqual([
      { option: addedFlour.option, label: "Flour Bakery", voteCount: 1, voted: true, canRemove: true },
      { option: addedTatte.option, label: "Tatte", voteCount: 0, voted: false, canRemove: false },
    ]);
    expect(
      await client.api.tables.poll.remove({ session: guestA.session, gathering: table.gathering, option: addedTatte.option }),
    ).toMatchObject({ error: "FORBIDDEN" });

    // Host votes for both Tatte and Flour Bakery, then takes both votes back.
    expect(await client.api.tables.poll.vote({ session: host.session, gathering: table.gathering, option: addedTatte.option })).toEqual({
      voted: true,
    });
    expect(await client.api.tables.poll.vote({ session: host.session, gathering: table.gathering, option: addedFlour.option })).toEqual({
      voted: true,
    });
    const hostBothVoted = await client.api.tables.poll({ session: host.session, gathering: table.gathering });
    if ("error" in hostBothVoted) throw new Error(hostBothVoted.error);
    expect(hostBothVoted.options.map((o) => [o.label, o.voteCount, o.voted, o.canRemove])).toEqual([
      ["Flour Bakery", 2, true, true],
      ["Tatte", 1, true, true],
    ]);

    for (const option of [addedFlour.option, addedTatte.option]) {
      expect(await client.api.tables.poll.unvote({ session: host.session, gathering: table.gathering, option })).toEqual({ cleared: true });
    }

    // Guest A withdraws: Guest A's vote is cleared by reaction, Guest A loses poll access, Guest B is promoted and gains poll access.
    expect(await client.api.tables.withdraw({ session: guestA.session, gathering: table.gathering })).toEqual({ withdrawn: true });
    expect(await client.api.tables.poll({ session: guestA.session, gathering: table.gathering })).toMatchObject({
      error: "FORBIDDEN",
    });

    const pollForGuestB = await client.api.tables.poll({ session: guestB.session, gathering: table.gathering });
    if ("error" in pollForGuestB) throw new Error(pollForGuestB.error);
    expect(pollForGuestB.open).toBe(true);
    expect(pollForGuestB.options.some((o) => o.voted)).toBe(false);
    expect(pollForGuestB.options.map((o) => [o.label, o.voteCount, o.canRemove])).toEqual([
      ["Flour Bakery", 1 - 1, false],
      ["Tatte", 0, false],
    ]);

    // Guest B cannot pick the venue; host picks Flour Bakery, closing the poll and updating table views.
    expect(
      await client.api.tables.poll["choose-venue"]({
        session: guestB.session,
        gathering: table.gathering,
        option: addedFlour.option,
      }),
    ).toMatchObject({ error: "NOT_FOUND" });

    expect(
      await client.api.tables.poll["choose-venue"]({
        session: host.session,
        gathering: table.gathering,
        option: addedFlour.option,
      }),
    ).toEqual({ confirmedVenue: "Flour Bakery" });

    const updatedHostTable = await client.gatherings.view({ session: host.session, gathering: table.gathering });
    if ("error" in updatedHostTable) throw new Error(updatedHostTable.error);
    expect(updatedHostTable.confirmedVenue).toBe("Flour Bakery");

    const updatedPublicTable = await client.api.tables.view({ token: table.token });
    if ("error" in updatedPublicTable) throw new Error(updatedPublicTable.error);
    expect(updatedPublicTable.confirmedVenue).toBe("Flour Bakery");

    const closedPoll = await client.api.tables.poll({ session: guestB.session, gathering: table.gathering });
    if ("error" in closedPoll) throw new Error(closedPoll.error);
    expect(closedPoll.open).toBe(false);
    expect(closedPoll.confirmedVenue).toBe("Flour Bakery");
    expect(closedPoll.options).toHaveLength(2);

    // Poll mutations fail with CONFLICT once venue is set.
    expect(await client.api.tables.poll.add({ session: host.session, gathering: table.gathering, label: "Area Four" })).toMatchObject({
      error: "CONFLICT",
    });
    expect(
      await client.api.tables.poll.vote({ session: guestB.session, gathering: table.gathering, option: addedTatte.option }),
    ).toMatchObject({ error: "CONFLICT" });
    expect(await client.api.tables.poll.unvote({ session: host.session, gathering: table.gathering, option: addedTatte.option })).toMatchObject({
      error: "CONFLICT",
    });
    expect(
      await client.api.tables.poll.remove({ session: host.session, gathering: table.gathering, option: addedTatte.option }),
    ).toMatchObject({ error: "CONFLICT" });
    expect(
      await client.api.tables.poll["choose-venue"]({
        session: host.session,
        gathering: table.gathering,
        option: addedTatte.option,
      }),
    ).toMatchObject({ error: "CONFLICT" });

    // Table created with a pre-set confirmedVenue starts closed with 0 options.
    const presetCreated = await client.api.tables.create({
      session: host.session,
      title: "Preset Venue Table",
      area: "Kendall Square",
      cutoffTime: hoursFromNow(24),
      startTime: hoursFromNow(48),
      endTime: hoursFromNow(50),
      capacity: 3,
      confirmedVenue: "Oleana",
    });
    if ("error" in presetCreated) throw new Error(presetCreated.error);
    expect(await client.api.tables.poll({ session: host.session, gathering: presetCreated.gathering })).toEqual({
      open: false,
      confirmedVenue: "Oleana",
      hosting: true,
      options: [],
    });

    // Cancelling a table makes poll return CONFLICT (TABLE_INACTIVE).
    expect(await client.gatherings.cancel({ session: host.session, gathering: table.gathering })).toEqual({});
    expect(await client.api.tables.poll({ session: host.session, gathering: table.gathering })).toMatchObject({
      error: "CONFLICT",
    });
  });

  test("returns transport fault union when poll request is aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const aborted = await client.api.tables.poll({ session: "any", gathering: "any" }, { signal: controller.signal });
    expect("error" in aborted).toBe(true);
    if ("error" in aborted) {
      expect(aborted.error).toBe("ABORTED");
    }
  });

  test("supports calendar link helpers and personalized invite emails via /api/links/send-invites", async () => {
    const start = "2026-12-01T23:30:00.000Z";
    const end = "2026-12-02T01:30:00.000Z";
    const icsLink = calendarHref({
      id: "g-cal-1",
      title: "Team Dinner",
      start,
      end,
      location: "Kendall Square",
    });
    expect(icsLink.startsWith("data:text/calendar;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(icsLink)).toContain("DTSTART:20261201T233000Z");
    expect(decodeURIComponent(icsLink)).toContain("DTEND:20261202T013000Z");

    const gcalLink = googleCalendarHref({
      title: "Team Dinner",
      start,
      end,
      location: "Kendall Square",
      details: "Bring friends",
    });
    expect(gcalLink).toContain("https://calendar.google.com/calendar/render?");
    expect(gcalLink).toContain("dates=20261201T233000Z%2F20261202T013000Z");
    expect(calendarHref({ id: "bad", title: "Bad", start: "not-a-date", end })).toBe("");
    expect(googleCalendarHref({ title: "Bad", start: "not-a-date", end })).toBe("");

    const previousBrevoKey = process.env.BREVO_API_KEY;
    delete process.env.BREVO_API_KEY;
    const emailDb = await testDatabase();
    const emailServer = startHost({
      hostname: "127.0.0.1",
      port: 0,
      database: emailDb,
    });
    const emailClient = createHttpClient<AppWireHttp>({ baseUrl: `http://127.0.0.1:${emailServer.port}/` });

    try {
      const signInOnEmailServer = async (email: string) => {
        const { user } = await new AuthenticatingConcept(emailDb).authenticate({
          externalId: email,
          email,
          name: email.split("@")[0],
        });
        const { session } = await new SessioningConcept(emailDb).start({
          subject: user,
          lifetime: 60 * 60_000,
          now: new Date(),
        });
        return { user, session };
      };

      const host = await signInOnEmailServer("email-host@mit.edu");
      const outsider = await signInOnEmailServer("email-outsider@mit.edu");

      const created = await emailClient.api.tables.create({
        session: host.session,
        title: "Personalized Dinner",
        area: "Kendall Square",
        cutoffTime: hoursFromNow(24),
        startTime: hoursFromNow(48),
        endTime: hoursFromNow(50),
        capacity: 4,
      });
      if ("error" in created) throw new Error(created.error);

      const sent = await emailClient.api.links["send-invites"]({
        session: host.session,
        gathering: created.gathering,
        token: created.token,
        recipients: [
          { name: "Alice", email: "alice@mit.edu" },
          { name: "Bob", email: "bob@mit.edu" },
        ],
        note: "Hope you can make it!",
      });
      expect(sent).toEqual({ sentCount: 2 });

      // Refusals: invalid session, non-host, invalid recipients, and closed/cancelled table.
      expect(
        await emailClient.api.links["send-invites"]({
          session: "bad-session",
          gathering: created.gathering,
          token: created.token,
          recipients: [{ name: "Alice", email: "alice@mit.edu" }],
        }),
      ).toMatchObject({ error: "UNAUTHORIZED" });

      expect(
        await emailClient.api.links["send-invites"]({
          session: outsider.session,
          gathering: created.gathering,
          token: created.token,
          recipients: [{ name: "Alice", email: "alice@mit.edu" }],
        }),
      ).toMatchObject({ error: "NOT_FOUND" });

      expect(
        await emailClient.api.links["send-invites"]({
          session: host.session,
          gathering: created.gathering,
          token: created.token,
          recipients: [{ name: "", email: "not-an-email" }],
        }),
      ).toMatchObject({ error: "INVALID_REQUEST" });

      expect(await emailClient.gatherings.cancel({ session: host.session, gathering: created.gathering })).toEqual({});
      expect(
        await emailClient.api.links["send-invites"]({
          session: host.session,
          gathering: created.gathering,
          token: created.token,
          recipients: [{ name: "Alice", email: "alice@mit.edu" }],
        }),
      ).toMatchObject({ error: "CONFLICT" });

      const controller = new AbortController();
      controller.abort();
      const aborted = await emailClient.api.links["send-invites"](
        {
          session: host.session,
          gathering: created.gathering,
          token: created.token,
          recipients: [{ name: "Alice", email: "alice@mit.edu" }],
        },
        { signal: controller.signal },
      );
      expect("error" in aborted).toBe(true);
      if ("error" in aborted) {
        expect(aborted.error).toBe("ABORTED");
      }
    } finally {
      if (previousBrevoKey !== undefined) {
        process.env.BREVO_API_KEY = previousBrevoKey;
      }
      emailServer.stop(true);
    }
  });
});

describe("InviteEmailPanel accessibility", () => {
  test("renders prominent .invite-email-toggle with icon, title, subtitle, and built bundle styles", () => {
    const vueSource = readFileSync(path.join(process.cwd(), "web/components/InviteEmailPanel.vue"), "utf8");
    expect(vueSource).toContain('class="invite-email-toggle"');
    expect(vueSource).toContain("Email personalized invites");
    expect(vueSource).toContain("Hide email invites");
    expect(vueSource).toContain('class="invite-email-toggle-icon"');
    expect(vueSource).toContain('class="invite-email-toggle-main"');

    const assetsDir = path.join(process.cwd(), "web/dist/assets");
    const assetFiles = readdirSync(assetsDir);
    const jsAssets = assetFiles.filter((file) => file.endsWith(".js"));
    const cssAssets = assetFiles.filter((file) => file.endsWith(".css"));
    expect(jsAssets.length).toBeGreaterThan(0);
    expect(cssAssets.length).toBeGreaterThan(0);

    const bundledJs = jsAssets.map((file) => readFileSync(path.join(assetsDir, file), "utf8")).join("\n");
    const bundledCss = cssAssets.map((file) => readFileSync(path.join(assetsDir, file), "utf8")).join("\n");

    expect(bundledJs).toContain("Email personalized invites");
    expect(bundledJs).toContain("invite-email-toggle");
    expect(bundledCss).toContain(".invite-email-toggle");
    expect(bundledCss).toContain(".invite-email-toggle-main");
    expect(bundledCss).toContain(".invite-email-toggle-icon");
  });
});

describe("Dining hall links and copy", () => {
  test("uses Café Bon Appétit hours and per-hall menu URLs, and removes redundant swipe helper text", () => {
    expect(DINING_HOURS_URL).toBe("https://mit.cafebonappetit.com/#cafe-hours");

    const menusByName = Object.fromEntries(DINING_HALLS.map((hall) => [hall.name, hall.menuUrl]));
    expect(menusByName).toEqual({
      "Baker House": "https://mit.cafebonappetit.com/cafe/baker/",
      "Maseeh Hall": "https://mit.cafebonappetit.com/cafe/the-howard-dining-hall-at-maseeh/",
      "New Vassar": "https://mit.cafebonappetit.com/cafe/new-vassar/",
      "Next House": "https://mit.cafebonappetit.com/cafe/next/",
      "Simmons Hall": "https://mit.cafebonappetit.com/cafe/simmons/",
    });

    for (const hall of DINING_HALLS) {
      expect(hall.menuUrl).toMatch(/^https:\/\/mit\.cafebonappetit\.com\/cafe\/.+\/$/);
    }

    const removedCopy = "Guests see this on the invite before they take a seat.";
    const hostFlowSource = readFileSync(path.join(process.cwd(), "web/components/HostFlowView.vue"), "utf8");
    expect(hostFlowSource).not.toContain(removedCopy);

    const assetsDir = path.join(process.cwd(), "web/dist/assets");
    const jsAssets = readdirSync(assetsDir).filter((file) => file.endsWith(".js"));
    expect(jsAssets.length).toBeGreaterThan(0);
    const bundledJs = jsAssets.map((file) => readFileSync(path.join(assetsDir, file), "utf8")).join("\n");
    expect(bundledJs).not.toContain(removedCopy);
    expect(bundledJs).toContain("https://mit.cafebonappetit.com/#cafe-hours");
    expect(bundledJs).toContain("https://mit.cafebonappetit.com/cafe/baker/");
  });
});

describe("Notification settings and RSVP reminder toggle", () => {
  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60_000).toISOString();

  test("renders SettingsView, navigation links, and InviteEmailPanel RSVP toggle in source and built bundle", () => {
    const settingsVue = readFileSync(path.join(process.cwd(), "web/components/SettingsView.vue"), "utf8");
    expect(settingsVue).toContain("Notification settings");
    expect(settingsVue).toContain("Preferred name (optional)");
    expect(settingsVue).toContain("Shown on tables as:");
    expect(settingsVue).toContain("Table status update emails");
    expect(settingsVue).toContain("Upcoming &amp; RSVP reminders");
    expect(settingsVue).not.toContain("Default 24h RSVP reminders for tables you host");
    expect(settingsVue).not.toContain("defaultRsvpRemindersEnabled");
    expect(settingsVue).toContain('class="settings-row"');
    expect(settingsVue).toContain('class="settings-row-text"');

    const invitePanelVue = readFileSync(path.join(process.cwd(), "web/components/InviteEmailPanel.vue"), "utf8");
    expect(invitePanelVue).toContain('class="rsvp-reminder-row"');
    expect(invitePanelVue).toContain("Send 24h RSVP reminders");

    const homeVue = readFileSync(path.join(process.cwd(), "web/components/HomeView.vue"), "utf8");
    expect(homeVue).toContain('to="/settings"');
    expect(homeVue).toContain("client.api.settings.me");
    expect(homeVue).toContain("Manage settings");
    expect(homeVue.indexOf("<strong>Settings</strong>")).toBeGreaterThan(
      homeVue.indexOf("<strong>Dining profile</strong>"),
    );
    const yourTablesSection = homeVue.slice(homeVue.indexOf("Your tables"), homeVue.indexOf("Dining profile"));
    expect(yourTablesSection).not.toContain('to="/settings"');

    const mainCss = readFileSync(path.join(process.cwd(), "web/styles/main.css"), "utf8");
    expect(mainCss).toContain("--sage:");
    expect(mainCss).toContain("--sage-wash:");

    const assetsDir = path.join(process.cwd(), "web/dist/assets");
    const assetFiles = readdirSync(assetsDir);
    const jsAssets = assetFiles.filter((file) => file.endsWith(".js"));
    const cssAssets = assetFiles.filter((file) => file.endsWith(".css"));
    expect(jsAssets.length).toBeGreaterThan(0);
    expect(cssAssets.length).toBeGreaterThan(0);

    const bundledJs = jsAssets.map((file) => readFileSync(path.join(assetsDir, file), "utf8")).join("\n");
    const bundledCss = cssAssets.map((file) => readFileSync(path.join(assetsDir, file), "utf8")).join("\n");

    expect(bundledJs).toContain("Notification settings");
    expect(bundledJs).toContain("Preferred name (optional)");
    expect(bundledJs).toContain("Manage settings");
    expect(bundledJs).toContain("Send 24h RSVP reminders");
    expect(bundledCss).toContain("--sage-wash");
    expect(bundledCss).toContain(".success");
    expect(bundledCss).toContain(".settings-row");
    expect(bundledCss).toContain(".settings-row-text");
    expect(bundledCss).toContain(".rsvp-reminder-row");
  });

  test("serves GET /settings SPA HTML and supports /api/settings/me, /api/settings/save, and /api/tables/set-rsvp-reminders", async () => {
    const db = await testDatabase();
    const server = startHost({
      hostname: "127.0.0.1",
      port: 0,
      database: db,
    });
    const apiClient = createHttpClient<AppWireHttp>({ baseUrl: `http://127.0.0.1:${server.port}/` });

    try {
      const spaResponse = await fetch(`http://127.0.0.1:${server.port}/settings`);
      expect(spaResponse.status).toBe(200);
      const spaHtml = await spaResponse.text();
      expect(spaHtml).toContain("<div id=\"app\"></div>");

      const signInUser = async (email: string) => {
        const { user } = await new AuthenticatingConcept(db).authenticate({
          externalId: email,
          email,
          name: email.split("@")[0],
        });
        const { session } = await new SessioningConcept(db).start({
          subject: user,
          lifetime: 60 * 60_000,
          now: new Date(),
        });
        return { user, session };
      };

      const host = await signInUser("settings-host@mit.edu");
      const outsider = await signInUser("settings-outsider@mit.edu");

      // Defaults when no settings have been saved yet.
      expect(await apiClient.api.settings.me({ session: host.session })).toEqual({
        email: "settings-host@mit.edu",
        accountName: "settings-host",
        displayName: "settings-host",
        preferredName: null,
        statusUpdatesEnabled: true,
        remindersEnabled: true,
      });

      // Unauthorized on bad session.
      expect(await apiClient.api.settings.me({ session: "invalid-session" })).toMatchObject({
        error: "UNAUTHORIZED",
      });

      // Save updated preferences and preferredName, and verify persistence and sync with /api/profiles/me.
      expect(
        await apiClient.api.settings.save({
          session: host.session,
          preferredName: "Chef Host",
          statusUpdatesEnabled: false,
          remindersEnabled: true,
        }),
      ).toEqual({
        saved: true,
        preferredName: "Chef Host",
        statusUpdatesEnabled: false,
        remindersEnabled: true,
      });

      expect(await apiClient.api.settings.me({ session: host.session })).toEqual({
        email: "settings-host@mit.edu",
        accountName: "settings-host",
        displayName: "Chef Host",
        preferredName: "Chef Host",
        statusUpdatesEnabled: false,
        remindersEnabled: true,
      });

      const profileAfterSettingsSave = await apiClient.api.profiles.me({ session: host.session });
      if ("error" in profileAfterSettingsSave) throw new Error(profileAfterSettingsSave.error);
      expect(profileAfterSettingsSave.preferredName).toBe("Chef Host");
      expect(profileAfterSettingsSave.displayName).toBe("Chef Host");

      // Creating a table defaults rsvpRemindersEnabled to true when omitted.
      const created = await apiClient.api.tables.create({
        session: host.session,
        title: "Settings Dinner",
        area: "Kendall Square",
        cutoffTime: hoursFromNow(24),
        startTime: hoursFromNow(48),
        endTime: hoursFromNow(50),
        capacity: 4,
      });
      if ("error" in created) throw new Error(created.error);

      const initialView = await apiClient.api.tables.view({ token: created.token });
      if ("error" in initialView) throw new Error(initialView.error);
      expect(initialView.rsvpRemindersEnabled).toBe(true);

      // Host can toggle per-table RSVP reminders off and back on.
      expect(
        await apiClient.api.tables["set-rsvp-reminders"]({
          session: host.session,
          gathering: created.gathering,
          rsvpRemindersEnabled: false,
        }),
      ).toEqual({
        saved: true,
        rsvpRemindersEnabled: false,
      });

      const updatedView = await apiClient.api.tables.view({ token: created.token });
      if ("error" in updatedView) throw new Error(updatedView.error);
      expect(updatedView.rsvpRemindersEnabled).toBe(false);

      // Non-host cannot toggle per-table RSVP reminders.
      expect(
        await apiClient.api.tables["set-rsvp-reminders"]({
          session: outsider.session,
          gathering: created.gathering,
          rsvpRemindersEnabled: false,
        }),
      ).toMatchObject({ error: "NOT_FOUND" });

      // Cancelled table cannot have RSVP reminders toggled.
      expect(await apiClient.gatherings.cancel({ session: host.session, gathering: created.gathering })).toEqual({});
      expect(
        await apiClient.api.tables["set-rsvp-reminders"]({
          session: host.session,
          gathering: created.gathering,
          rsvpRemindersEnabled: false,
        }),
      ).toMatchObject({ error: "CONFLICT" });

      // Transport fault (ABORTED) on settings.me.
      const controller = new AbortController();
      controller.abort();
      const aborted = await apiClient.api.settings.me({ session: host.session }, { signal: controller.signal });
      expect("error" in aborted).toBe(true);
      if ("error" in aborted) {
        expect(aborted.error).toBe("ABORTED");
      }
    } finally {
      server.stop(true);
    }
  });
});

describe("Host edit event details", () => {
  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60_000).toISOString();

  test("renders Edit details UI in TableView.vue and built web/dist bundle", () => {
    const tableVue = readFileSync(path.join(process.cwd(), "web/components/TableView.vue"), "utf8");
    expect(tableVue).toContain("Edit details");
    expect(tableVue).toContain("editingDetails");
    expect(tableVue).toContain('update-details');
    expect(tableVue).toContain("Details updated. Seated guests have been notified.");
    expect(tableVue).toContain("Confirmed venue (optional)");

    const assetsDir = path.join(process.cwd(), "web/dist/assets");
    const jsAssets = readdirSync(assetsDir).filter((file) => file.endsWith(".js"));
    expect(jsAssets.length).toBeGreaterThan(0);
    const bundledJs = jsAssets.map((file) => readFileSync(path.join(assetsDir, file), "utf8")).join("\n");

    expect(bundledJs).toContain("Edit details");
    expect(bundledJs).toContain("Details updated. Seated guests have been notified.");
    expect(bundledJs).toContain("update-details");
    expect(bundledJs).toContain("Confirmed venue (optional)");
  });

  test("supports client.api.tables['update-details'] success, refusals, and transport abort over HTTP", async () => {
    const db = await testDatabase();
    const server = startHost({
      hostname: "127.0.0.1",
      port: 0,
      database: db,
    });
    const apiClient = createHttpClient<AppWireHttp>({ baseUrl: `http://127.0.0.1:${server.port}/` });

    try {
      const signInUser = async (email: string) => {
        const { user } = await new AuthenticatingConcept(db).authenticate({
          externalId: email,
          email,
          name: email.split("@")[0],
        });
        const { session } = await new SessioningConcept(db).start({
          subject: user,
          lifetime: 60 * 60_000,
          now: new Date(),
        });
        return { user, session };
      };

      const host = await signInUser("edit-host@mit.edu");
      const outsider = await signInUser("edit-outsider@mit.edu");

      const created = await apiClient.api.tables.create({
        session: host.session,
        title: "Initial Dinner",
        area: "Kendall Square",
        cutoffTime: hoursFromNow(24),
        startTime: hoursFromNow(48),
        endTime: hoursFromNow(50),
        capacity: 4,
      });
      if ("error" in created) throw new Error(created.error);

      const nextCutoff = hoursFromNow(20);
      const nextStart = hoursFromNow(46);
      const nextEnd = hoursFromNow(49);

      expect(
        await apiClient.api.tables["update-details"]({
          session: host.session,
          gathering: created.gathering,
          title: "Updated Ramen Night",
          area: "Central Square",
          startTime: nextStart,
          endTime: nextEnd,
          cutoffTime: nextCutoff,
          confirmedVenue: "Yume Wo Katare",
          details: "Cash only, bring friends!",
        }),
      ).toEqual({ saved: true });

      const updatedView = await apiClient.gatherings.view({
        session: host.session,
        gathering: created.gathering,
      });
      if ("error" in updatedView) throw new Error(updatedView.error);
      expect(updatedView.title).toBe("Updated Ramen Night");
      expect(updatedView.area).toBe("Central Square");
      expect(updatedView.confirmedVenue).toBe("Yume Wo Katare");
      expect(updatedView.details).toBe("Cash only, bring friends!");
      expect(updatedView.startTime).toBe(nextStart);
      expect(updatedView.endTime).toBe(nextEnd);
      expect(updatedView.cutoffTime).toBe(nextCutoff);

      // Clearing optional fields by omitting them (undefined) works.
      expect(
        await apiClient.api.tables["update-details"]({
          session: host.session,
          gathering: created.gathering,
          title: "Updated Ramen Night",
          area: "Central Square",
          startTime: nextStart,
          endTime: nextEnd,
          cutoffTime: nextCutoff,
          confirmedVenue: undefined,
          details: undefined,
        }),
      ).toEqual({ saved: true });

      const clearedView = await apiClient.gatherings.view({
        session: host.session,
        gathering: created.gathering,
      });
      if ("error" in clearedView) throw new Error(clearedView.error);
      expect(clearedView.confirmedVenue).toBeUndefined();
      expect(clearedView.details).toBeUndefined();

      // UNAUTHORIZED on invalid session.
      expect(
        await apiClient.api.tables["update-details"]({
          session: "invalid-session",
          gathering: created.gathering,
          title: "Bad Session",
          area: "Kendall Square",
          startTime: nextStart,
          endTime: nextEnd,
          cutoffTime: nextCutoff,
        }),
      ).toMatchObject({ error: "UNAUTHORIZED" });

      // NOT_FOUND when non-host attempts to update.
      expect(
        await apiClient.api.tables["update-details"]({
          session: outsider.session,
          gathering: created.gathering,
          title: "Hijacked",
          area: "Kendall Square",
          startTime: nextStart,
          endTime: nextEnd,
          cutoffTime: nextCutoff,
        }),
      ).toMatchObject({ error: "NOT_FOUND" });

      // INVALID_REQUEST on blank title or invalid schedule.
      expect(
        await apiClient.api.tables["update-details"]({
          session: host.session,
          gathering: created.gathering,
          title: "   ",
          area: "Kendall Square",
          startTime: nextStart,
          endTime: nextEnd,
          cutoffTime: nextCutoff,
        }),
      ).toMatchObject({ error: "INVALID_REQUEST" });

      expect(
        await apiClient.api.tables["update-details"]({
          session: host.session,
          gathering: created.gathering,
          title: "Bad Schedule",
          area: "Kendall Square",
          startTime: nextStart,
          endTime: nextStart,
          cutoffTime: nextCutoff,
        }),
      ).toMatchObject({ error: "INVALID_REQUEST" });

      // CONFLICT when table is cancelled.
      expect(await apiClient.gatherings.cancel({ session: host.session, gathering: created.gathering })).toEqual({});
      expect(
        await apiClient.api.tables["update-details"]({
          session: host.session,
          gathering: created.gathering,
          title: "Cancelled Edit",
          area: "Kendall Square",
          startTime: nextStart,
          endTime: nextEnd,
          cutoffTime: nextCutoff,
        }),
      ).toMatchObject({ error: "CONFLICT" });

      // Transport fault (ABORTED).
      const controller = new AbortController();
      controller.abort();
      const aborted = await apiClient.api.tables["update-details"](
        {
          session: host.session,
          gathering: created.gathering,
          title: "Aborted Edit",
          area: "Kendall Square",
          startTime: nextStart,
          endTime: nextEnd,
          cutoffTime: nextCutoff,
        },
        { signal: controller.signal },
      );
      expect("error" in aborted).toBe(true);
      if ("error" in aborted) {
        expect(aborted.error).toBe("ABORTED");
      }
    } finally {
      server.stop(true);
    }
  });
});

describe("Table & guest view hierarchy and cancel confirmation", () => {
  test("renders structured event logistics, vertical-flow Edit details, button-styled controls, and two-step cancel confirmation in source and built bundle", () => {
    const tableVue = readFileSync(path.join(process.cwd(), "web/components/TableView.vue"), "utf8");
    const inviteVue = readFileSync(path.join(process.cwd(), "web/components/InviteView.vue"), "utf8");
    const pollVue = readFileSync(path.join(process.cwd(), "web/components/TablePoll.vue"), "utf8");
    const rosterVue = readFileSync(path.join(process.cwd(), "web/components/TableRoster.vue"), "utf8");
    const mainCss = readFileSync(path.join(process.cwd(), "web/styles/main.css"), "utf8");

    // Prominent event logistics in TableView and InviteView
    expect(tableVue).toContain('class="event-logistics"');
    expect(tableVue).toContain('class="logistics-grid"');
    expect(tableVue).toContain("Venue TBD");
    expect(tableVue).toContain('class="calendar-chip"');
    expect(inviteVue).toContain('class="event-logistics"');
    expect(inviteVue).toContain('class="logistics-grid"');
    expect(inviteVue).toContain("Venue TBD");
    expect(inviteVue).toContain('class="calendar-chip"');

    // Vertical-flow Edit details button (moved out of title row into secondary actions)
    const tableTemplate = tableVue.slice(tableVue.indexOf("<template>"));
    const titleSection = tableTemplate.slice(0, tableTemplate.indexOf("event-logistics"));
    expect(titleSection).not.toContain("Edit details");
    expect(tableTemplate).toContain('class="table-secondary-actions"');
    expect(tableTemplate.indexOf("Edit details")).toBeGreaterThan(tableTemplate.indexOf("Confirm table"));

    // Two-step cancel confirmation
    expect(tableVue).toContain("confirmingCancel");
    expect(tableVue).toContain("Cancel this table? Guests will be notified.");
    expect(tableVue).toContain("Yes, cancel table");
    expect(tableVue).toContain("Keep table");
    expect(tableTemplate).not.toContain("@click=\"act('cancel')\"\n          >\n            Cancel table");

    // Button-styled controls in TableView, TablePoll, and TableRoster
    expect(tableVue).toContain('class="btn btn-small link-add-trigger"');
    expect(pollVue).toContain('class="btn btn-small" :disabled="searching" @click="searchNearby"');
    expect(pollVue).toContain('class="btn btn-small" :disabled="searching" @click="suggestForGroup"');
    expect(rosterVue).toContain('class="btn btn-small">Edit profile</RouterLink>');

    // CSS classes for hierarchy and confirmation
    expect(mainCss).toContain(".event-logistics");
    expect(mainCss).toContain(".logistics-grid");
    expect(mainCss).toContain(".calendar-chip");
    expect(mainCss).toContain(".cancel-confirm-box");
    expect(mainCss).toContain(".btn-danger");

    // Built bundle assertions
    const assetsDir = path.join(process.cwd(), "web/dist/assets");
    const assetFiles = readdirSync(assetsDir);
    const jsAssets = assetFiles.filter((file) => file.endsWith(".js"));
    const cssAssets = assetFiles.filter((file) => file.endsWith(".css"));
    expect(jsAssets.length).toBeGreaterThan(0);
    expect(cssAssets.length).toBeGreaterThan(0);

    const bundledJs = jsAssets.map((file) => readFileSync(path.join(assetsDir, file), "utf8")).join("\n");
    const bundledCss = cssAssets.map((file) => readFileSync(path.join(assetsDir, file), "utf8")).join("\n");

    expect(bundledJs).toContain("event-logistics");
    expect(bundledJs).toContain("logistics-grid");
    expect(bundledJs).toContain("calendar-chip");
    expect(bundledJs).toContain("Cancel this table? Guests will be notified.");
    expect(bundledJs).toContain("Yes, cancel table");
    expect(bundledJs).toContain("Keep table");
    expect(bundledJs).toContain("Venue TBD");

    expect(bundledCss).toContain(".event-logistics");
    expect(bundledCss).toContain(".logistics-grid");
    expect(bundledCss).toContain(".calendar-chip");
    expect(bundledCss).toContain(".cancel-confirm-box");
    expect(bundledCss).toContain(".btn-danger");
  });
});
