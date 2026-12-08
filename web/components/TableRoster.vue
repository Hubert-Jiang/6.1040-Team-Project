<script lang="ts">
export const DIETARY_OPTIONS = [
  { value: "VEGETARIAN", label: "Vegetarian" },
  { value: "VEGAN", label: "Vegan" },
  { value: "HALAL", label: "Halal" },
  { value: "KOSHER", label: "Kosher" },
  { value: "GLUTEN_FREE", label: "Gluten-free" },
  { value: "DAIRY_FREE", label: "Dairy-free" },
  { value: "NUT_FREE", label: "Nut-free" },
  { value: "SHELLFISH_FREE", label: "Shellfish-free" },
] as const;

export const BUDGET_OPTIONS = [
  { value: "FREE", label: "Free" },
  { value: "BUDGET", label: "Budget ($)" },
  { value: "MODERATE", label: "Moderate ($$)" },
  { value: "UPSCALE", label: "Upscale ($$$)" },
] as const;

export type DietaryRestriction = (typeof DIETARY_OPTIONS)[number]["value"];
export type BudgetPreference = (typeof BUDGET_OPTIONS)[number]["value"];

export interface RosterParticipant {
  user: string;
  displayName: string;
  // the guest's verified email, which only the host receives
  email?: string | null;
  preferredName?: string | null;
  dietaryRestrictions?: readonly string[] | null;
  budgetPreferences?: readonly string[] | null;
  walkPreferenceMinutes?: number | null;
  cuisinePreferences?: readonly string[] | null;
  notes?: string | null;
  // free-text allergies, shown as their own tag so they stand apart from preferences
  allergies?: string | null;
}

export interface TableRosterData {
  host: RosterParticipant;
  seated: readonly RosterParticipant[];
}

const DIETARY_LABELS: Record<string, string> = Object.fromEntries(
  DIETARY_OPTIONS.map((option) => [option.value, option.label]),
);

const BUDGET_LABELS: Record<string, string> = Object.fromEntries(
  BUDGET_OPTIONS.map((option) => [option.value, option.label]),
);
</script>

<script setup lang="ts">
import { computed, ref } from "vue";

const props = defineProps<{
  roster: TableRosterData | null;
  loading?: boolean;
  error?: string;
  editProfileTo?: string;
  embedded?: boolean;
  // shows the host a Remove action next to each seated guest
  canRemove?: boolean;
  busy?: boolean;
}>();

const emit = defineEmits<{ remove: [user: string] }>();

// the guest whose removal is waiting on a second click, so one stray click never frees a seat
const confirmingRemove = ref<string | null>(null);

function confirmRemove(user: string) {
  confirmingRemove.value = null;
  emit("remove", user);
}

const entries = computed(() => {
  if (!props.roster) return [];
  return [
    { ...props.roster.host, role: "Host" as const },
    ...props.roster.seated.map((guest) => ({ ...guest, role: "Seated" as const })),
  ];
});

function formatDietary(code: string): string {
  return DIETARY_LABELS[code] ?? code;
}

function formatBudget(code: string): string {
  return BUDGET_LABELS[code] ?? code;
}

function hasTags(participant: RosterParticipant): boolean {
  return Boolean(
    participant.allergies ||
      (participant.dietaryRestrictions && participant.dietaryRestrictions.length > 0) ||
      (participant.budgetPreferences && participant.budgetPreferences.length > 0) ||
      participant.walkPreferenceMinutes != null ||
      (participant.cuisinePreferences && participant.cuisinePreferences.length > 0),
  );
}

function hasPreferences(participant: RosterParticipant): boolean {
  return hasTags(participant) || Boolean(participant.notes && participant.notes.trim().length > 0);
}
</script>

<template>
  <section :class="embedded ? 'stack' : 'card stack'">
    <div class="row">
      <strong>Who's at this table</strong>
      <RouterLink v-if="editProfileTo" :to="editProfileTo" class="link-btn small">Edit profile</RouterLink>
    </div>

    <p v-if="loading && !roster" class="muted">Loading tablemates…</p>
    <p v-else-if="error && !roster" class="error" role="alert">{{ error }}</p>

    <template v-else-if="roster && roster.seated.length === 0">
      <p class="muted small">
        Host: <strong>{{ roster.host.displayName }}</strong> · Just you so far — guests' dining profiles appear here once seated.
      </p>
      <div v-if="hasTags(roster.host)" class="pref-tags">
        <span v-if="roster.host.allergies" class="pref-tag allergy-tag">Allergy: {{ roster.host.allergies }}</span>
        <span v-for="diet in roster.host.dietaryRestrictions ?? []" :key="`d-${diet}`" class="pref-tag">
          {{ formatDietary(diet) }}
        </span>
        <span v-for="budget in roster.host.budgetPreferences ?? []" :key="`b-${budget}`" class="pref-tag">
          {{ formatBudget(budget) }}
        </span>
        <span v-if="roster.host.walkPreferenceMinutes != null" class="pref-tag">
          Up to {{ roster.host.walkPreferenceMinutes }} min travel
        </span>
        <span v-for="cuisine in roster.host.cuisinePreferences ?? []" :key="`c-${cuisine}`" class="pref-tag">
          {{ cuisine }}
        </span>
      </div>
      <p v-if="roster.host.notes" class="muted small roster-notes">{{ roster.host.notes }}</p>
      <p v-if="error" class="error small" role="alert">{{ error }}</p>
    </template>

    <template v-else-if="roster">
      <ul class="roster-list">
        <li v-for="entry in entries" :key="`${entry.role}-${entry.user}`" class="roster-item">
          <div class="row">
            <span>
              <strong>{{ entry.displayName }}</strong>
              <span v-if="entry.email" class="muted small"> · {{ entry.email }}</span>
            </span>
            <span :class="['badge', `badge-${entry.role.toLowerCase()}`]">{{ entry.role }}</span>
          </div>

          <template v-if="hasPreferences(entry)">
            <div v-if="hasTags(entry)" class="pref-tags">
              <span v-if="entry.allergies" class="pref-tag allergy-tag">Allergy: {{ entry.allergies }}</span>
              <span v-for="diet in entry.dietaryRestrictions ?? []" :key="`d-${diet}`" class="pref-tag">
                {{ formatDietary(diet) }}
              </span>
              <span v-for="budget in entry.budgetPreferences ?? []" :key="`b-${budget}`" class="pref-tag">
                {{ formatBudget(budget) }}
              </span>
              <span v-if="entry.walkPreferenceMinutes != null" class="pref-tag">
                Up to {{ entry.walkPreferenceMinutes }} min travel
              </span>
              <span v-for="cuisine in entry.cuisinePreferences ?? []" :key="`c-${cuisine}`" class="pref-tag">
                {{ cuisine }}
              </span>
            </div>
            <p v-if="entry.notes" class="muted small roster-notes">{{ entry.notes }}</p>
          </template>
          <div v-else class="muted small">No preferences added yet</div>

          <template v-if="canRemove && entry.role === 'Seated'">
            <div v-if="confirmingRemove === entry.user" class="poll-option-actions">
              <span class="small muted">Remove {{ entry.displayName }}? Their seat goes to the next person waiting.</span>
              <button type="button" class="link-btn small" :disabled="busy" @click="confirmRemove(entry.user)">Remove guest</button>
              <button type="button" class="link-btn small muted" :disabled="busy" @click="confirmingRemove = null">Keep</button>
            </div>
            <div v-else class="poll-option-actions">
              <button type="button" class="link-btn small muted" :disabled="busy" @click="confirmingRemove = entry.user">Remove</button>
            </div>
          </template>
        </li>
      </ul>
      <p v-if="error" class="error small" role="alert">{{ error }}</p>
    </template>
  </section>
</template>
