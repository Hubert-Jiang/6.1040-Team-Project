import type { Gateway } from "@mit-sdg/sync-engine/boundary";
import { createHttpHandler } from "@mit-sdg/sync-engine-http/handler";
import type { AppWire } from "../generated/wire.ts";
import type { assembleApplication } from "./assembly.ts";

type Application = ReturnType<typeof assembleApplication>;
type HttpPolicy = Parameters<typeof createHttpHandler>[0]["policy"];

/** Human-readable reasons for every application and framework error code. */
export const ERROR_MESSAGES: Record<string, string> = {
  // signing in
  INVALID_IDENTITY: "Sign-in identity is missing a valid external ID or email address.",
  EMAIL_CONFLICT: "That email address is already linked to another account.",
  INVALID_RETURN_TO: "Return path must be a relative in-app path.",
  INVALID_STATE: "Sign-in state is missing, expired, or already used.",
  OIDC_EXCHANGE_FAILED: "Could not complete Touchstone sign-in with the identity provider.",
  TEST_LOGIN_DISABLED: "Test login is disabled when Touchstone OIDC is configured.",
  UNKNOWN_SESSION: "Your session is missing or expired. Please sign in again.",

  // creating and managing a table
  HOST_LIMIT_REACHED: "You already have the maximum number of 3 active unbooked tables.",
  INVALID_SCHEDULE: "RSVP cutoff, start time, and end time must be valid future dates in chronological order.",
  INVALID_DETAILS: "Title and area must be non-empty (up to 100 chars), optional venue/scope up to 100 chars, and details up to 300 chars.",
  INVALID_CAPACITY: "Capacity must be a whole number between 1 and 50.",
  INVALID_POOL: "Reservation pool requires a unique table and capacity of at least 1.",
  SCOPE_MISMATCH: "Your email domain does not match the allowed scope for this table.",
  NO_SUCH_TABLE: "This table does not exist, or you are not its host.",
  NOT_HOST: "This table does not exist, or you are not its host.",
  CANNOT_CONFIRM: "This table can no longer be confirmed (it may not be open or its RSVP cutoff has passed).",
  CANNOT_EDIT_DETAILS: "Details can only be edited on an open, confirmed, or booked table.",
  CANNOT_BOOK: "Confirm the table and set a venue before marking it booked.",

  // viewing and sharing links
  LINK_NOT_FOUND: "This invite link does not exist, is revoked, or has expired.",
  INVALID_EXPIRY: "Link expiration must be in the future.",
  INVALID_LABEL: "Link label must be 80 characters or fewer.",
  NOT_CREATOR: "Only the creator of this invite link can modify it.",

  // accepting and withdrawing
  OWN_TABLE: "Hosts cannot claim a guest seat at their own table.",
  TABLE_CLOSED: "This table is no longer accepting guests.",
  ALREADY_ACCEPTED: "You already hold a seat or waitlist spot at this table.",
  NOT_ACCEPTED: "You do not hold a seat or waitlist spot at this table.",
  ALREADY_IN_POOL: "You already hold a seat or waitlist spot at this table.",
  POOL_CLOSED: "Reservations are locked for this table.",
  CANNOT_CANCEL: "Reservations are locked and can no longer be cancelled.",

  // profiles and table rosters
  INVALID_DISTANCE: "Max walking time must be a positive number up to 1440 minutes.",
  INVALID_PROFILE: "Profile fields exceed allowed limits (name <= 80 chars, notes <= 500 chars, up to 20 cuisines <= 50 chars each).",
  TABLE_INACTIVE: "This table is no longer active.",
  NOT_PARTICIPANT: "Only the host and seated guests can access this table's roster or poll.",

  // polling and venue selection
  CANNOT_SET_VENUE: "Venue can only be set on an active table whose poll is still open.",
  INVALID_OPTION: "Location name must be non-empty and at most 100 characters.",
  DUPLICATE_OPTION: "That location is already in the poll.",
  OPTION_LIMIT_REACHED: "This poll already has the maximum of 20 options.",
  NO_SUCH_OPTION: "That location option is no longer in the poll.",
  POLL_CLOSED: "Voting closed because the table's venue is already set.",
  NOT_AUTHORIZED: "Only the host or the person who suggested this option can remove it.",

  // invite emails
  INVALID_INVITE_EMAIL: "Provide 1 to 20 valid recipient names (<= 80 chars) and @mit.edu email addresses, with an optional note of at most 300 characters.",
  EMAIL_DELIVERY_FAILED: "Could not send invite emails right now; please try again.",

  // notification settings and RSVP reminder toggle
  INVALID_SETTINGS: "Notification and reminder preferences must be boolean flags.",
  CANNOT_SET_RSVP_REMINDERS: "RSVP reminder settings can only be updated on an open or confirmed table.",

  // framework / HTTP defaults
  INVALID_INPUT: "Request body is missing required fields or has invalid field types.",
  INVALID_REQUEST: "Invalid HTTP request.",
  UNAUTHORIZED: "Authentication is required.",
  FORBIDDEN: "You do not have permission to perform this action.",
  NOT_FOUND: "The requested resource was not found.",
  CONFLICT: "The request conflicts with the current state.",
  ABORTED: "The request was aborted.",
  TIMED_OUT: "The request timed out.",
  UNAVAILABLE: "The server is temporarily unavailable.",
  INTERNAL_ERROR: "An unexpected internal error occurred.",
};

interface CapturedError {
  code: string;
  message: string;
}

const CORRELATION_HEADER = "x-seat-correlation-id";

function describeInvalidInput(
  application: Application,
  path: string,
  input: unknown,
  frameworkMessage?: string,
): string {
  if (frameworkMessage) return frameworkMessage;
  const route = (application.publicInterface.routes as Record<string, { required?: string[] }>)[path];
  const required = route?.required ?? [];
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return `Expected a JSON object body for ${path}.`;
  }
  const obj = input as Record<string, unknown>;
  const missing = required.filter((field) => obj[field] === undefined);
  if (missing.length > 0) {
    return `Missing required field(s): ${missing.join(", ")}.`;
  }
  return `Invalid input field types or values for ${path}.`;
}

/**
 * Wraps `createHttpHandler` so every HTTP error JSON response preserves the public `error`
 * category while adding the exact `code` and human-readable `message` reason.
 */
export function createVerboseHttpHandler({
  application,
  gateway,
  policy,
}: {
  application: Application;
  gateway: Gateway<AppWire>;
  policy: HttpPolicy;
}) {
  const captured = new Map<string, CapturedError>();
  const rawInvoke = gateway.invoke.bind(gateway);

  gateway.invoke = async (path, input, invokeOptions = {}) => {
    const result = await rawInvoke(path, input, invokeOptions);
    if (!result.ok && invokeOptions.correlationId) {
      if (result.error.kind === "domain") {
        const domainCode = typeof result.error.value === "string" ? result.error.value : "INTERNAL_ERROR";
        const publicCode = domainCode === "NOT_HOST" ? "NO_SUCH_TABLE" : domainCode;
        captured.set(invokeOptions.correlationId, {
          code: publicCode,
          message: ERROR_MESSAGES[domainCode] ?? `Request failed with error code ${domainCode}.`,
        });
      } else {
        const fwCode = result.error.code;
        const message =
          fwCode === "INVALID_INPUT"
            ? describeInvalidInput(application, path, input, result.error.detail)
            : (result.error.detail ?? ERROR_MESSAGES[fwCode] ?? `Request failed (${fwCode}).`);
        captured.set(invokeOptions.correlationId, { code: fwCode, message });
      }
    }
    return result;
  };

  const inner = createHttpHandler({
    application,
    gateway,
    policy,
    correlation: {
      resolve: () => crypto.randomUUID(),
      responseHeader: CORRELATION_HEADER,
    },
  });

  return async (request: Request): Promise<Response> => {
    const response = await inner(request);
    const correlationId = response.headers.get(CORRELATION_HEADER);
    const detail = correlationId ? captured.get(correlationId) : undefined;
    if (correlationId) captured.delete(correlationId);

    const headers = new Headers(response.headers);
    headers.delete(CORRELATION_HEADER);

    if (response.status < 400) {
      return new Response(response.body, { status: response.status, headers });
    }

    const contentType = headers.get("Content-Type") ?? "";
    if (!contentType.includes("application/json")) {
      return new Response(response.body, { status: response.status, headers });
    }

    let parsed: Record<string, unknown> = {};
    try {
      parsed = (await response.json()) as Record<string, unknown>;
    } catch {
      return new Response(response.body, { status: response.status, headers });
    }

    const category = typeof parsed.error === "string" ? parsed.error : "INTERNAL_ERROR";
    const code = detail?.code ?? category;
    const message =
      detail?.message ??
      (response.status === 400 && request.method !== "POST"
        ? "API endpoints require a POST request with a JSON body."
        : ERROR_MESSAGES[category] ?? `Request failed with status ${response.status}.`);

    headers.delete("Content-Length");
    return new Response(JSON.stringify({ ...parsed, error: category, code, message }), {
      status: response.status,
      headers,
    });
  };
}
