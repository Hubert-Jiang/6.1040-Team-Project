<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { authState, client, getStoredSession, logoutCurrentSession, setStoredSession } from "../auth-client.ts";

const route = useRoute();
const router = useRouter();
const tables = ref<{ gathering: string; title: string; status: string; startTime: string }[]>([]);
// tables this person holds a seat or waitlist place at, reached through the invite link
const joined = ref<{ gathering: string; title: string; status: string; startTime: string; seated: boolean; token: string }[]>([]);
const displayName = ref("");
const form = reactive({ title: "", area: "", startTime: "", endTime: "", cutoffTime: "", capacity: 4, confirmedVenue: "", details: "" });
const busy = ref(false);
const errorMessage = ref("");

const shownName = computed(() => displayName.value || authState.user?.name || authState.user?.email || "");

// what each refusal of a create means to the host
const refusals: Record<string, string> = {
  INVALID_REQUEST:
    "Check your entries: title, area, and venue must be up to 100 characters, details up to 300 characters, guest spots from 1 to 50, and RSVPs must close in the future before the event starts and ends.",
  INVALID_CAPACITY: "Guest spots must be a whole number from 1 to 50.",
  CONFLICT: "You already have 3 active tables. Book or cancel one first.",
  UNAUTHORIZED: "Your session ended. Sign in again.",
};

const transportErrors: Record<string, string> = {
  NETWORK_ERROR: "Could not reach the server. Please try again.",
  TIMEOUT: "The request timed out. Please try again.",
  ABORTED: "The request was cancelled.",
  INVALID_RESPONSE: "Received an unexpected response from the server.",
};

// a datetime-local field holds local time with no zone, and the server takes a full timestamp
const timestamp = (local: string) => (local ? new Date(local).toISOString() : "");
const shown = (time: string) => new Date(time).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

async function handleUnauthorized() {
  setStoredSession(null);
  authState.user = null;
  authState.checked = true;
  await router.replace({ path: "/login", query: { redirect: route.fullPath } });
}

async function loadTables() {
  const result = await client.gatherings.mine({ session: getStoredSession() ?? "" });
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") await handleUnauthorized();
    return;
  }
  tables.value = result.hosted.tables;
  // soonest first, since these are the dinners they're going to
  joined.value = [...result.joined.tables].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
}

async function loadProfile() {
  const result = await client.api.profiles.me({ session: getStoredSession() ?? "" });
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") await handleUnauthorized();
    return;
  }
  displayName.value = result.displayName;
}

onMounted(() => {
  void Promise.all([loadTables(), loadProfile()]);
});

async function createTable() {
  if (busy.value) return;
  busy.value = true;
  errorMessage.value = "";
  try {
    const result = await client.gatherings.create({
      session: getStoredSession() ?? "",
      title: form.title,
      area: form.area,
      startTime: timestamp(form.startTime),
      endTime: timestamp(form.endTime),
      cutoffTime: timestamp(form.cutoffTime),
      capacity: form.capacity,
      confirmedVenue: form.confirmedVenue,
      details: form.details,
    });
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      errorMessage.value = refusals[result.error] ?? transportErrors[result.error] ?? "Could not create the table.";
      return;
    }
    await router.push(`/tables/${result.gathering}`);
  } finally {
    busy.value = false;
  }
}

async function signOut() {
  await logoutCurrentSession();
  await router.replace("/login");
}
</script>

<template>
  <main class="shell stack">
    <section class="card stack">
      <div class="row">
        <div>
          <strong class="title">My tables</strong>
          <div v-if="authState.user" class="muted">{{ shownName }}</div>
        </div>
        <RouterLink to="/profile" class="link-btn small">Dining profile</RouterLink>
      </div>
      <p v-if="tables.length === 0" class="muted">You have not created a table yet.</p>
      <RouterLink v-for="table in tables" :key="table.gathering" class="table-link" :to="`/tables/${table.gathering}`">
        <span class="row">
          <strong>{{ table.title }}</strong>
          <span :class="['status', `status-${table.status.toLowerCase()}`]">{{ table.status }}</span>
        </span>
        <span class="muted">{{ shown(table.startTime) }}</span>
      </RouterLink>
    </section>

    <section v-if="joined.length" class="card stack">
      <strong>Tables I'm in</strong>
      <RouterLink v-for="table in joined" :key="table.gathering" class="table-link" :to="`/invite/${table.token}`">
        <span class="row">
          <strong>{{ table.title }}</strong>
          <span :class="['status', `status-${table.status.toLowerCase()}`]">{{ table.status }}</span>
        </span>
        <span class="muted">{{ shown(table.startTime) }} · {{ table.seated ? "You have a seat" : "On the waitlist" }}</span>
      </RouterLink>
    </section>

    <form class="card stack" @submit.prevent="createTable">
      <strong>Create a table</strong>
      <label class="stack">Title <input v-model="form.title" required maxlength="100" /></label>
      <label class="stack">Area <input v-model="form.area" required maxlength="100" placeholder="Kendall Square" /></label>
      <label class="stack">RSVPs close <input v-model="form.cutoffTime" type="datetime-local" required /></label>
      <label class="stack">Event start <input v-model="form.startTime" type="datetime-local" required /></label>
      <label class="stack">Event close <input v-model="form.endTime" type="datetime-local" required /></label>
      <label class="stack">Guest spots <input v-model.number="form.capacity" type="number" min="1" max="50" step="1" required /></label>
      <label class="stack">Venue (optional) <input v-model="form.confirmedVenue" maxlength="100" /></label>
      <label class="stack">Details (optional) <input v-model="form.details" maxlength="300" /></label>
      <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? "Creating…" : "Create table" }}</button>
      <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
    </form>

    <button type="button" class="link-btn small quiet" @click="signOut">Sign out</button>
  </main>
</template>
