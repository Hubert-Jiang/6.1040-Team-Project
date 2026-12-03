<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { authState, client, getStoredSession, logoutCurrentSession, sanitizeRedirect, setStoredSession } from "../auth-client.ts";

const route = useRoute();
const router = useRouter();

const loading = ref(true);
const loadError = ref("");
const busy = ref(false);
const statusMessage = ref("");
const errorMessage = ref("");

const accountEmail = ref(authState.user?.email ?? "");
const accountName = ref<string | null>(authState.user?.name ?? null);

const form = reactive({
  preferredName: "",
  statusUpdatesEnabled: true,
  remindersEnabled: true,
});

const rawReturnTo = computed(() => (typeof route.query.returnTo === "string" ? route.query.returnTo.trim() : ""));
const hasReturnTo = computed(() => rawReturnTo.value.length > 0);
const backTo = computed(() => (hasReturnTo.value ? sanitizeRedirect(rawReturnTo.value) : "/"));
const backLabel = computed(() => (hasReturnTo.value ? "Back" : "Your tables"));
const profileReturnTo = computed(() => `/profile?returnTo=${encodeURIComponent(route.fullPath)}`);

const displayNamePreview = computed(
  () => form.preferredName.trim() || accountName.value?.trim() || accountEmail.value || authState.user?.name || authState.user?.email || "",
);

const session = () => getStoredSession() ?? "";

async function handleUnauthorized() {
  setStoredSession(null);
  authState.user = null;
  authState.checked = true;
  await router.replace({ path: "/login", query: { redirect: route.fullPath } });
}

async function loadSettings() {
  loading.value = true;
  loadError.value = "";
  const result = await client.api.settings.me({ session: session() });
  loading.value = false;
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") {
      await handleUnauthorized();
      return;
    }
    if (result.error === "TIMEOUT") {
      loadError.value = "Loading your settings timed out. Please try again.";
    } else if (result.error === "ABORTED") {
      loadError.value = "Loading your settings was cancelled.";
    } else {
      loadError.value = "Could not load your notification settings. Please try again.";
    }
    return;
  }
  accountEmail.value = result.email;
  accountName.value = result.accountName;
  form.preferredName = result.preferredName ?? "";
  form.statusUpdatesEnabled = result.statusUpdatesEnabled;
  form.remindersEnabled = result.remindersEnabled;
}

onMounted(loadSettings);

async function saveSettings() {
  if (busy.value) return;
  statusMessage.value = "";
  errorMessage.value = "";
  busy.value = true;
  try {
    const result = await client.api.settings.save({
      session: session(),
      preferredName: form.preferredName.trim(),
      statusUpdatesEnabled: form.statusUpdatesEnabled,
      remindersEnabled: form.remindersEnabled,
    });
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      if (result.error === "INVALID_REQUEST") {
        errorMessage.value = "Check your entries: preferred name must be 80 characters or fewer.";
      } else if (result.error === "TIMEOUT") {
        errorMessage.value = "Saving your settings timed out. Please try again.";
      } else if (result.error === "ABORTED") {
        errorMessage.value = "Saving your settings was cancelled.";
      } else {
        errorMessage.value = "Could not reach the server. Please try again.";
      }
      return;
    }
    form.preferredName = result.preferredName ?? "";
    form.statusUpdatesEnabled = result.statusUpdatesEnabled;
    form.remindersEnabled = result.remindersEnabled;
    statusMessage.value = "Settings saved.";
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
      <RouterLink :to="backTo" class="muted back">← {{ backLabel }}</RouterLink>
      <div>
        <strong class="title">Notification settings</strong>
        <p class="muted small">Manage your preferred name and choose which notification emails you receive.</p>
      </div>

      <p v-if="loading" class="muted">Loading settings…</p>
      <div v-else-if="loadError" class="stack">
        <p class="error" role="alert">{{ loadError }}</p>
        <button type="button" class="btn" @click="loadSettings">Try again</button>
      </div>

      <template v-else>
        <div class="seats stack">
          <div class="small">
            <span class="muted">Shown on tables as: </span>
            <strong>{{ displayNamePreview }}</strong>
          </div>
          <div class="muted small">
            {{ accountEmail }}
            <template v-if="accountName"> · Touchstone: {{ accountName }}</template>
          </div>
        </div>

        <form class="stack" @submit.prevent="saveSettings">
          <label class="field">
            <span>Preferred name (optional)</span>
            <input
              v-model="form.preferredName"
              type="text"
              maxlength="80"
              placeholder="Defaults to your Touchstone name or email"
            />
          </label>

          <div class="settings-row">
          <div class="settings-row-text">
            <strong>Table status update emails</strong>
            <span class="muted small">
              Emails when a table is confirmed, booked, cancelled, expired, or when you're promoted from a waitlist.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="form.statusUpdatesEnabled"
            aria-label="Table status update emails"
            :class="['toggle-switch', { on: form.statusUpdatesEnabled }]"
            :disabled="busy"
            @click="form.statusUpdatesEnabled = !form.statusUpdatesEnabled"
          >
            <span class="toggle-knob" aria-hidden="true" />
          </button>
        </div>

        <div class="settings-row">
          <div class="settings-row-text">
            <strong>Upcoming &amp; RSVP reminders</strong>
            <span class="muted small">
              24-hour reminders before RSVPs close, before an event starts, and host confirm/book nudges.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="form.remindersEnabled"
            aria-label="Upcoming & RSVP reminders"
            :class="['toggle-switch', { on: form.remindersEnabled }]"
            :disabled="busy"
            @click="form.remindersEnabled = !form.remindersEnabled"
          >
            <span class="toggle-knob" aria-hidden="true" />
          </button>
        </div>

        <button type="submit" class="btn btn-primary" :disabled="busy">
          {{ busy ? "Saving…" : "Save settings" }}
        </button>

        <p v-if="statusMessage" class="success" role="status">{{ statusMessage }}</p>
        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
        </form>
      </template>
    </section>

    <p v-if="authState.user" class="muted small">
      Signed in as {{ authState.user.email }} ·
      <RouterLink :to="profileReturnTo" class="link-btn">Dining profile</RouterLink> ·
      <button type="button" class="link-btn" @click="signOut">Sign out</button>
    </p>
  </main>
</template>
