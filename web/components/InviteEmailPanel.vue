<script lang="ts">
export function inviteLinkLabel(recipients: readonly { name: string }[]): string {
  const seen = new Set<string>();
  const firstNames: string[] = [];
  for (const r of recipients) {
    const trimmed = r.name.trim();
    if (!trimmed) continue;
    const first = trimmed.split(/\s+/)[0] ?? trimmed;
    const key = first.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      firstNames.push(first);
    }
  }
  if (firstNames.length === 0) return "Email invite";
  const prefix = "Email: ";
  const full = `${prefix}${firstNames.join(", ")}`;
  if (full.length <= 80) return full;

  let shown: string[] = [];
  for (let i = 0; i < firstNames.length; i += 1) {
    const candidate = [...shown, firstNames[i]];
    const remaining = firstNames.length - candidate.length;
    const suffix = remaining > 0 ? ` +${remaining}` : "";
    const text = `${prefix}${candidate.join(", ")}${suffix}`;
    if (text.length <= 80) {
      shown = candidate;
    } else {
      break;
    }
  }
  if (shown.length === 0) {
    return `${prefix}${firstNames[0].slice(0, 80 - prefix.length)}`;
  }
  const remaining = firstNames.length - shown.length;
  return `${prefix}${shown.join(", ")}${remaining > 0 ? ` +${remaining}` : ""}`;
}
</script>

<script setup lang="ts">
import { computed, ref } from "vue";
import { client, getStoredSession } from "../auth-client.ts";

interface RecipientRow {
  name: string;
  email: string;
}

const props = defineProps<{
  gathering: string;
  tableTitle: string;
  area: string;
  confirmedVenue?: string | null;
  startTime: string;
  endTime: string;
  cutoffTime: string;
  details?: string | null;
  hostName: string;
  rsvpRemindersEnabled?: boolean;
  canToggleRsvpReminders?: boolean;
  rsvpBusy?: boolean;
  rsvpError?: string;
}>();

const emit = defineEmits<{
  unauthorized: [];
  sent: [];
  toggleRsvpReminders: [enabled: boolean];
}>();

const effectiveRsvpRemindersEnabled = computed(() => props.rsvpRemindersEnabled ?? true);

const MAX_RECIPIENTS = 20;
const MAX_NOTE_LENGTH = 300;
const MAX_EMAIL_LENGTH = 254;
const MIT_EMAIL_PATTERN = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@mit\.edu$/i;
const CONTROL_OR_SPACE_PATTERN = /[\s\x00-\x1f\x7f]/;

function isValidMitEmail(email: string): boolean {
  if (!email || email.length > MAX_EMAIL_LENGTH || CONTROL_OR_SPACE_PATTERN.test(email)) {
    return false;
  }
  if (!MIT_EMAIL_PATTERN.test(email)) return false;
  const localPart = email.slice(0, email.indexOf("@"));
  return !localPart.startsWith(".") && !localPart.endsWith(".") && !localPart.includes("..");
}

const open = ref(false);
const recipients = ref<RecipientRow[]>([{ name: "", email: "" }]);
const note = ref("");
const sending = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

const previewRecipientName = computed(() => {
  const firstNamed = recipients.value.find((row) => row.name.trim().length > 0);
  return firstNamed ? firstNamed.name.trim() : "Alex";
});

const previewLinkLabel = computed(() => {
  const named = recipients.value.filter((row) => row.name.trim().length > 0);
  return named.length > 0 ? inviteLinkLabel(named) : "Email: Alex";
});

const previewLocation = computed(() =>
  props.confirmedVenue?.trim() ? `${props.confirmedVenue.trim()} (${props.area})` : props.area,
);

function formatNewYorkDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

function formatNewYorkTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

const previewWindow = computed(() => {
  const start = new Date(props.startTime);
  const end = new Date(props.endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${props.startTime} – ${props.endTime}`;
  }
  const nyDate = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  if (nyDate.format(start) === nyDate.format(end)) {
    return `${formatNewYorkDateTime(props.startTime)} – ${formatNewYorkTime(props.endTime)}`;
  }
  return `${formatNewYorkDateTime(props.startTime)} – ${formatNewYorkDateTime(props.endTime)}`;
});

const previewCutoff = computed(() => formatNewYorkDateTime(props.cutoffTime));

const sendButtonLabel = computed(() => {
  if (sending.value) return "Sending…";
  const count = recipients.value.length;
  return count === 1 ? "Send invite" : `Send ${count} invites`;
});

function addRecipient() {
  if (recipients.value.length >= MAX_RECIPIENTS) return;
  recipients.value.push({ name: "", email: "" });
  errorMessage.value = "";
  successMessage.value = "";
}

function removeRecipient(index: number) {
  if (recipients.value.length <= 1) return;
  recipients.value.splice(index, 1);
  errorMessage.value = "";
}

function validateRecipients(): RecipientRow[] | null {
  if (recipients.value.length === 0 || recipients.value.length > MAX_RECIPIENTS) {
    errorMessage.value = `Provide between 1 and ${MAX_RECIPIENTS} recipients.`;
    return null;
  }
  const normalized: RecipientRow[] = [];
  for (let i = 0; i < recipients.value.length; i += 1) {
    const row = recipients.value[i];
    const name = row.name.trim();
    const email = row.email.trim();
    if (!name || name.length > 80) {
      errorMessage.value = `Enter a name (1–80 characters) for recipient ${i + 1}.`;
      return null;
    }
    if (!email || !isValidMitEmail(email)) {
      errorMessage.value = `Enter a valid @mit.edu email address for ${name || `recipient ${i + 1}`}.`;
      return null;
    }
    normalized.push({ name, email });
  }
  if (note.value.trim().length > MAX_NOTE_LENGTH) {
    errorMessage.value = `Optional note must be ${MAX_NOTE_LENGTH} characters or fewer.`;
    return null;
  }
  return normalized;
}

async function sendInvites() {
  if (sending.value) return;
  errorMessage.value = "";
  successMessage.value = "";

  const normalizedRecipients = validateRecipients();
  if (!normalizedRecipients) return;

  const trimmedNote = note.value.trim();
  const session = getStoredSession() ?? "";
  const linkLabel = inviteLinkLabel(normalizedRecipients);
  sending.value = true;
  try {
    const createdLink = await client.api.links.create({
      session,
      gathering: props.gathering,
      label: linkLabel,
    });
    if ("error" in createdLink) {
      if (createdLink.error === "UNAUTHORIZED") {
        emit("unauthorized");
        return;
      }
      errorMessage.value = "Could not create an invite link for this email batch. Please try again.";
      return;
    }

    const result = await client.api.links["send-invites"]({
      session,
      gathering: props.gathering,
      token: createdLink.token,
      recipients: normalizedRecipients,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });

    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        emit("unauthorized");
        return;
      }
      if (result.error === "INVALID_REQUEST") {
        errorMessage.value = "Check each recipient's name and email address and try again.";
      } else if (result.error === "NOT_FOUND") {
        errorMessage.value = "Could not find this table or its new invite link. Please try again.";
      } else if (result.error === "CONFLICT") {
        errorMessage.value = "Could not send invite emails right now. Check that this table is still open and try again.";
      } else if (result.error === "TIMEOUT") {
        errorMessage.value = "The request timed out while sending invites. Please try again.";
      } else if (result.error === "ABORTED") {
        errorMessage.value = "Sending invites was cancelled.";
      } else {
        errorMessage.value = "Could not reach the server to send invite emails. Please try again.";
      }
      return;
    }

    const count = result.sentCount;
    successMessage.value = `Sent ${count} personalized ${count === 1 ? "email" : "emails"} (link: ${linkLabel}).`;
    recipients.value = [{ name: "", email: "" }];
    note.value = "";
    emit("sent");
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <div class="invite-email-panel stack">
    <button
      type="button"
      class="invite-email-toggle"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="invite-email-toggle-icon" aria-hidden="true">
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="1.5" y="3" width="13" height="10" rx="1.5" />
          <path d="m2 4 6 4.5L14 4" />
        </svg>
      </span>
      <span class="invite-email-toggle-main">
        <span class="invite-email-toggle-title">
          {{ open ? "Hide email invites" : "Email personalized invites" }}
        </span>
        <span class="muted small">
          Send invites with a personal note &amp; calendar event
        </span>
      </span>
      <span class="invite-email-toggle-action small muted" aria-hidden="true">
        {{ open ? "Hide" : "Show" }}
      </span>
    </button>

    <form v-if="open" class="stack invite-email-form" @submit.prevent="sendInvites">
      <div class="muted small">
        Creates a dedicated invite link for this batch: <strong>{{ previewLinkLabel }}</strong>
      </div>

      <div v-if="canToggleRsvpReminders !== false" class="rsvp-reminder-row">
        <div class="settings-row-text">
          <strong>Send 24h RSVP reminders</strong>
          <span class="muted small">
            Automatically email invited guests who haven't RSVPed yet 24 hours before RSVPs close.
          </span>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="effectiveRsvpRemindersEnabled"
          aria-label="Send 24h RSVP reminders"
          :class="['toggle-switch', { on: effectiveRsvpRemindersEnabled }]"
          :disabled="sending || rsvpBusy"
          @click="emit('toggleRsvpReminders', !effectiveRsvpRemindersEnabled)"
        >
          <span class="toggle-knob" aria-hidden="true" />
        </button>
      </div>
      <p v-if="rsvpError" class="error small" role="alert">{{ rsvpError }}</p>

      <div class="stack">
        <span class="small"><strong>Recipients</strong> <span class="muted">(@mit.edu only)</span></span>
        <div v-for="(row, index) in recipients" :key="index" class="recipient-row">
          <input
            v-model="row.name"
            class="input"
            maxlength="80"
            placeholder="Name"
            aria-label="Recipient name"
            :disabled="sending"
          />
          <input
            v-model="row.email"
            type="email"
            class="input"
            placeholder="kerb@mit.edu"
            aria-label="Recipient email"
            :disabled="sending"
          />
          <button
            v-if="recipients.length > 1"
            type="button"
            class="link-btn small muted recipient-remove"
            :aria-label="`Remove recipient ${index + 1}`"
            :disabled="sending"
            @click="removeRecipient(index)"
          >
            ×
          </button>
        </div>
        <button
          v-if="recipients.length < MAX_RECIPIENTS"
          type="button"
          class="link-btn small link-add-trigger"
          :disabled="sending"
          @click="addRecipient"
        >
          + Add another person
        </button>
      </div>

      <label class="field">
        <span>Optional note</span>
        <textarea
          v-model="note"
          class="input textarea"
          maxlength="300"
          rows="2"
          placeholder="Optional note included in each email"
          :disabled="sending"
        />
      </label>

      <div class="email-preview stack" aria-label="Live email preview">
        <div class="small muted">
          <strong>Preview</strong> · Subject: You're invited to {{ tableTitle }}
        </div>
        <div class="email-preview-body small">
          <p>Hi {{ previewRecipientName }},</p>
          <p><strong>{{ hostName }}</strong> invited you to <strong>{{ tableTitle }}</strong>.</p>
          <p class="muted">
            When: {{ previewWindow }}<br />
            Where: {{ previewLocation }}<br />
            RSVP by: {{ previewCutoff }}
          </p>
          <p v-if="details" class="muted">{{ details }}</p>
          <p v-if="note.trim()" class="email-preview-note">“{{ note.trim() }}”</p>
          <p class="muted">
            Invite link: <code>/invite/…</code> (new link: {{ previewLinkLabel }})
          </p>
          <p class="muted">
            Includes a <code>.ics</code> calendar attachment and an Add to Google Calendar link.
          </p>
        </div>
      </div>

      <button type="submit" class="btn btn-small btn-primary" :disabled="sending">
        {{ sendButtonLabel }}
      </button>

      <p v-if="successMessage" class="calm-note small" role="status">{{ successMessage }}</p>
      <p v-if="errorMessage" class="error small" role="alert">{{ errorMessage }}</p>
    </form>
  </div>
</template>
