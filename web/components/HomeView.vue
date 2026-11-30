<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { authState, client, getStoredSession, logoutCurrentSession, setStoredSession } from "../auth-client.ts";
import { hasSavedHostDraft } from "./HostFlowView.vue";

const route = useRoute();
const router = useRouter();
const tables = ref<{ gathering: string; title: string; status: string; startTime: string }[]>([]);
// tables this person holds a seat or waitlist place at, reached through the invite link
const joined = ref<{ gathering: string; title: string; status: string; startTime: string; seated: boolean; token: string }[]>([]);
const displayName = ref("");
const loaded = ref(false);
const loadError = ref("");
const hasDraft = ref(false);

const shownName = computed(() => displayName.value || authState.user?.name || authState.user?.email || "");
const activeHostedCount = computed(
  () => tables.value.filter((t) => t.status === "OPEN" || t.status === "CONFIRMED").length,
);
const activeTables = computed(() =>
  tables.value.filter((t) => t.status === "OPEN" || t.status === "CONFIRMED" || t.status === "BOOKED"),
);
const pastTables = computed(() =>
  tables.value.filter((t) => t.status === "CLOSED" || t.status === "CANCELLED"),
);

const shown = (time: string) => new Date(time).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function handleUnauthorized() {
  setStoredSession(null);
  authState.user = null;
  authState.checked = true;
  await router.replace({ path: "/login", query: { redirect: route.fullPath } });
}

async function loadTables() {
  loadError.value = "";
  const result = await client.gatherings.mine({ session: getStoredSession() ?? "" });
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") {
      await handleUnauthorized();
      return;
    }
    loadError.value = "Could not load your tables right now. Please try again.";
    loaded.value = true;
    return;
  }
  tables.value = result.hosted.tables;
  // soonest first, since these are the dinners they're going to
  joined.value = [...result.joined.tables].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  loaded.value = true;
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
  hasDraft.value = hasSavedHostDraft();
  void Promise.all([loadTables(), loadProfile()]);
});

async function signOut() {
  await logoutCurrentSession();
  await router.replace("/login");
}
</script>

<template>
  <main :class="['shell', 'stack', { wide: joined.length > 0 }]">
    <div class="cols">
    <div class="col">
    <section class="card stack">
      <div class="row">
        <div>
          <strong class="title">Your tables</strong>
          <div v-if="authState.user" class="muted">{{ shownName }}</div>
        </div>
        <RouterLink to="/profile" class="link-btn small">Dining profile</RouterLink>
      </div>

      <RouterLink v-if="activeHostedCount < 3" to="/host" class="btn btn-primary">
        {{ hasDraft ? "Continue table draft" : "Host a table" }}
      </RouterLink>
      <p v-else class="calm-note muted small">
        You have 3 active tables — book or cancel one before hosting another.
      </p>

      <p v-if="loadError" class="error" role="alert">{{ loadError }}</p>
      <p v-else-if="!loaded" class="muted">Loading tables…</p>
      <p v-else-if="tables.length === 0" class="muted">No tables yet — host one when you're ready.</p>
      <template v-else>
        <p v-if="activeTables.length === 0" class="muted small">No active tables right now.</p>
        <RouterLink
          v-for="table in activeTables"
          :key="table.gathering"
          class="table-link"
          :to="`/tables/${table.gathering}`"
        >
          <span class="row">
            <strong>{{ table.title }}</strong>
            <span :class="['status', `status-${table.status.toLowerCase()}`]">{{ table.status }}</span>
          </span>
          <span class="muted">{{ shown(table.startTime) }}</span>
        </RouterLink>

        <details v-if="pastTables.length > 0" class="past-details">
          <summary class="past-summary muted small">Past tables ({{ pastTables.length }})</summary>
          <div class="stack past-list">
            <RouterLink
              v-for="table in pastTables"
              :key="table.gathering"
              class="table-link"
              :to="`/tables/${table.gathering}`"
            >
              <span class="row">
                <strong>{{ table.title }}</strong>
                <span :class="['status', `status-${table.status.toLowerCase()}`]">{{ table.status }}</span>
              </span>
              <span class="muted">{{ shown(table.startTime) }}</span>
            </RouterLink>
          </div>
        </details>
      </template>
    </section>
    </div>

    <div v-if="joined.length" class="col">
    <section class="card stack">
      <strong>Tables I'm in</strong>
      <RouterLink v-for="table in joined" :key="table.gathering" class="table-link" :to="`/invite/${table.token}`">
        <span class="row">
          <strong>{{ table.title }}</strong>
          <span :class="['status', `status-${table.status.toLowerCase()}`]">{{ table.status }}</span>
        </span>
        <span class="muted">{{ shown(table.startTime) }} · {{ table.seated ? "You have a seat" : "On the waitlist" }}</span>
      </RouterLink>
    </section>
    </div>
    </div>

    <button type="button" class="link-btn small quiet" @click="signOut">Sign out</button>
  </main>
</template>
