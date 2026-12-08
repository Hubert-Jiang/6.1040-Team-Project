// Seeds the app with the F6 user testing data from F6/seed-data.md.
//
//   bun scripts/seed.ts
//     with no SEED_BASE_URL, starts the app itself on PORT (default 8080), seeds it, and keeps serving.
//     this is the way to seed a local dev server, since without MONGODB_URI the data only lives in memory.
//
//   SEED_BASE_URL=http://127.0.0.1:8080 MONGODB_URI=... bun scripts/seed.ts
//     seeds a server that is already running. MONGODB_URI has to be the database that server uses,
//     because the seed users are signed in through the concepts and not through Touchstone.
//
//   bun --env-file=.env.seed scripts/seed.ts
//     with SEED_SESSION_A/B/C (sessions from real sign-ins) and SEED_BASE_URL, it never touches a database and
//     only goes through the API. those are real accounts, so it keeps their names and email settings and only
//     saves the dining profile. a table whose host has no session is hosted by the first account that has one,
//     and missing guests are left out, so one account alone hosts all three tables.
import { createHttpClient, type HttpClientError } from "@mit-sdg/sync-engine-http/client";
import type { Client } from "@mit-sdg/sync-engine/client";
import type { AppWireHttp } from "../generated/wire.ts";
import { assembleApplication } from "../src/assembly.ts";
import { AuthenticatingConcept } from "../src/concepts/Authenticating.ts";
import { SessioningConcept } from "../src/concepts/Sessioning.ts";
import { sweepCutoffs } from "../src/cutoffs.ts";
import { connectDatabase } from "../src/db.ts";
import { startHost } from "../src/host.ts";

// seed sessions last a week, which covers both testing sessions
const SESSION_MS = 7 * 24 * 60 * 60_000;
// how long after seeding table 3 stops taking RSVPs and shows as locked
const LOCK_DELAY_MS = 2 * 60_000;

// the addresses are not real mailboxes, and each account turns its emails off before anything else happens
const PEOPLE = {
  A: {
    email: "seed.maya@mit.edu",
    name: "Maya",
    profile: {
      dietaryRestrictions: ["VEGETARIAN"],
      budgetPreferences: ["BUDGET"],
      walkPreferenceMinutes: 15,
      cuisinePreferences: ["Indian", "Thai", "Mediterranean"],
      notes: "Fine with eggs and dairy, mild spice please",
    },
  },
  B: {
    email: "seed.daniel@mit.edu",
    name: "Daniel",
    profile: {
      dietaryRestrictions: ["HALAL", "SHELLFISH_FREE"],
      budgetPreferences: ["BUDGET", "MODERATE"],
      walkPreferenceMinutes: 20,
      cuisinePreferences: ["Mediterranean", "Korean", "Chinese"],
      notes: "Halal chicken or vegetarian dishes both work",
    },
  },
  C: {
    email: "seed.sofia@mit.edu",
    name: "Sofia",
    profile: {
      dietaryRestrictions: ["GLUTEN_FREE", "NUT_FREE"],
      budgetPreferences: ["MODERATE"],
      walkPreferenceMinutes: 10,
      cuisinePreferences: ["Japanese", "Mexican", "American"],
      notes: "Tree nut allergy is serious, so I check menus ahead",
    },
  },
} as const;
type Who = keyof typeof PEOPLE;

/** The result of a call, or an Error naming the step if the app refused it. */
// biome-ignore lint/suspicious/noExplicitAny: the wire types union every refusal in, which a script has no use for
function ok(step: string, result: unknown): any {
  if (result && typeof result === "object" && "error" in result) {
    throw new Error(`${step} was refused: ${JSON.stringify((result as { error: unknown }).error)}`);
  }
  return result;
}

const baseUrlFromEnv = process.env.SEED_BASE_URL?.trim();
const givenSessions: Partial<Record<Who, string>> = {};
for (const who of Object.keys(PEOPLE) as Who[]) {
  const token = process.env[`SEED_SESSION_${who}`]?.trim();
  if (token) givenSessions[who] = token;
}
const tokenMode = Object.keys(givenSessions).length > 0;
if (tokenMode && !baseUrlFromEnv) {
  console.error("SEED_SESSION_* needs SEED_BASE_URL set to the server those sessions belong to.");
  process.exit(1);
}
if (!tokenMode && baseUrlFromEnv && !(process.env.MONGODB_URI ?? process.env.MONGODB_URL)?.trim()) {
  console.error("SEED_BASE_URL needs MONGODB_URI set to the database that server uses.");
  process.exit(1);
}

// in token mode there is no database at all
const db = tokenMode ? null : await connectDatabase();

// with no server to point at, this script is the server
let baseUrl = baseUrlFromEnv ?? "";
let serving = false;
if (!baseUrl && db) {
  const { database } = db;
  process.env.NODE_ENV ??= "development";
  process.env.ENABLE_TEST_LOGIN ??= "true";
  const port = Number(process.env.PORT ?? 8080);
  const server = startHost({ hostname: process.env.HOST ?? "127.0.0.1", port, database });
  baseUrl = `http://${server.hostname}:${server.port}`;
  serving = true;
  const sweeper = assembleApplication({ database });
  const sweep = () => void sweepCutoffs(sweeper, new Date()).catch((error) => console.error(`Cutoff sweep failed: ${error}`));
  setInterval(sweep, 60_000);
}

const client: Client<AppWireHttp, HttpClientError> = createHttpClient<AppWireHttp>({ baseUrl: `${baseUrl.replace(/\/+$/, "")}/` });

// sign the three seed users in, then set their emails off and their profiles
const sessions = {} as Record<Who, string>;
if (tokenMode) {
  for (const [who, session] of Object.entries(givenSessions) as [Who, string][]) {
    const person = PEOPLE[who];
    // save replaces the whole profile, so carry over the name the account already has
    const current = ok(`reading the profile of ${who}`, await client.api.profiles.me({ session }));
    ok(
      `saving the profile of ${who}`,
      await client.api.profiles.save({
        session,
        ...(current.preferredName ? { preferredName: current.preferredName } : {}),
        dietaryRestrictions: [...person.profile.dietaryRestrictions],
        budgetPreferences: [...person.profile.budgetPreferences],
        walkPreferenceMinutes: person.profile.walkPreferenceMinutes,
        cuisinePreferences: [...person.profile.cuisinePreferences],
        notes: person.profile.notes,
      } as never),
    );
    sessions[who] = session;
  }
}
for (const who of tokenMode ? [] : (Object.keys(PEOPLE) as Who[])) {
  const { database } = db!;
  const person = PEOPLE[who];
  const { user } = await new AuthenticatingConcept(database).authenticate({
    externalId: person.email,
    email: person.email,
    name: person.name,
    affiliation: "student",
  });
  const { session } = await new SessioningConcept(database).start({ subject: user, lifetime: SESSION_MS, now: new Date() });
  sessions[who] = session;
  ok(
    `turning off emails for ${who}`,
    await client.api.settings.save({ session, statusUpdatesEnabled: false, remindersEnabled: false, preferredName: person.name }),
  );
  ok(
    `saving the profile of ${who}`,
    await client.api.profiles.save({
      session,
      preferredName: person.name,
      dietaryRestrictions: [...person.profile.dietaryRestrictions],
      budgetPreferences: [...person.profile.budgetPreferences],
      walkPreferenceMinutes: person.profile.walkPreferenceMinutes,
      cuisinePreferences: [...person.profile.cuisinePreferences],
      notes: person.profile.notes,
    } as never),
  );
}

interface TableSeed {
  host: Who;
  guests: Who[];
  title: string;
  area: string;
  startTime: string;
  endTime: string;
  cutoffTime: string;
  capacity: number;
  details: string;
  linkLabel: string;
  confirmedVenue?: string;
  swipes?: "HOST_SWIPES" | "BRING_OWN";
  pollOptions?: string[];
  votes?: Partial<Record<Who, string>>;
  booked?: boolean;
}

// times are Eastern, which is UTC-5 in December
const TABLES: TableSeed[] = [
  {
    host: "A",
    guests: ["B", "C"],
    title: "Last day of classes hot pot",
    area: "Central Square",
    startTime: "2026-12-09T18:30:00-05:00",
    endTime: "2026-12-09T20:30:00-05:00",
    cutoffTime: "2026-12-08T18:30:00-05:00",
    capacity: 5,
    details: "Everyone pays for their own, probably $25 to $30 each. Meet in Lobby 7 at 6:10 and we walk over together.",
    linkLabel: "Simmons group chat",
    pollOptions: ["Happy Lamb Hot Pot", "Dumpling House", "Five Spices House"],
    votes: { A: "Happy Lamb Hot Pot", B: "Happy Lamb Hot Pot", C: "Dumpling House" },
  },
  {
    host: "B",
    guests: ["A", "C"],
    title: "Reading period brunch at Maseeh",
    area: "On campus",
    startTime: "2026-12-12T11:00:00-05:00",
    endTime: "2026-12-12T12:00:00-05:00",
    cutoffTime: "2026-12-11T11:00:00-05:00",
    capacity: 2,
    details: "I have guest swipes to use up before break. Meet at the Maseeh front desk at 11.",
    linkLabel: "Floor chat",
    confirmedVenue: "Maseeh Hall",
    swipes: "HOST_SWIPES",
  },
  {
    host: "C",
    guests: ["A", "B"],
    title: "Finals send-off pizza",
    area: "Kendall Square",
    startTime: "2026-12-08T19:00:00-05:00",
    endTime: "2026-12-08T20:30:00-05:00",
    // a cutoff has to be in the future when the table is made, so this one passes shortly after seeding
    cutoffTime: new Date(Date.now() + LOCK_DELAY_MS).toISOString(),
    capacity: 3,
    details: "Booked for 7:00 under the host's name. We are splitting pizzas, about $20 each.",
    linkLabel: "Lab Slack",
    confirmedVenue: "Area Four",
    booked: true,
  },
];

const report: string[] = [];
const present = (who: Who) => who in sessions;
const fallbackHost = (Object.keys(sessions) as Who[])[0];
const hostOf = (table: TableSeed): Who => (present(table.host) ? table.host : fallbackHost);
const ACTIVE = (status: unknown) => !["CLOSED", "CANCELLED", "EXPIRED"].includes(String(status));

// real accounts can only host 3 active tables, so stop before creating anything if one already hosts something else
if (tokenMode) {
  const seedTitles = new Set(TABLES.map((t) => t.title));
  for (const who of new Set(TABLES.map(hostOf))) {
    const mine = ok(`listing the tables of ${who}`, await client.api.tables.mine({ session: sessions[who] }));
    const others = mine.hosted.tables.filter((t: { title: string; status: unknown }) => ACTIVE(t.status) && !seedTitles.has(t.title));
    if (others.length > 0) {
      console.error(`${who} already hosts active tables, so nothing was seeded: ${others.map((t: { title: string; status: unknown }) => `"${t.title}" (${t.status})`).join(", ")}`);
      process.exit(1);
    }
  }
}

for (const table of TABLES) {
  const host = hostOf(table);
  const hostSession = sessions[host];

  // a second run leaves a table that is already there alone
  const mine = ok(`listing the tables of ${host}`, await client.api.tables.mine({ session: hostSession }));
  const existing = mine.hosted.tables.find((t: { title: string; status: unknown }) => t.title === table.title && ACTIVE(t.status));
  if (existing) {
    const listed = ok("listing links", await client.api.links.list({ session: hostSession, gathering: existing.gathering as string }));
    const link = listed.shared.links.find((l: { active: boolean }) => l.active);
    report.push(`${table.title} (already there): ${link ? `${baseUrl}/invite/${link.token}` : "no active link"}`);
    continue;
  }

  const created = ok(
    `creating "${table.title}"`,
    await client.api.tables.create({
      session: hostSession,
      title: table.title,
      area: table.area,
      startTime: table.startTime,
      endTime: table.endTime,
      cutoffTime: table.cutoffTime,
      capacity: table.capacity,
      details: table.details,
      linkLabel: table.linkLabel,
      ...(table.confirmedVenue ? { confirmedVenue: table.confirmedVenue } : {}),
      ...(table.swipes ? { swipes: table.swipes } : {}),
    } as never),
  );
  const gathering = created.gathering as string;
  const token = created.token as string;

  for (const guest of table.guests.filter((g) => present(g) && g !== host)) {
    ok(`seating ${guest} at "${table.title}"`, await client.api.tables.accept({ session: sessions[guest], token }));
  }

  // the starting options go in as the host, the same way the create form adds them
  const optionIds = new Map<string, string>();
  for (const label of table.pollOptions ?? []) {
    const added = ok(`adding "${label}" to the poll`, await client.api.tables.poll.add({ session: hostSession, gathering, label }));
    optionIds.set(label, added.option as string);
  }
  for (const [who, label] of (Object.entries(table.votes ?? {}) as [Who, string][]).filter(([who]) => present(who))) {
    const option = optionIds.get(label);
    if (!option) throw new Error(`no poll option "${label}" on "${table.title}"`);
    ok(`voting as ${who}`, await client.api.tables.poll.vote({ session: sessions[who], gathering, option } as never));
  }

  if (table.booked) {
    ok(`confirming "${table.title}"`, await client.gatherings.confirm({ session: hostSession, gathering }));
    ok(`booking "${table.title}"`, await client.gatherings.book({ session: hostSession, gathering }));
  }

  report.push(`${table.title}: ${baseUrl}/invite/${token}`);
}

console.log("\nSeeded. Invite links:");
for (const line of report) console.log(`  ${line}`);
if (TABLES.some((t) => t.booked)) {
  console.log(`\n"Finals send-off pizza" shows as Locked about ${Math.ceil(LOCK_DELAY_MS / 60_000) + 1} minutes from now, once its cutoff passes.`);
}
if (!tokenMode) console.log("\nTo act as a seed user, paste one of these in the browser console on the app and reload:");
for (const who of (Object.keys(PEOPLE) as Who[]).filter((who) => !tokenMode && present(who))) {
  console.log(`  ${who} (${PEOPLE[who].name}): localStorage.setItem("auth_demo_session", "${sessions[who]}")`);
}

if (serving) {
  console.log(`\nServing at ${baseUrl} until you stop it with Ctrl+C. The participant can sign in with the test login.`);
} else {
  await db?.close();
}
