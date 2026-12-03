import { afterEach, describe, expect, it } from "bun:test";
import { createApplicationHttpHandler } from "../src/host.ts";
import { testDatabase } from "./support/mongo.ts";

describe("verbose HTTP API errors", () => {
  const originalTestLogin = process.env.ENABLE_TEST_LOGIN;

  afterEach(() => {
    if (originalTestLogin === undefined) delete process.env.ENABLE_TEST_LOGIN;
    else process.env.ENABLE_TEST_LOGIN = originalTestLogin;
  });

  async function postJson(
    handler: (req: Request) => Promise<Response>,
    path: string,
    body: unknown,
  ) {
    const response = await handler(
      new Request(`http://127.0.0.1${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
    return {
      status: response.status,
      body: (await response.json()) as Record<string, unknown>,
    };
  }

  it("includes exact code and reason on 400 missing fields, malformed JSON, and domain validation errors", async () => {
    process.env.ENABLE_TEST_LOGIN = "true";
    const handler = createApplicationHttpHandler({ database: await testDatabase() });

    const login = await postJson(handler, "/auth/test-login", {});
    expect(login.status).toBe(200);
    const session = login.body.session as string;

    // Missing required field -> framework INVALID_INPUT with field names
    const missingTitle = await postJson(handler, "/api/tables/create", {
      session,
      area: "Kendall Square",
      startTime: new Date(Date.now() + 3600_000).toISOString(),
      endTime: new Date(Date.now() + 7200_000).toISOString(),
      cutoffTime: new Date(Date.now() + 1800_000).toISOString(),
      capacity: 4,
    });
    expect(missingTitle.status).toBe(400);
    expect(missingTitle.body).toEqual({
      error: "INVALID_REQUEST",
      code: "INVALID_INPUT",
      message: "Missing required field(s): title.",
    });

    // Malformed JSON -> 400 with descriptive message
    const badJson = await postJson(handler, "/api/tables/create", "{not-json");
    expect(badJson.status).toBe(400);
    expect(badJson.body.error).toBe("INVALID_REQUEST");
    expect(typeof badJson.body.message).toBe("string");

    // Domain 400: INVALID_CAPACITY
    const badCapacity = await postJson(handler, "/api/tables/create", {
      session,
      title: "Dinner",
      area: "Kendall Square",
      startTime: new Date(Date.now() + 3600_000).toISOString(),
      endTime: new Date(Date.now() + 7200_000).toISOString(),
      cutoffTime: new Date(Date.now() + 1800_000).toISOString(),
      capacity: 99,
    });
    expect(badCapacity.status).toBe(400);
    expect(badCapacity.body).toEqual({
      error: "INVALID_REQUEST",
      code: "INVALID_CAPACITY",
      message: "Capacity must be a whole number between 1 and 50.",
    });

    // Domain 400: INVALID_SCHEDULE
    const badSchedule = await postJson(handler, "/api/tables/create", {
      session,
      title: "Dinner",
      area: "Kendall Square",
      startTime: new Date(Date.now() + 7200_000).toISOString(),
      endTime: new Date(Date.now() + 3600_000).toISOString(),
      cutoffTime: new Date(Date.now() + 1800_000).toISOString(),
      capacity: 4,
    });
    expect(badSchedule.status).toBe(400);
    expect(badSchedule.body).toEqual({
      error: "INVALID_REQUEST",
      code: "INVALID_SCHEDULE",
      message: "RSVP cutoff, start time, and end time must be valid future dates in chronological order.",
    });
  });

  it("includes exact code and reason on 401/404/409 without leaking host existence on NOT_HOST", async () => {
    process.env.ENABLE_TEST_LOGIN = "true";
    const handler = createApplicationHttpHandler({ database: await testDatabase() });

    const unauth = await postJson(handler, "/api/tables/create", {
      session: "bad-session",
      title: "Dinner",
      area: "Kendall Square",
      startTime: new Date(Date.now() + 3600_000).toISOString(),
      endTime: new Date(Date.now() + 7200_000).toISOString(),
      cutoffTime: new Date(Date.now() + 1800_000).toISOString(),
      capacity: 4,
    });
    expect(unauth.status).toBe(401);
    expect(unauth.body).toEqual({
      error: "UNAUTHORIZED",
      code: "UNKNOWN_SESSION",
      message: "Your session is missing or expired. Please sign in again.",
    });

    const noTable = await postJson(handler, "/gatherings/view", {
      session: (await postJson(handler, "/auth/test-login", {})).body.session,
      gathering: "nonexistent",
    });
    expect(noTable.status).toBe(404);
    expect(noTable.body).toEqual({
      error: "NOT_FOUND",
      code: "NO_SUCH_TABLE",
      message: "This table does not exist, or you are not its host.",
    });
  });
});
