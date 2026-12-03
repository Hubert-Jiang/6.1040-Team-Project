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

const form = reactive({
  statusUpdatesEnabled: true,
  remindersEnabled: true,
  defaultRsvpRemindersEnabled: true,
});

const rawReturnTo = computed(() => (typeof route.query.returnTo === "string" ? route.query.returnTo.trim() : ""));
const hasReturnTo = computed(() => rawReturnTo.value.length > 0);
const backTo = computed(() => (hasReturnTo.value ? sanitizeRedirect(rawReturnTo.value) : "/"));
const backLabel = computed(() => (hasReturnTo.value ? "Back" : "Your tables"));
const profileReturnTo = computed(() => `/profile?returnTo=${encodeURIComponent(route.fullPath)}`);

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
  form.statusUpdatesEnabled = result.statusUpdatesEnabled;
  form.remindersEnabled = result.remindersEnabled;
  form.defaultRsvpRemindersEnabled = result.defaultRsvpRemindersEnabled;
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
      statusUpdatesEnabled: form.statusUpdatesEnabled,
      remindersEnabled: form.remindersEnabled,
      defaultRsvpRemindersEnabled: form.defaultRsvpRemindersEnabled,
    });
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      if (result.error === "INVALID_REQUEST") {
        errorMessage.value = "Invalid notification settings. Please try again.";
      } else if (result.error === "TIMEOUT") {
        errorMessage.value = "Saving your settings timed out. Please try again.";
      } else if (result.error === "ABORTED") {
        errorMessage.value = "Saving your settings was cancelled.";
      } else {
        errorMessage.value = "Could not reach the server. Please try again.";
      }
      return;
    }
    form.statusUpdatesEnabled = result.statusUpdatesEnabled;
    form.remindersEnabled = result.remindersEnabled;
    form.defaultRsvpRemindersEnabled = result.defaultRsvpRemindersEnabled;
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
        <p class="muted small">Choose which emails you receive and your default RSVP reminder preference when hosting.</p>
      </div>

      <p v-if="loading" class="muted">Loading settings…</p>
      <div v-else-if="loadError" class="stack">
        <p class="error" role="alert">{{ loadError }}</p>
        <button type="button" class="btn" @click="loadSettings">Try again</button>
      </div>

      <form v-else class="stack" @submit.prevent="saveSettings">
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

        <div class="settings-row">
          <div class="settings-row-text">
            <strong>Default 24h RSVP reminders for tables you host</strong>
            <span class="muted small">
              Automatically remind invited guests who haven't claimed a seat yet 24 hours before RSVPs close (can also be toggled per table).
            </span>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="form.defaultRsvpRemindersEnabled"
            aria-label="Default 24h RSVP reminders for tables you host"
            :class="['toggle-switch', { on: form.defaultRsvpRemindersEnabled }]"
            :disabled="busy"
            @click="form.defaultRsvpRemindersEnabled = !form.defaultRsvpRemindersEnabled"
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
    </section>

    <p v-if="authState.user" class="muted small">
      Signed in as {{ authState.user.email }} ·
      <RouterLink :to="profileReturnTo" class="link-btn">Dining profile</RouterLink> ·
      <button type="button" class="link-btn" @click="signOut">Sign out</button>
    </p>
  </main>
</template>
