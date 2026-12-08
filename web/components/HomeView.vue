<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { authState, client, getStoredSession, logoutCurrentSession, setStoredSession } from "../auth-client.ts";
import { hasSavedHostDraft } from "./HostFlowView.vue";
import { BUDGET_OPTIONS, DIETARY_OPTIONS } from "./TableRoster.vue";

interface MyProfile {
  preferredName: string | null;
  dietaryRestrictions: readonly string[];
  budgetPreferences: readonly string[];
  walkPreferenceMinutes: number | null;
  cuisinePreferences: readonly string[];
  notes: string | null;
  allergies: string | null;
  displayName: string;
}

const DIETARY_LABELS: Record<string, string> = Object.fromEntries(
  DIETARY_OPTIONS.map((option) => [option.value, option.label]),
);
const BUDGET_LABELS: Record<string, string> = Object.fromEntries(
  BUDGET_OPTIONS.map((option) => [option.value, option.label]),
);

const route = useRoute();
const router = useRouter();
const tables = ref<{ gathering: string; title: string; status: string; startTime: string }[]>([]);
// tables this person holds a seat or waitlist place at, reached through the invite link
const joined = ref<{ gathering: string; title: string; status: string; startTime: string; seated: boolean; token: string }[]>([]);
const displayName = ref("");
const profile = ref<MyProfile | null>(null);
const profileLoaded = ref(false);
const settings = ref<{ statusUpdatesEnabled: boolean; remindersEnabled: boolean } | null>(null);
const settingsLoaded = ref(false);
const settingsError = ref("");
const loaded = ref(false);
const loadError = ref("");
const hasDraft = ref(false);

const hasSavedPreferences = computed(() => {
  const p = profile.value;
  if (!p) return false;
  return Boolean(
    p.dietaryRestrictions.length > 0 ||
      p.budgetPreferences.length > 0 ||
      p.walkPreferenceMinutes != null ||
      p.cuisinePreferences.length > 0 ||
      (p.notes && p.notes.trim().length > 0) ||
      Boolean(p.allergies),
  );
});

const hasProfileTags = computed(() => {
  const p = profile.value;
  if (!p) return false;
  return Boolean(
    p.dietaryRestrictions.length > 0 ||
      p.budgetPreferences.length > 0 ||
      p.walkPreferenceMinutes != null ||
      p.cuisinePreferences.length > 0,
  );
});

const formatDietary = (code: string) => DIETARY_LABELS[code] ?? code;
const formatBudget = (code: string) => BUDGET_LABELS[code] ?? code;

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
    profileLoaded.value = true;
    return;
  }
  displayName.value = result.displayName;
  profile.value = {
    preferredName: result.preferredName ?? null,
    dietaryRestrictions: result.dietaryRestrictions ?? [],
    budgetPreferences: result.budgetPreferences ?? [],
    walkPreferenceMinutes: result.walkPreferenceMinutes ?? null,
    cuisinePreferences: result.cuisinePreferences ?? [],
    notes: result.notes ?? null,
    allergies: result.allergies ?? null,
    displayName: result.displayName,
  };
  profileLoaded.value = true;
}

async function loadSettings() {
  settingsError.value = "";
  const result = await client.api.settings.me({ session: getStoredSession() ?? "" });
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") {
      await handleUnauthorized();
      return;
    }
    settingsError.value = "Could not load your settings right now.";
    settingsLoaded.value = true;
    return;
  }
  settings.value = {
    statusUpdatesEnabled: result.statusUpdatesEnabled,
    remindersEnabled: result.remindersEnabled,
  };
  settingsLoaded.value = true;
}

onMounted(() => {
  hasDraft.value = hasSavedHostDraft();
  void Promise.all([loadTables(), loadProfile(), loadSettings()]);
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

    <section class="card stack">
      <div class="row">
        <strong>Dining profile</strong>
        <RouterLink v-if="profileLoaded && hasSavedPreferences" to="/profile" class="link-btn small">
          Edit dining profile
        </RouterLink>
      </div>

      <p v-if="!profileLoaded" class="muted small">Loading dining profile…</p>
      <template v-else-if="hasSavedPreferences && profile">
        <div v-if="hasProfileTags" class="pref-tags">
          <span v-for="diet in profile.dietaryRestrictions" :key="`d-${diet}`" class="pref-tag">
            {{ formatDietary(diet) }}
          </span>
          <span v-for="budget in profile.budgetPreferences" :key="`b-${budget}`" class="pref-tag">
            {{ formatBudget(budget) }}
          </span>
          <span v-if="profile.walkPreferenceMinutes != null" class="pref-tag">
            Up to {{ profile.walkPreferenceMinutes }} min travel
          </span>
          <span v-for="cuisine in profile.cuisinePreferences" :key="`c-${cuisine}`" class="pref-tag">
            {{ cuisine }}
          </span>
        </div>
        <div v-if="profile.allergies" class="pref-tags"><span class="pref-tag allergy-tag">Allergy: {{ profile.allergies }}</span></div>
        <p v-if="profile.notes" class="muted small roster-notes">{{ profile.notes }}</p>
        <p class="muted small">Used for group restaurant suggestions and shown to tablemates on active tables.</p>
      </template>
      <template v-else>
        <p class="muted small">
          Add your dietary restrictions, budget, travel time, and favorite cuisines to tailor group restaurant suggestions and let tablemates know your needs.
        </p>
        <RouterLink to="/profile" class="btn">Set up dining profile</RouterLink>
      </template>
    </section>

    <section class="card stack">
      <div class="row">
        <strong>Settings</strong>
        <RouterLink to="/settings" class="link-btn small">Manage settings</RouterLink>
      </div>

      <p v-if="!settingsLoaded" class="muted small">Loading settings…</p>
      <p v-else-if="settingsError" class="muted small">{{ settingsError }}</p>
      <div v-else-if="settings" class="pref-tags">
        <span class="pref-tag">
          Status updates: {{ settings.statusUpdatesEnabled ? "On" : "Off" }}
        </span>
        <span class="pref-tag">
          Reminders: {{ settings.remindersEnabled ? "On" : "Off" }}
        </span>
      </div>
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
