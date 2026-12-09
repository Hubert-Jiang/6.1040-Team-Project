import { statSync } from "node:fs";
import path from "node:path";
import { createGateway } from "@mit-sdg/sync-engine/boundary";
import type { Db } from "mongodb";
import type { AppWire } from "../generated/wire.ts";
import { assembleApplication } from "./assembly.ts";
import type { PetrockClient } from "./auth/petrock.ts";
import type { EmailClient } from "./email/brevo.ts";
import { createVerboseHttpHandler } from "./http-errors.ts";
import { appHttpPolicy } from "./http-policy.ts";

const DEFAULT_WEB_DIST_DIR = path.resolve(import.meta.dir, "../web/dist");

function resolveSpaAsset(requestUrl: string, webDistDir: string): string | null {
  const root = path.resolve(webDistDir);
  const url = new URL(requestUrl);
  const relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const candidate = path.resolve(root, relative || "index.html");
  if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
    return null;
  }
  try {
    if (statSync(candidate).isFile()) {
      return candidate;
    }
  } catch {
    // Fall through to SPA index.html for client-side routes like /login, /tables/xyz, /auth/petrock/callback
  }
  const indexFile = path.join(root, "index.html");
  try {
    if (statSync(indexFile).isFile()) {
      return indexFile;
    }
  } catch {
    return null;
  }
  return null;
}

export function createApplicationHttpHandler({
  database,
  petrock,
  emailClient,
  publicOrigin,
}: {
  database: Db;
  petrock?: PetrockClient;
  emailClient?: EmailClient;
  publicOrigin?: string;
}) {
  const application = assembleApplication({ database, petrock, emailClient, publicOrigin });
  const gateway = createGateway<AppWire>({ application });
  return createVerboseHttpHandler({ application, gateway, policy: appHttpPolicy });
}

export function startHost({
  hostname = "127.0.0.1",
  port = 8080,
  database,
  petrock,
  emailClient,
  publicOrigin,
  webDistDir = DEFAULT_WEB_DIST_DIR,
}: {
  hostname?: string;
  port?: number;
  database: Db;
  petrock?: PetrockClient;
  emailClient?: EmailClient;
  publicOrigin?: string;
  webDistDir?: string;
}) {
  const handler = createApplicationHttpHandler({ database, petrock, emailClient, publicOrigin });
  return Bun.serve({
    hostname,
    port,
    // seconds a request may run before Bun drops the connection. its default of 10 cut off group suggestions,
    // which wait on a language model twice and can take longer than that
    idleTimeout: 60,
    fetch: async (request) => {
      if (request.method === "GET" || request.method === "HEAD") {
        const assetPath = resolveSpaAsset(request.url, webDistDir);
        if (assetPath) {
          return new Response(Bun.file(assetPath));
        }
      }
      return handler(request);
    },
  });
}
