<script lang="ts">
export const POLL_MAX_OPTIONS = 20;
export const POLL_MAX_LABEL_LENGTH = 100;

export interface PollOptionItem {
  option: string;
  label: string;
  voteCount: number;
  // whether the viewer voted for this option; they can vote for several
  voted: boolean;
  canRemove: boolean;
}

export interface TablePollData {
  open: boolean;
  confirmedVenue?: string | null;
  hosting: boolean;
  options: readonly PollOptionItem[];
}

export type PollActionKind = "add" | "vote" | "unvote" | "remove" | "chooseVenue";

export const POLL_ERROR_MESSAGES: Record<string, string> = {
  INVALID_OPTION: "Enter a location name up to 100 characters.",
  INVALID_DETAILS: "Enter a location name up to 100 characters.",
  DUPLICATE_OPTION: "That location is already in the poll.",
  OPTION_LIMIT_REACHED: "This poll already has the maximum of 20 options.",
  POLL_CLOSED: "Voting closed because the table's venue is already set.",
  CANNOT_SET_VENUE: "Voting closed because the table's venue is already set.",
  TABLE_INACTIVE: "This table is no longer active.",
  NOT_PARTICIPANT: "Only the host and seated guests can participate in the poll.",
  NOT_AUTHORIZED: "Only the host or the person who suggested this option can remove it.",
  NO_SUCH_OPTION: "That location option is no longer in the poll.",
  NO_SUCH_TABLE: "Could not find this table.",
  NETWORK_ERROR: "Could not reach the server. Please try again.",
  TIMEOUT: "The request timed out. Please try again.",
  ABORTED: "The request was cancelled.",
  INVALID_RESPONSE: "Received an unexpected response from the server.",
};

export function checkAddPollOption(poll: TablePollData | null, rawLabel: string): { trimmed: string; error?: string } {
  const trimmed = rawLabel.trim();
  if (!trimmed || trimmed.length > POLL_MAX_LABEL_LENGTH) {
    return { trimmed, error: POLL_ERROR_MESSAGES.INVALID_OPTION };
  }
  if (poll && !poll.open) {
    return { trimmed, error: POLL_ERROR_MESSAGES.POLL_CLOSED };
  }
  if (poll && poll.options.some((opt) => opt.label.trim().toLowerCase() === trimmed.toLowerCase())) {
    return { trimmed, error: POLL_ERROR_MESSAGES.DUPLICATE_OPTION };
  }
  if (poll && poll.options.length >= POLL_MAX_OPTIONS) {
    return { trimmed, error: POLL_ERROR_MESSAGES.OPTION_LIMIT_REACHED };
  }
  return { trimmed };
}

export function resolvePollActionError(
  action: PollActionKind,
  errorCode: string,
  context: { poll?: TablePollData | null; tableActive?: boolean; attemptedLabel?: string } = {},
): string {
  if (errorCode === "INVALID_REQUEST") {
    return action === "add" ? POLL_ERROR_MESSAGES.INVALID_OPTION : "Could not update the location poll. Please try again.";
  }
  if (errorCode === "CONFLICT") {
    if (context.tableActive === false) return POLL_ERROR_MESSAGES.TABLE_INACTIVE;
    if (context.poll && !context.poll.open) return POLL_ERROR_MESSAGES.POLL_CLOSED;
    if (action === "add") {
      const label = context.attemptedLabel?.trim().toLowerCase();
      if (label && context.poll?.options.some((opt) => opt.label.trim().toLowerCase() === label)) {
        return POLL_ERROR_MESSAGES.DUPLICATE_OPTION;
      }
      if (context.poll && context.poll.options.length >= POLL_MAX_OPTIONS) {
        return POLL_ERROR_MESSAGES.OPTION_LIMIT_REACHED;
      }
      return "Could not add that location right now.";
    }
    if (action === "chooseVenue") return POLL_ERROR_MESSAGES.CANNOT_SET_VENUE;
    return POLL_ERROR_MESSAGES.POLL_CLOSED;
  }
  if (errorCode === "FORBIDDEN") {
    return action === "remove" ? POLL_ERROR_MESSAGES.NOT_AUTHORIZED : POLL_ERROR_MESSAGES.NOT_PARTICIPANT;
  }
  if (errorCode === "NOT_FOUND") {
    return action === "chooseVenue" || action === "vote" || action === "remove"
      ? POLL_ERROR_MESSAGES.NO_SUCH_OPTION
      : POLL_ERROR_MESSAGES.NO_SUCH_TABLE;
  }
  return POLL_ERROR_MESSAGES[errorCode] ?? "Could not update the location poll. Please try again.";
}
</script>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { client, getStoredSession } from "../auth-client.ts";

const props = defineProps<{
  poll: TablePollData | null;
  loading?: boolean;
  busy?: boolean;
  error?: string;
  embedded?: boolean;
  // the table this poll belongs to, which turns on the nearby restaurant search
  gathering?: string;
  // the dining preferences of everyone on the roster, which the group suggestions are written from
  diners?: readonly { dietaryRestrictions?: readonly string[] | null; budgetPreferences?: readonly string[] | null; cuisinePreferences?: readonly string[] | null; notes?: string | null; allergies?: string | null }[];
  // optional route to edit the viewer's dining profile and return here
  editProfileTo?: string;
}>();

const emit = defineEmits<{
  add: [label: string];
  vote: [option: string];
  unvote: [option: string];
  remove: [option: string];
  chooseVenue: [option: string];
}>();

const newLabel = ref("");
const pendingAdd = ref(false);
const confirmingVenueOption = ref<string | null>(null);

function confirmVenue(option: string) {
  confirmingVenueOption.value = null;
  emit("chooseVenue", option);
}

// restaurants found near the table for the text typed so far. null until a search has run
const found = ref<{ id: string; name: string; address: string; mapsUrl: string; kind?: string; reason?: string }[] | null>(null);
const searching = ref(false);
// whether the last lookup failed outright, which reads differently from finding nothing
const searchFailed = ref(false);
// the searches behind the last group suggestion, shown so people can see why these places came up
const usedQueries = ref<string[]>([]);
// whether the model picked the last group suggestion, so the list says where the reasons came from
const modelPicked = computed(() => Boolean(found.value?.some((venue) => venue.reason)));
const inPoll = (name: string) => Boolean(props.poll?.options.some((opt) => opt.label.trim().toLowerCase() === name.trim().toLowerCase()));

/** Looks up restaurants near the table that match what is typed, or restaurants in general when the box is empty. */
async function searchNearby() {
  if (searching.value || !props.gathering) return;
  searching.value = true;
  usedQueries.value = [];
  try {
    const result = await client.api.tables.poll.search({ session: getStoredSession() ?? "", gathering: props.gathering, query: newLabel.value.trim() });
    found.value = "error" in result ? [] : [...result.found.venues];
    searchFailed.value = "error" in result;
  } finally {
    searching.value = false;
  }
}

/** Asks for restaurants that suit everyone on the roster, based on their dining profiles. */
async function suggestForGroup() {
  if (searching.value || !props.gathering) return;
  searching.value = true;
  try {
    const diners = (props.diners ?? []).map(({ dietaryRestrictions, budgetPreferences, cuisinePreferences, notes, allergies }) => {
      // allergies ride along in the notes, which the suggestions already read, and go first so trimming never drops them
      const said = [allergies?.trim() ? `Allergic to ${allergies.trim()}.` : "", notes?.trim() ?? ""].filter(Boolean).join(" ");
      return {
        dietaryRestrictions: [...(dietaryRestrictions ?? [])],
        budgetPreferences: [...(budgetPreferences ?? [])],
        cuisinePreferences: [...(cuisinePreferences ?? [])],
        ...(said ? { notes: said } : {}),
      };
    });
    const result = await client.api.tables.poll.suggest({ session: getStoredSession() ?? "", gathering: props.gathering, diners });
    found.value = "error" in result ? [] : [...result.suggested.venues];
    searchFailed.value = "error" in result;
    usedQueries.value = "error" in result ? [] : [...result.suggested.queries];
  } finally {
    searching.value = false;
  }
}

function addFound(name: string) {
  if (props.busy) return;
  emit("add", name.slice(0, POLL_MAX_LABEL_LENGTH));
}

const showErrorOnly = computed(() => !props.poll && Boolean(props.error));
const showClosedSummary = computed(() => Boolean(props.poll && !props.poll.open && props.poll.options.length > 0));
const showOpenPoll = computed(() => Boolean(props.poll && props.poll.open));

function formatVotes(count: number): string {
  return count === 1 ? "1 vote" : `${count} votes`;
}

function toggleVote(option: string) {
  if (props.busy || !props.poll) return;
  if (props.poll.options.find((opt) => opt.option === option)?.voted) {
    emit("unvote", option);
  } else {
    emit("vote", option);
  }
}

function submitAdd() {
  if (props.busy) return;
  pendingAdd.value = true;
  emit("add", newLabel.value);
  queueMicrotask(() => {
    if (!props.busy && props.error) {
      pendingAdd.value = false;
    }
  });
}

watch(
  () => [props.busy, props.error, props.poll?.options.length] as const,
  ([busy, error, count], [prevBusy, , prevCount]) => {
    if (!pendingAdd.value) return;
    if (typeof count === "number" && typeof prevCount === "number" && count > prevCount) {
      newLabel.value = "";
      pendingAdd.value = false;
      return;
    }
    if (prevBusy && !busy) {
      if (!error) {
        newLabel.value = "";
      }
      pendingAdd.value = false;
      return;
    }
    if (!busy && error) {
      pendingAdd.value = false;
    }
  },
);
</script>

<template>
  <p v-if="embedded && loading && !poll" class="muted">Loading poll…</p>

  <section v-else-if="showErrorOnly" :class="embedded ? 'stack' : 'card stack'">
    <p class="error" role="alert">{{ error }}</p>
  </section>

  <details v-else-if="showClosedSummary && poll" :class="embedded ? 'poll-summary' : 'card poll-summary'" :open="embedded || undefined">
    <summary class="poll-summary-toggle">
      {{ poll.confirmedVenue ? `Location poll · Venue set: ${poll.confirmedVenue}` : "Location poll closed" }}
    </summary>
    <div class="stack poll-summary-body">
      <ul class="roster-list">
        <li v-for="opt in poll.options" :key="opt.option" class="roster-item">
          <div class="poll-option-main">
            <span class="poll-option-label"><strong>{{ opt.label }}</strong></span>
            <span class="badge">{{ formatVotes(opt.voteCount) }}</span>
          </div>
        </li>
      </ul>
      <p v-if="error" class="error small" role="alert">{{ error }}</p>
    </div>
  </details>

  <section v-else-if="showOpenPoll && poll" :class="embedded ? 'stack' : 'card stack'">
    <div>
      <strong>Location poll</strong>
      <div class="muted small">
        {{
          poll.options.length > 0
            ? "Vote for every place that works for you. Seated guests can suggest spots too."
            : "No spots yet — add an option below or let seated guests pitch ideas."
        }}
      </div>
    </div>

    <ul v-if="poll.options.length > 0" class="roster-list">
      <li v-for="opt in poll.options" :key="opt.option" class="roster-item poll-option">
        <div class="poll-option-main">
          <span class="poll-option-label"><strong>{{ opt.label }}</strong></span>
          <span class="poll-option-controls">
            <span class="badge">{{ formatVotes(opt.voteCount) }}</span>
            <button
              type="button"
              :class="['poll-vote-btn', { selected: opt.voted }]"
              :aria-pressed="opt.voted"
              :disabled="busy"
              @click="toggleVote(opt.option)"
            >
              {{ opt.voted ? "✓ Voted" : "Vote" }}
            </button>
          </span>
        </div>
        <div v-if="poll.hosting && confirmingVenueOption === opt.option" class="poll-option-actions">
          <span class="small muted">Set {{ opt.label }} as the venue? This closes the poll and cannot be undone.</span>
          <button
            type="button"
            class="link-btn small"
            :disabled="busy"
            @click="confirmVenue(opt.option)"
          >
            Confirm venue
          </button>
          <button
            type="button"
            class="link-btn small muted"
            :disabled="busy"
            @click="confirmingVenueOption = null"
          >
            Cancel
          </button>
        </div>
        <div v-else-if="poll.hosting || opt.canRemove" class="poll-option-actions">
          <button
            v-if="poll.hosting"
            type="button"
            class="link-btn small"
            :disabled="busy"
            @click="confirmingVenueOption = opt.option"
          >
            Set as venue
          </button>
          <button
            v-if="opt.canRemove"
            type="button"
            class="link-btn danger small"
            :disabled="busy"
            @click="emit('remove', opt.option)"
          >
            Remove
          </button>
        </div>
      </li>
    </ul>

    <form class="row" @submit.prevent="submitAdd">
      <input
        v-model="newLabel"
        class="input"
        maxlength="100"
        :disabled="busy"
        placeholder="Suggest a spot (e.g. Flour Bakery)"
        aria-label="Suggest a dining location"
      />
      <button type="submit" class="btn btn-small" :disabled="busy">Add</button>
    </form>

    <template v-if="gathering">
      <div class="poll-discover stack">
        <button
          v-if="diners?.length"
          type="button"
          class="discover-group-btn"
          :disabled="searching"
          @click="suggestForGroup"
        >
          <span class="discover-group-icon" aria-hidden="true">✦</span>
          <span class="discover-group-text">
            <strong>{{ searching ? "Finding spots…" : "Suggest spots that fit everyone" }}</strong>
            <span class="muted small">AI picks matched to everyone's dietary needs, budget &amp; cuisines</span>
          </span>
        </button>

        <div class="row find-row">
          <button type="button" class="btn btn-small" :disabled="searching" @click="searchNearby">
            {{ searching ? "Searching…" : newLabel.trim() ? `Search “${newLabel.trim()}” nearby` : "Browse nearby restaurants" }}
          </button>
          <RouterLink v-if="editProfileTo" :to="editProfileTo" class="link-btn small action-link">
            Edit dining profile
          </RouterLink>
        </div>
      </div>

      <p v-if="usedQueries.length && modelPicked" class="muted small">
        Picked by AI from everyone's dining profiles, after searching for {{ usedQueries.join(", ") }}. Click any address to check the map before you vote.
      </p>
      <p v-else-if="usedQueries.length" class="muted small">Based on everyone's profiles, searched for: {{ usedQueries.join(", ") }}</p>
      <p v-if="found && found.length === 0" class="muted small">
        {{ searchFailed ? "The search didn't go through. Try again in a moment, or type a spot in and add it." : "Nothing found nearby. You can still type a spot in and add it." }}
      </p>
      <ul v-else-if="found" class="list">
        <li v-for="venue in found" :key="venue.id" class="row">
          <span>
            <strong>{{ venue.name }}</strong>
            <span v-if="venue.reason" class="small found-reason">{{ venue.reason }}</span>
            <a
              v-if="venue.mapsUrl"
              :href="venue.mapsUrl"
              target="_blank"
              rel="noopener"
              class="muted small found-address found-address-link"
              title="Open in Google Maps"
            >
              {{ venue.address }} ↗
            </a>
            <span v-else class="muted small found-address">{{ venue.address }}</span>
          </span>
          <span v-if="inPoll(venue.name)" class="muted small">In the poll</span>
          <button v-else type="button" class="btn btn-small" :disabled="busy" @click="addFound(venue.name)">Add</button>
        </li>
      </ul>
    </template>

    <p v-if="error" class="error small" role="alert">{{ error }}</p>
  </section>
</template>
