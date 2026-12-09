<script setup lang="ts">
import DiningHallInfo from "./DiningHallInfo.vue";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { authState, client, getStoredSession, logoutCurrentSession, refreshAuth, setStoredSession } from "../auth-client.ts";
import { calendarHref, closesIn, googleCalendarHref } from "../commitment.ts";
import { createLiveRefresher } from "../live-refresh.ts";
import TablePoll, {
  checkAddPollOption,
  resolvePollActionError,
  type PollActionKind,
  type TablePollData,
} from "./TablePoll.vue";
import HostSteps from "./HostSteps.vue";
import TableRoster, { type TableRosterData } from "./TableRoster.vue";

interface TableDetails {
  gathering: string;
  title: string;
  status: string;
  startTime: string;
  endTime: string;
  cutoffTime: string;
  details?: string | null;
  scope?: string | null;
  area: string;
  confirmedVenue?: string | null;
  swipes?: string | null;
  capacity: number;
  reservedCount: number;
  remaining: number;
  waitlistCount: number;
  locked: boolean;
  host: { name: string };
}

const route = useRoute();
const router = useRouter();
const token = computed(() => String(route.params.token ?? ""));

const table = ref<TableDetails | null>(null);
const notFound = ref(false);
const hosting = ref(false);
// whether we know yet if a signed-in viewer is the host, so the host never sees the guest view of their own table
const placeLoaded = ref(false);
const hostAcceptAttempted = ref(false);
const place = ref<{ reservation: string | null; position: number | null } | null>(null);
const busy = ref(false);
const message = ref("");
const errorMessage = ref("");
const roster = ref<TableRosterData | null>(null);
const rosterLoading = ref(false);
const rosterError = ref("");
const poll = ref<TablePollData | null>(null);
const pollLoading = ref(false);
const pollBusy = ref(false);
const pollError = ref("");
let loadGeneration = 0;

const session = () => getStoredSession() ?? "";
const signedIn = computed(() => authState.user !== null);
const roleKnown = computed(() => !signedIn.value || placeLoaded.value);
const seated = computed(() => Boolean(place.value?.reservation));
const waitlisted = computed(() => place.value?.position != null);
const isActiveTable = (status: string) => status === "OPEN" || status === "CONFIRMED" || status === "BOOKED";
const canViewRoster = computed(() =>
  Boolean(signedIn.value && table.value && isActiveTable(table.value.status) && (hosting.value || seated.value)),
);
// matches the server: open or confirmed, not locked, and not past the cutoff, which can pass up to a minute before the lock lands
const takingGuests = computed(() =>
  Boolean(
    table.value &&
      !table.value.locked &&
      ["OPEN", "CONFIRMED"].includes(table.value.status) &&
      Date.now() <= new Date(table.value.cutoffTime).getTime(),
  ),
);
const cutoffLeft = computed(() => (table.value && takingGuests.value ? closesIn(table.value.cutoffTime) : ""));
const calendarLink = computed(() =>
  table.value
    ? calendarHref({
        id: table.value.gathering,
        title: table.value.title,
        start: table.value.startTime,
        end: table.value.endTime,
        location: table.value.confirmedVenue || table.value.area,
        description: table.value.details ?? undefined,
      })
    : "",
);
const googleCalendarLink = computed(() =>
  table.value
    ? googleCalendarHref({
        title: table.value.title,
        start: table.value.startTime,
        end: table.value.endTime,
        location: table.value.confirmedVenue || table.value.area,
        details: table.value.details ?? undefined,
      })
    : "",
);
const profileReturnTo = computed(() => `/profile?returnTo=${encodeURIComponent(route.fullPath)}`);
const settingsReturnTo = computed(() => `/settings?returnTo=${encodeURIComponent(route.fullPath)}`);
const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function loadTable(options: { background?: boolean } = {}): Promise<boolean> {
  const currentToken = token.value;
  const generation = loadGeneration;
  const view = await client.api.tables.view({ token: currentToken });
  if (generation !== loadGeneration || token.value !== currentToken) return false;
  if ("error" in view) {
    if (!options.background || view.error === "NOT_FOUND") {
      notFound.value = true;
      table.value = null;
    }
    return false;
  }
  notFound.value = false;
  table.value = { ...view, startTime: String(view.startTime), endTime: String(view.endTime), cutoffTime: String(view.cutoffTime) } as TableDetails;
  return true;
}

function clearRoster() {
  roster.value = null;
  rosterLoading.value = false;
  rosterError.value = "";
}

function clearPoll() {
  poll.value = null;
  pollLoading.value = false;
  pollError.value = "";
}

function clearSignedInState() {
  setStoredSession(null);
  authState.user = null;
  authState.checked = true;
  hosting.value = false;
  placeLoaded.value = false;
  hostAcceptAttempted.value = false;
  place.value = null;
  clearRoster();
  clearPoll();
}

async function loadMine(generation = loadGeneration) {
  if (!table.value || !signedIn.value) return;
  const currentToken = token.value;
  const mine = await client.api.tables.place({ session: session(), gathering: table.value.gathering });
  if (generation !== loadGeneration || token.value !== currentToken) return;
  // set even on an error, so a failed check falls back to the guest view and not a blank page
  placeLoaded.value = true;
  if ("error" in mine) {
    if (mine.error === "UNAUTHORIZED") {
      clearSignedInState();
    }
    return;
  }
  hosting.value = mine.hosting;
  if (!mine.hosting) {
    hostAcceptAttempted.value = false;
  }
  place.value = { reservation: mine.place.reservation ?? null, position: mine.place.position ?? null };
  if (!canViewRoster.value) {
    clearRoster();
    clearPoll();
  }
}

async function loadRoster(generation = loadGeneration, options: { background?: boolean } = {}) {
  if (!canViewRoster.value || !table.value) {
    clearRoster();
    return;
  }
  const currentToken = token.value;
  const gathering = table.value.gathering;
  if (!options.background && !roster.value) {
    rosterLoading.value = true;
  }
  const result = await client.api.tables.profiles({ session: session(), gathering });
  if (generation !== loadGeneration || token.value !== currentToken) return;
  rosterLoading.value = false;
  if (!canViewRoster.value) {
    clearRoster();
    return;
  }
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") {
      clearSignedInState();
      return;
    }
    if (result.error === "CONFLICT" || result.error === "FORBIDDEN" || result.error === "NOT_FOUND") {
      clearRoster();
      return;
    }
    if (!options.background || !roster.value) {
      rosterError.value = "Could not load tablemates right now.";
    }
    return;
  }
  rosterError.value = "";
  roster.value = { host: result.host, seated: result.seated };
}

async function loadPoll(generation = loadGeneration, options: { background?: boolean } = {}) {
  if (!canViewRoster.value || !table.value) {
    clearPoll();
    return;
  }
  const currentToken = token.value;
  const gathering = table.value.gathering;
  if (!options.background && !poll.value) {
    pollLoading.value = true;
  }
  const result = await client.api.tables.poll({ session: session(), gathering });
  if (generation !== loadGeneration || token.value !== currentToken) return;
  pollLoading.value = false;
  if (!canViewRoster.value) {
    clearPoll();
    return;
  }
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") {
      clearSignedInState();
      return;
    }
    if (result.error === "CONFLICT" || result.error === "FORBIDDEN" || result.error === "NOT_FOUND") {
      clearPoll();
      return;
    }
    if (!options.background || !poll.value) {
      pollError.value = "Could not load location poll right now.";
    }
    return;
  }
  pollError.value = "";
  poll.value = {
    open: result.open,
    confirmedVenue: result.confirmedVenue ?? null,
    hosting: result.hosting,
    options: result.options,
  };
}

async function runPollAction(
  action: PollActionKind,
  request: (gathering: string) => Promise<{ error: string } | object>,
  options: { attemptedLabel?: string; reloadTable?: boolean } = {},
) {
  if (pollBusy.value || !table.value) return;
  const currentToken = token.value;
  const gathering = table.value.gathering;
  const generation = loadGeneration;
  pollBusy.value = true;
  pollError.value = "";
  try {
    const result = await request(gathering);
    if (generation !== loadGeneration || token.value !== currentToken) return;
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        clearSignedInState();
        return;
      }
      if (result.error === "CONFLICT" || result.error === "NOT_FOUND" || result.error === "FORBIDDEN") {
        await loadTable({ background: true });
        if (generation !== loadGeneration || token.value !== currentToken) return;
        await loadMine(generation);
        if (generation !== loadGeneration || token.value !== currentToken) return;
        await loadPoll(generation, { background: true });
        if (generation !== loadGeneration || token.value !== currentToken) return;
      }
      pollError.value = resolvePollActionError(action, result.error, {
        poll: poll.value,
        tableActive: table.value ? isActiveTable(table.value.status) : false,
        attemptedLabel: options.attemptedLabel,
      });
      return;
    }
    if (options.reloadTable) {
      await loadTable({ background: true });
      if (generation !== loadGeneration || token.value !== currentToken) return;
    }
    await loadPoll(generation, { background: true });
  } finally {
    if (generation === loadGeneration && token.value === currentToken) {
      pollBusy.value = false;
    }
  }
}

async function addPollOption(rawLabel: string) {
  const check = checkAddPollOption(poll.value, rawLabel);
  if (check.error) {
    pollError.value = check.error;
    return;
  }
  await runPollAction(
    "add",
    (gathering) => client.api.tables.poll.add({ session: session(), gathering, label: check.trimmed }),
    { attemptedLabel: check.trimmed },
  );
}

async function votePollOption(option: string) {
  await runPollAction("vote", (gathering) => client.api.tables.poll.vote({ session: session(), gathering, option }));
}

async function unvotePollOption(option: string) {
  await runPollAction("unvote", (gathering) => client.api.tables.poll.unvote({ session: session(), gathering, option }));
}

async function removePollOption(option: string) {
  await runPollAction("remove", (gathering) => client.api.tables.poll.remove({ session: session(), gathering, option }));
}

async function choosePollVenue(option: string) {
  await runPollAction(
    "chooseVenue",
    (gathering) => client.api.tables.poll["choose-venue"]({ session: session(), gathering, option }),
    { reloadTable: true },
  );
}

async function refreshLive() {
  if (busy.value || pollBusy.value || notFound.value || !table.value) return;
  const generation = loadGeneration;
  const ok = await loadTable({ background: true });
  if (!ok || generation !== loadGeneration || busy.value || pollBusy.value || notFound.value || !table.value) {
    if (!table.value || !isActiveTable(table.value?.status ?? "")) {
      clearRoster();
      clearPoll();
    }
    return;
  }
  if (signedIn.value) {
    await loadMine(generation);
    if (generation !== loadGeneration || busy.value || pollBusy.value) return;
    if (canViewRoster.value) {
      await Promise.all([loadRoster(generation, { background: true }), loadPoll(generation, { background: true })]);
    } else {
      clearRoster();
      clearPoll();
    }
  } else {
    clearRoster();
    clearPoll();
  }
}

const refresher = createLiveRefresher({
  refresh: refreshLive,
  isPaused: () => busy.value || pollBusy.value || notFound.value || !table.value,
});


const ACCEPT_ERRORS: Record<string, string> = {
  CONFLICT: "You can't join right now: you already joined, you're the host, or the table is closed.",
  FORBIDDEN: "This table is only open to people with a matching email domain.",
  NOT_FOUND: "This link no longer works.",
  UNAUTHORIZED: "Your session ended. Sign in again.",
};

async function accept() {
  if (!signedIn.value) {
    // login keeps this path, so the accept finishes when the guest lands back here
    await router.push({ path: "/login", query: { redirect: `/invite/${token.value}?accept=1` } });
    return;
  }
  hostAcceptAttempted.value = false;
  busy.value = true;
  errorMessage.value = "";
  message.value = "";
  try {
    const result = await client.api.tables.accept({ session: session(), token: token.value });
    if ("error" in result) {
      if (result.error === "CONFLICT") {
        await loadMine();
        if (hosting.value) {
          hostAcceptAttempted.value = true;
          return;
        }
      }
      errorMessage.value = ACCEPT_ERRORS[result.error] ?? `Could not claim a seat (${result.error}).`;
      return;
    }
    await Promise.all([loadTable(), loadMine()]);
    if (canViewRoster.value) {
      await Promise.all([loadRoster(loadGeneration), loadPoll(loadGeneration)]);
    }
  } finally {
    busy.value = false;
  }
}

async function withdraw() {
  if (!table.value) return;
  const hadSeat = seated.value;
  busy.value = true;
  errorMessage.value = "";
  message.value = "";
  try {
    const result = await client.api.tables.withdraw({ session: session(), gathering: table.value.gathering });
    if ("error" in result) {
      errorMessage.value = result.error === "CONFLICT" ? "Seats are locked, so you can no longer give up your place." : `Could not give up your place (${result.error}).`;
      return;
    }
    clearRoster();
    clearPoll();
    message.value = hadSeat ? "You gave up your seat. You can claim one again while the table is open." : "You left the waitlist. You can join again while the table is open.";
    await Promise.all([loadTable(), loadMine()]);
  } finally {
    busy.value = false;
  }
}




async function signOut() {
  clearRoster();
  clearPoll();
  await logoutCurrentSession();
  hosting.value = false;
  placeLoaded.value = false;
  hostAcceptAttempted.value = false;
  place.value = null;
  message.value = "";
  errorMessage.value = "";
}

function resetForToken() {
  loadGeneration += 1;
  table.value = null;
  notFound.value = false;
  hosting.value = false;
  placeLoaded.value = false;
  hostAcceptAttempted.value = false;
  place.value = null;
  message.value = "";
  errorMessage.value = "";
  clearRoster();
  clearPoll();
  pollBusy.value = false;
}

async function initForToken() {
  const generation = loadGeneration;
  if (!authState.checked) await refreshAuth();
  if (generation !== loadGeneration) return;
  await loadTable();
  if (generation !== loadGeneration) return;
  await loadMine(generation);
  if (generation !== loadGeneration) return;
  if (canViewRoster.value) {
    await Promise.all([loadRoster(generation), loadPoll(generation)]);
  }
  if (generation !== loadGeneration) return;
  if (route.query.accept === "1") {
    await router.replace({ path: route.path });
    if (generation !== loadGeneration) return;
    if (table.value && signedIn.value && hosting.value) {
      hostAcceptAttempted.value = true;
    } else if (table.value && signedIn.value && !seated.value && !waitlisted.value) {
      await accept();
    }
  }
}

onMounted(async () => {
  await initForToken();
  refresher.start();
});

watch(token, async (next, prev) => {
  if (next === prev || !next) return;
  refresher.stop();
  resetForToken();
  await initForToken();
  refresher.start();
});

onUnmounted(() => {
  refresher.stop();
});
</script>

<template>
  <main :class="['shell', 'stack', { wide: canViewRoster }]">
    <div class="cols">
    <section class="card stack">
      <RouterLink v-if="signedIn" to="/" class="muted back">← Your tables</RouterLink>

      <template v-if="notFound">
        <strong>This link doesn't work</strong>
        <p class="muted">It may have been turned off by the host, or mistyped.</p>
      </template>

      <template v-else-if="table">
        <div>
          <div class="row">
            <strong class="title">{{ table.title }}</strong>
            <!-- guests get the tracker below, which already says open, confirmed or booked -->
            <span v-if="hosting || !isActiveTable(table.status)" :class="['status', `status-${table.status.toLowerCase()}`]">{{ table.status }}</span>
          </div>
          <div v-if="roleKnown && !hosting && table.host" class="host-byline">Hosted by <strong>{{ table.host.name }}</strong></div>
        </div>
        <div class="event-logistics">
          <dl class="logistics-grid">
            <div class="logistics-item">
              <dt class="logistics-label">Where</dt>
              <dd class="logistics-value">
                <template v-if="table.confirmedVenue">
                  <strong>{{ table.confirmedVenue }}</strong>
                  <span class="logistics-sub">{{ table.area }}</span>
                </template>
                <template v-else>
                  <strong>{{ table.area }}</strong>
                  <span class="logistics-sub">Venue TBD</span>
                </template>
              </dd>
            </div>
            <div class="logistics-item">
              <dt class="logistics-label">When</dt>
              <dd class="logistics-value">{{ when(table.startTime) }}</dd>
            </div>
            <div class="logistics-item">
              <dt class="logistics-label">{{ takingGuests ? "RSVP by" : "RSVPs closed" }}</dt>
              <dd class="logistics-value">
                <span>{{ when(table.cutoffTime) }}</span>
                <span v-if="cutoffLeft" class="closes">{{ cutoffLeft }}</span>
                <span v-if="table.scope" class="logistics-sub">Only for @{{ table.scope }} emails</span>
              </dd>
            </div>
          </dl>
        </div>
        <p v-if="table.details" class="table-details">{{ table.details }}</p>
        <DiningHallInfo :venue="table.confirmedVenue" :swipes="table.swipes" />

        <HostSteps v-if="roleKnown && !hosting && table.host" :status="table.status">
          <template v-if="table.status === 'OPEN'">{{ table.host.name }} is still gathering people and hasn't confirmed yet.</template>
          <template v-else-if="table.status === 'CONFIRMED'">{{ table.host.name }} confirmed this is happening and will book the table next.</template>
          <template v-else>{{ table.host.name }} booked the table<template v-if="table.confirmedVenue"> at {{ table.confirmedVenue }}</template>.</template>
        </HostSteps>

        <div v-if="isActiveTable(table.status)" class="seats">
          <div class="row">
            <span class="seat-count">{{ table.remaining }} of {{ table.capacity + 1 }} <small>seats left</small></span>
            <span v-if="table.locked" class="status status-locked">Locked</span>
          </div>
          <div :class="['pips', { locked: table.locked }]" aria-hidden="true">
            <span v-for="n in table.capacity + 1" :key="n" :class="['pip', { taken: n <= table.capacity - table.remaining + 1 }]" />
          </div>
          <div v-if="table.waitlistCount" class="muted">{{ table.waitlistCount }} on the waitlist</div>
        </div>

        <template v-if="!roleKnown" />

        <template v-else-if="hosting">
          <p v-if="hostAcceptAttempted" class="error">You're hosting this table, so you don't need to claim a seat.</p>
          <p v-else class="commit commit-host"><strong>You're hosting this table.</strong></p>
          <RouterLink class="btn" :to="`/tables/${table.gathering}`">Manage this table and its links</RouterLink>
        </template>

        <template v-else-if="seated">
          <p v-if="!isActiveTable(table.status)" class="muted">You had a seat at this table.</p>
          <p v-else-if="table.locked" class="commit commit-locked">
            <strong>✓ You're locked in.</strong>
            <span class="small">RSVPs have closed and your seat is final.</span>
            <span v-if="calendarLink || googleCalendarLink" class="calendar-links">
              <a v-if="calendarLink" class="calendar-chip" :href="calendarLink" download="dinner.ics">Download .ics</a>
              <a v-if="googleCalendarLink" class="calendar-chip" :href="googleCalendarLink" target="_blank" rel="noopener">Add to Google Calendar</a>
            </span>
          </p>
          <template v-else>
            <p class="commit commit-seated">
              <strong>✓ You have a seat.</strong>
              <span class="small">
                If your plans change, please give it up before {{ when(table.cutoffTime) }} so someone else can have it. After that
                it's locked in.
              </span>
              <span v-if="calendarLink || googleCalendarLink" class="calendar-links">
                <a v-if="calendarLink" class="calendar-chip" :href="calendarLink" download="dinner.ics">Download .ics</a>
                <a v-if="googleCalendarLink" class="calendar-chip" :href="googleCalendarLink" target="_blank" rel="noopener">Add to Google Calendar</a>
              </span>
            </p>
            <button type="button" class="link-btn small quiet" :disabled="busy" @click="withdraw">Give up my seat</button>
          </template>
        </template>

        <p v-else-if="waitlisted && (table.locked || !isActiveTable(table.status))" class="muted">
          You were on the waitlist, and no seat freed up before this table stopped taking guests.
        </p>

        <template v-else-if="waitlisted">
          <p class="commit commit-waitlist">
            <strong>You're #{{ place?.position }} on the waitlist.</strong>
            <span class="small">No seat yet. You'll get the next one that frees up.</span>
          </p>
          <button type="button" class="link-btn small quiet" :disabled="busy" @click="withdraw">Leave the waitlist</button>
        </template>

        <p v-else-if="!takingGuests" class="muted">
          {{ table.status === "CANCELLED" ? "This table was cancelled." : "This table is no longer taking guests." }}
        </p>

        <template v-else>
          <button type="button" class="btn btn-primary" :disabled="busy" @click="accept">
            {{ table.remaining > 0 ? "Claim my seat" : "Join the waitlist" }}{{ signedIn ? "" : " (you'll sign in first)" }}
          </button>
        </template>

        <p v-if="message" class="muted">{{ message }}</p>
        <p v-if="errorMessage" class="error">{{ errorMessage }}</p>
      </template>

      <p v-else class="muted">Loading…</p>
    </section>

    <div v-if="canViewRoster" class="col">
    <TablePoll
      :gathering="table?.gathering"
      :diners="roster ? [roster.host, ...roster.seated] : []"
      :poll="poll"
      :loading="pollLoading"
      :busy="pollBusy"
      :error="pollError"
      :edit-profile-to="profileReturnTo"
      @add="addPollOption"
      @vote="votePollOption"
      @unvote="unvotePollOption"
      @remove="removePollOption"
      @choose-venue="choosePollVenue"
    />

    <TableRoster
      :roster="roster"
      :loading="rosterLoading"
      :error="rosterError"
      :edit-profile-to="profileReturnTo"
    />
    </div>
    </div>

    <p v-if="signedIn && authState.user" class="muted small">
      Signed in as {{ authState.user.email }} ·
      <RouterLink :to="profileReturnTo" class="link-btn">Dining profile</RouterLink> ·
      <RouterLink :to="settingsReturnTo" class="link-btn">Settings</RouterLink> ·
      <button type="button" class="link-btn" @click="signOut">Sign out</button>
    </p>
  </main>
</template>
