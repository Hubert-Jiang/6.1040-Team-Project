<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { formatTypedTime, parseTypedTime } from "../time-input.ts";

// a date picker next to a time box that is typed into, with a click-to-pick list of times as the alternative.
// the value is the same "YYYY-MM-DDTHH:MM" string a datetime-local input gives, or "" while the date is missing
const props = defineProps<{ modelValue: string; autofocus?: boolean; label?: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();

// every half hour of the day, for the pick list
const TIME_CHOICES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

const datePart = computed(() => props.modelValue.slice(0, 10));
const timePart = computed(() => props.modelValue.slice(11, 16));
const timeText = ref(timePart.value ? formatTypedTime(timePart.value) : "");
const timeError = ref(false);
const open = ref(false);
const timeEl = ref<HTMLInputElement | null>(null);
const listEl = ref<HTMLElement | null>(null);
const boxEl = ref<HTMLElement | null>(null);

// a change from outside, like a duration chip moving the end time, rewrites the box
watch(timePart, (time) => {
  timeText.value = time ? formatTypedTime(time) : "";
  setError(false);
});

function setError(bad: boolean) {
  timeError.value = bad;
  // the form this sits in will not submit while the typed time is unreadable
  timeEl.value?.setCustomValidity(bad ? "Enter a time like 6:30 pm or 18:30." : "");
}

function commit(date: string, time: string) {
  emit("update:modelValue", date && time ? `${date}T${time}` : "");
}

function onDate(event: Event) {
  commit((event.target as HTMLInputElement).value, timePart.value || "18:00");
}

/** Reads the typed text once the person is done with it, keeping the last good time and flagging the box when it is unreadable. */
function onTimeDone() {
  // with no am or pm typed, 8 to 11 stay on the side of noon the current time is on
  const parsed = parseTypedTime(timeText.value, !timePart.value || timePart.value >= "12:00");
  if (!parsed) {
    setError(true);
    return;
  }
  setError(false);
  timeText.value = formatTypedTime(parsed);
  if (datePart.value) commit(datePart.value, parsed);
}

function pick(time: string) {
  open.value = false;
  timeText.value = formatTypedTime(time);
  setError(false);
  if (datePart.value) commit(datePart.value, time);
}

async function toggleList() {
  open.value = !open.value;
  if (!open.value) return;
  // the toggle never takes focus, so a date picker left open elsewhere is closed by hand
  if (document.activeElement !== timeEl.value) (document.activeElement as HTMLElement | null)?.blur();
  await nextTick();
  // start the list at the current time instead of midnight
  const near = timePart.value ? `${timePart.value.slice(0, 2)}:${timePart.value.slice(3) >= "30" ? "30" : "00"}` : "18:00";
  listEl.value?.querySelector<HTMLElement>(`[data-time="${near}"]`)?.scrollIntoView({ block: "center" });
}

function focus() {
  timeEl.value?.focus();
  timeEl.value?.select();
}

// a press anywhere outside the time box closes its list, so only one popup is ever open
function closeOnOutsidePress(event: Event) {
  if (!boxEl.value?.contains(event.target as Node)) open.value = false;
}

defineExpose({ focus });
onMounted(() => {
  document.addEventListener("pointerdown", closeOnOutsidePress);
  if (props.autofocus) focus();
});
onBeforeUnmount(() => document.removeEventListener("pointerdown", closeOnOutsidePress));
</script>

<template>
  <div class="datetime-field">
    <input type="date" :value="datePart" required :aria-label="label ? `${label} date` : 'Date'" @change="onDate" />
    <div ref="boxEl" class="time-box">
      <input
        ref="timeEl"
        v-model="timeText"
        type="text"
        required
        autocomplete="off"
        placeholder="e.g. 6:30 pm"
        :aria-label="label ? `${label} time` : 'Time'"
        :aria-invalid="timeError"
        @focus="timeEl?.select()"
        @input="open = false"
        @change="onTimeDone"
        @keydown.escape="open = false"
        @blur="open = false"
      />
      <!-- mousedown is held back so clicking the list never blurs the box first -->
      <button type="button" class="time-toggle" aria-label="Pick a time from a list" tabindex="-1" @mousedown.prevent @click="toggleList">▾</button>
      <ul v-if="open" ref="listEl" class="time-options" @mousedown.prevent>
        <li v-for="time in TIME_CHOICES" :key="time">
          <button type="button" tabindex="-1" :data-time="time" :class="{ selected: time === timePart }" @click="pick(time)">
            {{ formatTypedTime(time) }}
          </button>
        </li>
      </ul>
    </div>
    <span v-if="timeError" class="error small" role="alert">Enter a time like 6:30 pm or 18:30.</span>
    <span v-else class="muted small">Type a time, or pick one from the list.</span>
  </div>
</template>
