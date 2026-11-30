<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { client, getStoredSession } from "../auth-client.ts";

interface ActiveLinkOption {
  link: string;
  token: string;
  label?: string | null;
}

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
  activeLinks: ActiveLinkOption[];
}>();

const emit = defineEmits<{
  unauthorized: [];
}>();

const MAX_RECIPIENTS = 20;
const MAX_NOTE_LENGTH = 300;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const open = ref(false);
const selectedToken = ref(props.activeLinks[0]?.token ?? "");
const recipients = ref<RecipientRow[]>([{ name: "", email: "" }]);
const note = ref("");
const sending = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

watch(
  () => props.activeLinks,
  (links) => {
    if (!links.some((item) => item.token === selectedToken.value)) {
      selectedToken.value = links[0]?.token ?? "";
    }
  },
  { immediate: true },
);

const selectedLink = computed(
  () => props.activeLinks.find((item) => item.token === selectedToken.value) ?? props.activeLinks[0] ?? null,
);

const previewRecipientName = computed(() => {
  const firstNamed = recipients.value.find((row) => row.name.trim().length > 0);
  return firstNamed ? firstNamed.name.trim() : "Alex";
});

const previewLocation = computed(() =>
  props.confirmedVenue?.trim() ? `${props.confirmedVenue.trim()} (${props.area})` : props.area,
);

const previewInviteUrl = computed(() => {
  const token = selectedLink.value?.token ?? "";
  return token ? `/invite/${token}` : "/invite/...";
});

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
    if (!email || !EMAIL_PATTERN.test(email)) {
      errorMessage.value = `Enter a valid email address for ${name || `recipient ${i + 1}`}.`;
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

  const activeToken = selectedLink.value?.token;
  if (!activeToken) {
    errorMessage.value = "Turn on an invite link before sending emails.";
    return;
  }

  const normalizedRecipients = validateRecipients();
  if (!normalizedRecipients) return;

  const trimmedNote = note.value.trim();
  sending.value = true;
  try {
    const result = await client.api.links["send-invites"]({
      session: getStoredSession() ?? "",
      gathering: props.gathering,
      token: activeToken,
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
        errorMessage.value = "This invite link is no longer active. Pick another active link and try again.";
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
    successMessage.value = `Sent ${count} personalized ${count === 1 ? "email" : "emails"}.`;
    recipients.value = [{ name: "", email: "" }];
    note.value = "";
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <div class="invite-email-panel stack">
    <button
      type="button"
      class="link-btn small link-add-trigger"
      :aria-expanded="open"
      @click="open = !open"
    >
      {{ open ? "Hide personalized email invites" : "Email personalized invites" }}
    </button>

    <form v-if="open" class="stack invite-email-form" @submit.prevent="sendInvites">
      <label v-if="activeLinks.length > 1" class="field">
        <span>Invite link to include</span>
        <select v-model="selectedToken" class="input" :disabled="sending">
          <option v-for="item in activeLinks" :key="item.link" :value="item.token">
            {{ item.label || "Invite link" }}
          </option>
        </select>
      </label>
      <div v-else-if="selectedLink" class="muted small">
        Using link: <strong>{{ selectedLink.label || "Invite link" }}</strong>
      </div>

      <div class="stack">
        <span class="small"><strong>Recipients</strong></span>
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
            placeholder="Email"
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
          placeholder="Optional note included in each personalized email"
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
            Invite link: <code>{{ previewInviteUrl }}</code>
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
