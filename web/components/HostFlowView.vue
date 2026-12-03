<script lang="ts">
export const HOST_DRAFT_KEY = "seat.hostDraft";
export const MAX_SEED_OPTIONS = 5;

export type DurationPreset = "60" | "90" | "120" | "custom";
export type CutoffPreset = "2h" | "4h" | "1d" | "custom";
export type VenueKind = "restaurant" | "dining-hall";

export interface HostFlowDraft {
  step: number;
  title: string;
  area: string;
  startTime: string;
  endTime: string;
  durationPreset: DurationPreset;
  cutoffPreset: CutoffPreset;
  cutoffTime: string;
  seatsInput: number;
  hasVenue: boolean;
  confirmedVenue: string;
  // a dining hall venue is one of DINING_HALLS, and comes with who pays the swipe
  venueKind: VenueKind;
  swipes: "" | "HOST_SWIPES" | "BRING_OWN";
  seedOptions: string[];
  details: string;
  linkLabel: string;
}

export function computeGuestCapacity(seatsInput: number, includeSelf = true): number {
  return includeSelf ? seatsInput - 1 : seatsInput;
}

export function hasDraftContent(draft: Partial<HostFlowDraft> | null | undefined): boolean {
  if (!draft || typeof draft !== "object") return false;
  if (typeof draft.step === "number" && draft.step > 0) return true;
  if (typeof draft.title === "string" && draft.title.trim().length > 0) return true;
  if (typeof draft.area === "string" && draft.area.trim().length > 0) return true;
  if (draft.hasVenue === true) return true;
  if (typeof draft.confirmedVenue === "string" && draft.confirmedVenue.trim().length > 0) return true;
  if (Array.isArray(draft.seedOptions) && draft.seedOptions.length > 0) return true;
  if (typeof draft.details === "string" && draft.details.trim().length > 0) return true;
  if (typeof draft.linkLabel === "string" && draft.linkLabel.trim().length > 0) return true;
  return false;
}

export function hasSavedHostDraft(storage?: Pick<Storage, "getItem"> | null): boolean {
  try {
    const target = storage === undefined ? (typeof window !== "undefined" ? window.sessionStorage : null) : storage;
    if (!target) return false;
    const raw = target.getItem(HOST_DRAFT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<HostFlowDraft>;
    return hasDraftContent(parsed);
  } catch {
    return false;
  }
}

export function clearSavedHostDraft(storage?: Pick<Storage, "removeItem"> | null): void {
  try {
    const target = storage === undefined ? (typeof window !== "undefined" ? window.sessionStorage : null) : storage;
    target?.removeItem(HOST_DRAFT_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}
</script>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { authState, client, getStoredSession, setStoredSession } from "../auth-client.ts";
import { DINING_HALLS, DINING_HOURS_URL, DINING_INFO_URL, SWIPE_LABELS, diningHallNamed } from "../dining-halls.ts";

const AREA_CHIPS = ["On campus", "Central Square", "Kendall Square"] as const;
const DURATION_CHIPS: readonly { key: DurationPreset; label: string; minutes: number | null }[] = [
  { key: "60", label: "1 hr", minutes: 60 },
  { key: "90", label: "1.5 hrs", minutes: 90 },
  { key: "120", label: "2 hrs", minutes: 120 },
  { key: "custom", label: "Custom", minutes: null },
];
const CUTOFF_CHIPS: readonly { key: CutoffPreset; label: string; hoursBefore: number | null }[] = [
  { key: "2h", label: "2h before", hoursBefore: 2 },
  { key: "4h", label: "4h before", hoursBefore: 4 },
  { key: "1d", label: "1 day before", hoursBefore: 24 },
  { key: "custom", label: "Custom", hoursBefore: null },
];

const route = useRoute();
const router = useRouter();
const busy = ref(false);
const errorMessage = ref("");
const addingSeed = ref(false);
const newSeedOption = ref("");
const seedInputEl = ref<HTMLInputElement | null>(null);
const cutoffInputEl = ref<HTMLInputElement | null>(null);
const venueInputEl = ref<HTMLInputElement | null>(null);

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function parseLocalInput(raw: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const date = new Date(year, month, day, hour, minute, 0, 0);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  ) {
    return null;
  }
  return date;
}

function computeDefaultSchedule(now = new Date()): {
  startTime: string;
  endTime: string;
  durationPreset: DurationPreset;
  cutoffPreset: CutoffPreset;
  cutoffTime: string;
} {
  const minStartMs = now.getTime() + 5 * 3_600_000;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 30, 0, 0);
  while (start.getTime() < minStartMs) {
    start.setDate(start.getDate() + 1);
  }
  const end = new Date(start.getTime() + 90 * 60_000);
  const cutoff = new Date(start.getTime() - 4 * 3_600_000);
  return {
    startTime: toLocalInput(start),
    endTime: toLocalInput(end),
    durationPreset: "90",
    cutoffPreset: "4h",
    cutoffTime: toLocalInput(cutoff),
  };
}

function createEmptyDraft(): HostFlowDraft {
  return {
    step: 0,
    title: "",
    area: "",
    startTime: "",
    endTime: "",
    durationPreset: "90",
    cutoffPreset: "4h",
    cutoffTime: "",
    seatsInput: 4,
    hasVenue: false,
    confirmedVenue: "",
    venueKind: "restaurant",
    swipes: "",
    seedOptions: [],
    details: "",
    linkLabel: "",
  };
}

function loadDraft(): HostFlowDraft {
  const base = createEmptyDraft();
  try {
    const raw = window.sessionStorage.getItem(HOST_DRAFT_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<HostFlowDraft>;
    if (!parsed || typeof parsed !== "object") return base;
    const step = typeof parsed.step === "number" && Number.isInteger(parsed.step) ? Math.min(4, Math.max(0, parsed.step)) : 0;
    const seatsInput =
      typeof parsed.seatsInput === "number" && Number.isInteger(parsed.seatsInput)
        ? Math.min(51, Math.max(2, parsed.seatsInput))
        : 4;
    const durationPreset: DurationPreset =
      parsed.durationPreset === "60" || parsed.durationPreset === "90" || parsed.durationPreset === "120" || parsed.durationPreset === "custom"
        ? parsed.durationPreset
        : "90";
    const cutoffPreset: CutoffPreset =
      parsed.cutoffPreset === "2h" || parsed.cutoffPreset === "4h" || parsed.cutoffPreset === "1d" || parsed.cutoffPreset === "custom"
        ? parsed.cutoffPreset
        : "4h";
    const seedOptions = Array.isArray(parsed.seedOptions)
      ? parsed.seedOptions
          .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 100))
          .slice(0, MAX_SEED_OPTIONS)
      : [];

    const loaded: HostFlowDraft = {
      step,
      title: typeof parsed.title === "string" ? parsed.title.slice(0, 100) : "",
      area: typeof parsed.area === "string" ? parsed.area.slice(0, 100) : "",
      startTime: typeof parsed.startTime === "string" && parseLocalInput(parsed.startTime) ? parsed.startTime : "",
      endTime: typeof parsed.endTime === "string" && parseLocalInput(parsed.endTime) ? parsed.endTime : "",
      durationPreset,
      cutoffPreset,
      cutoffTime: typeof parsed.cutoffTime === "string" && parseLocalInput(parsed.cutoffTime) ? parsed.cutoffTime : "",
      seatsInput,
      hasVenue: typeof parsed.hasVenue === "boolean" ? parsed.hasVenue : false,
      confirmedVenue: typeof parsed.confirmedVenue === "string" ? parsed.confirmedVenue.slice(0, 100) : "",
      venueKind: parsed.venueKind === "dining-hall" ? "dining-hall" : "restaurant",
      swipes: parsed.swipes === "HOST_SWIPES" || parsed.swipes === "BRING_OWN" ? parsed.swipes : "",
      seedOptions,
      details: typeof parsed.details === "string" ? parsed.details.slice(0, 300) : "",
      linkLabel: typeof parsed.linkLabel === "string" ? parsed.linkLabel.slice(0, 80) : "",
    };

    if (loaded.step >= 1 && (!loaded.startTime || !loaded.endTime || !loaded.cutoffTime)) {
      Object.assign(loaded, computeDefaultSchedule());
    }
    return loaded;
  } catch {
    return base;
  }
}

const draft = reactive<HostFlowDraft>(loadDraft());

function persistDraft() {
  try {
    if (!hasDraftContent(draft)) {
      window.sessionStorage.removeItem(HOST_DRAFT_KEY);
      return;
    }
    window.sessionStorage.setItem(HOST_DRAFT_KEY, JSON.stringify({ ...draft, seedOptions: [...draft.seedOptions] }));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

watch(
  () => ({ ...draft, seedOptions: [...draft.seedOptions] }),
  () => {
    persistDraft();
  },
  { deep: true },
);

const canStartOver = computed(() => hasDraftContent(draft));

function ensureScheduleDefaults() {
  if (!draft.startTime || !parseLocalInput(draft.startTime) || !draft.endTime || !parseLocalInput(draft.endTime) || !draft.cutoffTime || !parseLocalInput(draft.cutoffTime)) {
    const defaults = computeDefaultSchedule();
    draft.startTime = defaults.startTime;
    draft.endTime = defaults.endTime;
    draft.durationPreset = defaults.durationPreset;
    draft.cutoffPreset = defaults.cutoffPreset;
    draft.cutoffTime = defaults.cutoffTime;
  }
}

function durationMinutesForPreset(preset: DurationPreset): number | null {
  if (preset === "60") return 60;
  if (preset === "90") return 90;
  if (preset === "120") return 120;
  return null;
}

function cutoffHoursForPreset(preset: CutoffPreset): number | null {
  if (preset === "2h") return 2;
  if (preset === "4h") return 4;
  if (preset === "1d") return 24;
  return null;
}

function syncCutoffToStart(start: Date) {
  const nowMs = Date.now();
  const hours = cutoffHoursForPreset(draft.cutoffPreset);
  if (hours !== null) {
    const candidate = new Date(start.getTime() - hours * 3_600_000);
    if (candidate.getTime() > nowMs && candidate.getTime() <= start.getTime()) {
      draft.cutoffTime = toLocalInput(candidate);
      return;
    }
  } else {
    const current = parseLocalInput(draft.cutoffTime);
    if (current && current.getTime() > nowMs && current.getTime() <= start.getTime()) {
      return;
    }
  }

  for (const fallback of [
    { key: "4h" as const, hours: 4 },
    { key: "2h" as const, hours: 2 },
  ]) {
    const candidate = new Date(start.getTime() - fallback.hours * 3_600_000);
    if (candidate.getTime() > nowMs && candidate.getTime() <= start.getTime()) {
      draft.cutoffPreset = fallback.key;
      draft.cutoffTime = toLocalInput(candidate);
      return;
    }
  }

  draft.cutoffPreset = "custom";
  const midpoint = new Date(Math.min(start.getTime(), Math.max(nowMs + 15 * 60_000, Math.floor((nowMs + start.getTime()) / 2))));
  draft.cutoffTime = toLocalInput(midpoint);
}

function onStartChange(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  draft.startTime = value;
  errorMessage.value = "";
  const start = parseLocalInput(value);
  if (!start) return;

  const mins = durationMinutesForPreset(draft.durationPreset);
  if (mins !== null) {
    draft.endTime = toLocalInput(new Date(start.getTime() + mins * 60_000));
  } else {
    const currentEnd = parseLocalInput(draft.endTime);
    if (!currentEnd || currentEnd.getTime() <= start.getTime()) {
      draft.endTime = toLocalInput(new Date(start.getTime() + 90 * 60_000));
    }
  }
  syncCutoffToStart(start);
}

function onEndChange(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  draft.endTime = value;
  errorMessage.value = "";
  const start = parseLocalInput(draft.startTime);
  const end = parseLocalInput(value);
  if (start && end && end.getTime() > start.getTime()) {
    const diffMins = Math.round((end.getTime() - start.getTime()) / 60_000);
    if (diffMins === 60) draft.durationPreset = "60";
    else if (diffMins === 90) draft.durationPreset = "90";
    else if (diffMins === 120) draft.durationPreset = "120";
    else draft.durationPreset = "custom";
  } else {
    draft.durationPreset = "custom";
  }
}

function selectDurationPreset(preset: DurationPreset) {
  errorMessage.value = "";
  draft.durationPreset = preset;
  const mins = durationMinutesForPreset(preset);
  const start = parseLocalInput(draft.startTime);
  if (mins !== null && start) {
    draft.endTime = toLocalInput(new Date(start.getTime() + mins * 60_000));
  }
}

function isCutoffPresetAvailable(hoursBefore: number | null): boolean {
  if (hoursBefore === null) return true;
  const start = parseLocalInput(draft.startTime);
  if (!start) return true;
  return start.getTime() - hoursBefore * 3_600_000 > Date.now();
}

async function selectCutoffPreset(preset: CutoffPreset) {
  errorMessage.value = "";
  draft.cutoffPreset = preset;
  const hours = cutoffHoursForPreset(preset);
  const start = parseLocalInput(draft.startTime);
  if (hours !== null && start) {
    draft.cutoffTime = toLocalInput(new Date(start.getTime() - hours * 3_600_000));
  } else if (preset === "custom") {
    await nextTick();
    cutoffInputEl.value?.focus();
  }
}

function onCutoffChange(event: Event) {
  draft.cutoffTime = (event.target as HTMLInputElement).value;
  draft.cutoffPreset = "custom";
  errorMessage.value = "";
}

// Step 2: Total party size (including host)
const clampedTotalSeats = computed(() => {
  const raw = Number(draft.seatsInput);
  if (!Number.isFinite(raw)) return 4;
  return Math.min(51, Math.max(2, Math.round(raw)));
});
const clampedGuestCapacity = computed(() => clampedTotalSeats.value - 1);

function stepSeats(delta: number) {
  errorMessage.value = "";
  const current = Number.isFinite(Number(draft.seatsInput)) ? Math.round(Number(draft.seatsInput)) : 4;
  draft.seatsInput = Math.min(51, Math.max(2, current + delta));
}

// Step 3: Venue vs Poll + Seed options
async function selectHasVenue(next: boolean) {
  errorMessage.value = "";
  draft.hasVenue = next;
  if (next) {
    addingSeed.value = false;
    newSeedOption.value = "";
    await nextTick();
    venueInputEl.value?.focus();
  }
}

async function selectVenueKind(kind: VenueKind) {
  errorMessage.value = "";
  if (draft.venueKind === kind) return;
  draft.venueKind = kind;
  // a typed restaurant name is not a hall, and a picked hall should not linger as a restaurant name
  draft.confirmedVenue = "";
  draft.swipes = "";
  if (kind === "restaurant") {
    await nextTick();
    venueInputEl.value?.focus();
  }
}

/** A short line naming the venue, with who pays the swipe for a dining hall. */
const venueSummary = computed(() => {
  const venue = draft.confirmedVenue.trim();
  if (draft.venueKind === "dining-hall" && draft.swipes) return `${venue} · ${SWIPE_LABELS[draft.swipes].short}`;
  return venue;
});

async function startSeedInput() {
  if (draft.seedOptions.length >= MAX_SEED_OPTIONS) return;
  errorMessage.value = "";
  addingSeed.value = true;
  await nextTick();
  seedInputEl.value?.focus();
}

function cancelSeedInput() {
  newSeedOption.value = "";
  addingSeed.value = false;
}

function commitSeedOption(): boolean {
  const trimmed = newSeedOption.value.trim();
  if (!trimmed) {
    newSeedOption.value = "";
    addingSeed.value = false;
    return true;
  }
  if (trimmed.length > 100) {
    errorMessage.value = "Each starting option must be 100 characters or fewer.";
    return false;
  }
  if (draft.seedOptions.length >= MAX_SEED_OPTIONS) {
    errorMessage.value = "You can seed up to 5 starting options here.";
    return false;
  }
  const exists = draft.seedOptions.some((opt) => opt.toLowerCase() === trimmed.toLowerCase());
  if (!exists) {
    draft.seedOptions.push(trimmed);
  }
  errorMessage.value = "";
  newSeedOption.value = "";
  addingSeed.value = false;
  return true;
}

function removeSeedOption(index: number) {
  draft.seedOptions.splice(index, 1);
}

// Concise formatting helpers
function formatWindow(startRaw: string, endRaw: string): string {
  const start = parseLocalInput(startRaw);
  const end = parseLocalInput(endRaw);
  if (!start || !end) return "";
  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();
  const startTimeStr = start.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const endTimeStr = end.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (sameDay) {
    const dayStr = start.toLocaleDateString([], { month: "short", day: "numeric" });
    return `${dayStr} · ${startTimeStr} – ${endTimeStr}`;
  }
  const startDay = start.toLocaleDateString([], { month: "short", day: "numeric" });
  const endDay = end.toLocaleDateString([], { month: "short", day: "numeric" });
  return `${startDay}, ${startTimeStr} – ${endDay}, ${endTimeStr}`;
}

function formatPoint(raw: string): string {
  const date = parseLocalInput(raw);
  if (!date) return "";
  const dayStr = date.toLocaleDateString([], { month: "short", day: "numeric" });
  const timeStr = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `${dayStr}, ${timeStr}`;
}

const formattedCutoffPreview = computed(() => formatPoint(draft.cutoffTime));
const formattedScheduleReview = computed(() => formatWindow(draft.startTime, draft.endTime));

// Summary chips for completed prior steps
const summaryChips = computed(() => {
  const chips: { step: number; label: string }[] = [];
  if (draft.step > 0 && draft.title.trim() && draft.area.trim()) {
    chips.push({ step: 0, label: `${draft.title.trim()} · ${draft.area.trim()}` });
  }
  if (draft.step > 1 && draft.startTime) {
    const formatted = formatPoint(draft.startTime);
    if (formatted) chips.push({ step: 1, label: formatted });
  }
  if (draft.step > 2) {
    chips.push({ step: 2, label: `Table of ${clampedTotalSeats.value}` });
  }
  if (draft.step > 3) {
    if (draft.hasVenue && draft.confirmedVenue.trim()) {
      chips.push({ step: 3, label: venueSummary.value });
    } else if (draft.seedOptions.length > 0) {
      chips.push({ step: 3, label: `Group poll (${draft.seedOptions.length})` });
    } else {
      chips.push({ step: 3, label: "Group poll" });
    }
  }
  return chips;
});

function validateStep(step: number): string | null {
  if (step === 0) {
    const title = draft.title.trim();
    const area = draft.area.trim();
    if (!title || title.length > 100) return "Enter an event name up to 100 characters.";
    if (!area || area.length > 100) return "Enter a general area up to 100 characters.";
    return null;
  }
  if (step === 1) {
    const start = parseLocalInput(draft.startTime);
    const end = parseLocalInput(draft.endTime);
    const cutoff = parseLocalInput(draft.cutoffTime);
    if (!start || !end || !cutoff) return "Choose valid start, end, and RSVP cutoff times.";
    const nowMs = Date.now();
    if (cutoff.getTime() <= nowMs) return "RSVP cutoff must be in the future.";
    if (start.getTime() <= nowMs) return "Event start time must be in the future.";
    if (cutoff.getTime() > start.getTime()) return "RSVP cutoff must be on or before the event start time.";
    if (end.getTime() <= start.getTime()) return "Event end time must be after the start time.";
    return null;
  }
  if (step === 2) {
    const seatsNum = Number(draft.seatsInput);
    const cap = computeGuestCapacity(seatsNum);
    if (!Number.isInteger(seatsNum) || !Number.isInteger(cap) || cap < 1 || cap > 50) {
      return "Total party size must be a whole number from 2 to 51.";
    }
    return null;
  }
  if (step === 3) {
    if (draft.hasVenue && draft.venueKind === "dining-hall") {
      if (!diningHallNamed(draft.confirmedVenue)) return "Pick a dining hall.";
      if (!draft.swipes) return "Choose whether you'll swipe guests in or they bring their own swipe.";
    } else if (draft.hasVenue) {
      const venue = draft.confirmedVenue.trim();
      if (!venue || venue.length > 100) return "Enter a venue name up to 100 characters.";
    } else if (addingSeed.value && !commitSeedOption()) {
      return errorMessage.value || "Each starting option must be 100 characters or fewer.";
    }
    return null;
  }
  if (step === 4) {
    if (draft.details.trim().length > 300) return "Additional details must be 300 characters or fewer.";
    if (draft.linkLabel.trim().length > 80) return "Invite link label must be 80 characters or fewer.";
    return null;
  }
  return null;
}

function advanceStep() {
  const err = validateStep(draft.step);
  if (err) {
    errorMessage.value = err;
    return;
  }
  errorMessage.value = "";
  if (draft.step === 0) {
    ensureScheduleDefaults();
  }
  if (draft.step < 4) {
    draft.step += 1;
  }
}

async function goBack() {
  errorMessage.value = "";
  if (draft.step > 0) {
    draft.step -= 1;
    return;
  }
  await router.push("/");
}

function jumpToStep(targetStep: number) {
  if (busy.value) return;
  if (targetStep >= 0 && targetStep < draft.step) {
    errorMessage.value = "";
    draft.step = targetStep;
  }
}

function startOver() {
  if (busy.value) return;
  clearSavedHostDraft();
  Object.assign(draft, createEmptyDraft());
  addingSeed.value = false;
  newSeedOption.value = "";
  errorMessage.value = "";
}

const refusalMessages: Record<string, string> = {
  INVALID_REQUEST:
    "Check your entries: title, area, and venue must be up to 100 characters, details up to 300 characters, link label up to 80 characters, guest spots from 1 to 50, and RSVPs must close in the future before the event starts and ends.",
  INVALID_CAPACITY: "Guest spots must be a whole number from 1 to 50.",
  CONFLICT: "You already have 3 active tables — book or cancel one before hosting another.",
  FORBIDDEN: "You can only restrict a table to your own account's email domain.",
  UNAUTHORIZED: "Your session ended. Sign in again.",
};

const transportMessages: Record<string, string> = {
  NETWORK_ERROR: "Could not reach the server. Please try again.",
  TIMEOUT: "The request timed out. Please try again.",
  ABORTED: "The request was cancelled.",
  INVALID_RESPONSE: "Received an unexpected response from the server.",
};

async function handleUnauthorized() {
  setStoredSession(null);
  authState.user = null;
  authState.checked = true;
  await router.replace({ path: "/login", query: { redirect: route.fullPath } });
}

async function submitCreateTable() {
  if (busy.value) return;
  for (let s = 0; s <= 4; s += 1) {
    const err = validateStep(s);
    if (err) {
      draft.step = s;
      errorMessage.value = err;
      return;
    }
  }

  const start = parseLocalInput(draft.startTime);
  const end = parseLocalInput(draft.endTime);
  const cutoff = parseLocalInput(draft.cutoffTime);
  if (!start || !end || !cutoff) {
    draft.step = 1;
    errorMessage.value = "Choose valid start, end, and RSVP cutoff times.";
    return;
  }

  busy.value = true;
  errorMessage.value = "";
  try {
    const session = getStoredSession() ?? "";
    const capacity = computeGuestCapacity(Number(draft.seatsInput));
    const confirmedVenue = draft.hasVenue ? draft.confirmedVenue.trim() || undefined : undefined;
    const swipes = draft.hasVenue && draft.venueKind === "dining-hall" && draft.swipes ? draft.swipes : undefined;
    const details = draft.details.trim() || undefined;
    const linkLabel = draft.linkLabel.trim() || undefined;

    const result = await client.api.tables.create({
      session,
      title: draft.title.trim(),
      area: draft.area.trim(),
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      cutoffTime: cutoff.toISOString(),
      capacity,
      confirmedVenue,
      swipes,
      details,
      linkLabel,
    });

    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      errorMessage.value = refusalMessages[result.error] ?? transportMessages[result.error] ?? "Could not create the table.";
      return;
    }

    if (!draft.hasVenue && draft.seedOptions.length > 0) {
      const seen = new Set<string>();
      for (const rawOption of draft.seedOptions) {
        const label = rawOption.trim();
        if (!label) continue;
        const normalized = label.toLowerCase();
        if (seen.has(normalized)) continue;
        seen.add(normalized);
        try {
          await client.api.tables.poll.add({
            session,
            gathering: result.gathering,
            label,
          });
        } catch {
          // Ignore non-fatal seed errors so table navigation still succeeds
        }
      }
    }

    clearSavedHostDraft();
    await router.push({ path: `/tables/${result.gathering}`, query: { created: "1" } });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="shell stack">
    <section class="card stack">
      <div class="row">
        <button type="button" class="link-btn muted back" :disabled="busy" @click="goBack">← Back</button>
        <span class="muted small">Step {{ draft.step + 1 }} of 5</span>
      </div>

      <div class="step-pips" aria-hidden="true">
        <span v-for="n in 5" :key="n" :class="['step-pip', { done: n - 1 <= draft.step }]" />
      </div>

      <div v-if="summaryChips.length > 0" class="summary-chips" aria-label="Completed steps">
        <button
          v-for="chip in summaryChips"
          :key="chip.step"
          type="button"
          class="summary-chip"
          :title="`Edit step ${chip.step + 1}`"
          @click="jumpToStep(chip.step)"
        >
          {{ chip.label }}
        </button>
      </div>

      <!-- Step 0: What & where -->
      <form v-if="draft.step === 0" class="stack" @submit.prevent="advanceStep">
        <strong class="step-title">What are you hosting?</strong>

        <label class="field">
          <span>Event name</span>
          <input
            v-model="draft.title"
            type="text"
            required
            maxlength="100"
            placeholder="e.g. Friday ramen, Study break dinner"
          />
        </label>

        <div class="field">
          <label for="host-area-input">General area</label>
          <input
            id="host-area-input"
            v-model="draft.area"
            type="text"
            required
            maxlength="100"
            placeholder="e.g. Central Square, Kendall, Next House"
          />
          <div class="chip-group" aria-label="Suggested areas">
            <button
              v-for="place in AREA_CHIPS"
              :key="place"
              type="button"
              :class="['chip', { selected: draft.area.trim() === place }]"
              @click="draft.area = place"
            >
              {{ place }}
            </button>
          </div>
        </div>

        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
        <button type="submit" class="btn btn-primary">Continue</button>
      </form>

      <!-- Step 1: Event time & RSVP cutoff -->
      <form v-else-if="draft.step === 1" class="stack" @submit.prevent="advanceStep">
        <strong class="step-title">When is it?</strong>

        <label class="field">
          <span>Event starts</span>
          <input :value="draft.startTime" type="datetime-local" required @input="onStartChange" />
        </label>

        <div class="field">
          <span>Duration</span>
          <div class="chip-group" role="group" aria-label="Event duration">
            <button
              v-for="dur in DURATION_CHIPS"
              :key="dur.key"
              type="button"
              :class="['chip', { selected: draft.durationPreset === dur.key }]"
              @click="selectDurationPreset(dur.key)"
            >
              {{ dur.label }}
            </button>
          </div>
        </div>

        <label class="field">
          <span>Event ends</span>
          <input :value="draft.endTime" type="datetime-local" required @input="onEndChange" />
        </label>

        <div class="field">
          <div class="row">
            <span>Need RSVPs by</span>
            <span v-if="formattedCutoffPreview" class="muted small">{{ formattedCutoffPreview }}</span>
          </div>
          <div class="chip-group" role="group" aria-label="RSVP cutoff presets">
            <button
              v-for="preset in CUTOFF_CHIPS"
              :key="preset.key"
              type="button"
              :class="['chip', { selected: draft.cutoffPreset === preset.key }]"
              :disabled="!isCutoffPresetAvailable(preset.hoursBefore)"
              @click="selectCutoffPreset(preset.key)"
            >
              {{ preset.label }}
            </button>
          </div>
          <input
            v-if="draft.cutoffPreset === 'custom'"
            ref="cutoffInputEl"
            :value="draft.cutoffTime"
            type="datetime-local"
            required
            aria-label="Custom RSVP cutoff time"
            @input="onCutoffChange"
          />
        </div>

        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
        <button type="submit" class="btn btn-primary">Continue</button>
      </form>

      <!-- Step 2: Seats allotted -->
      <form v-else-if="draft.step === 2" class="stack" @submit.prevent="advanceStep">
        <strong class="step-title">How many seats?</strong>

        <div class="field">
          <span>Total party size (including you)</span>
          <div class="stepper">
            <button
              type="button"
              class="stepper-btn"
              aria-label="Decrease seats"
              :disabled="clampedTotalSeats <= 2"
              @click="stepSeats(-1)"
            >
              −
            </button>
            <input
              v-model.number="draft.seatsInput"
              type="number"
              class="stepper-input"
              min="2" max="51" step="1"
              required
            />
            <button
              type="button"
              class="stepper-btn"
              aria-label="Increase seats"
              :disabled="clampedTotalSeats >= 51"
              @click="stepSeats(1)"
            >
              +
            </button>
          </div>
        </div>

        <div class="seats">
          <div>
            <strong>Table of {{ clampedTotalSeats }} ({{ clampedGuestCapacity }} guest {{ clampedGuestCapacity === 1 ? "spot" : "spots" }} + you)</strong>
          </div>
          <div v-if="clampedGuestCapacity <= 20" class="pips" aria-hidden="true">
            <span class="pip taken" title="You (host)" />
            <span v-for="n in clampedGuestCapacity" :key="n" class="pip" />
          </div>
        </div>

        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
        <button type="submit" class="btn btn-primary">Continue</button>
      </form>

      <!-- Step 3: Venue in mind? -->
      <form v-else-if="draft.step === 3" class="stack" @submit.prevent="advanceStep">
        <strong class="step-title">Have a venue in mind?</strong>

        <div class="stack" role="radiogroup" aria-label="Venue choice">
          <div
            :class="['choice-card', { selected: !draft.hasVenue }]"
            role="radio"
            :aria-checked="!draft.hasVenue"
            tabindex="0"
            @click="selectHasVenue(false)"
            @keydown.space.self.prevent="selectHasVenue(false)"
            @keydown.enter.self.prevent="selectHasVenue(false)"
          >
            <strong>Not yet — decide together</strong>
            <span class="muted small">
              Seated guests can add options, vote, and get restaurant suggestions tailored to everyone's dining profiles.
            </span>

            <div v-if="!draft.hasVenue" class="stack choice-card-extra" @click.stop>
              <div class="chip-group">
                <span
                  v-for="(seed, idx) in draft.seedOptions"
                  :key="seed"
                  class="chip selected chip-tag"
                >
                  <span>{{ seed }}</span>
                  <button
                    type="button"
                    class="chip-remove"
                    :aria-label="`Remove ${seed}`"
                    @click="removeSeedOption(idx)"
                  >
                    ×
                  </button>
                </span>
                <button
                  v-if="!addingSeed && draft.seedOptions.length < MAX_SEED_OPTIONS"
                  type="button"
                  class="chip"
                  @click="startSeedInput"
                >
                  + Add a starting option
                </button>
              </div>

              <div v-if="addingSeed" class="cuisine-add-row">
                <input
                  ref="seedInputEl"
                  v-model="newSeedOption"
                  type="text"
                  maxlength="100"
                  placeholder="e.g. Flour Bakery, Saloniki"
                  aria-label="Starting poll option"
                  @keydown.enter.prevent="commitSeedOption"
                  @keydown.escape.prevent="cancelSeedInput"
                />
                <button type="button" class="btn btn-small" @click="commitSeedOption">Add</button>
                <button type="button" class="link-btn small muted" @click="cancelSeedInput">Cancel</button>
              </div>
            </div>
          </div>

          <div
            :class="['choice-card', { selected: draft.hasVenue }]"
            role="radio"
            :aria-checked="draft.hasVenue"
            tabindex="0"
            @click="selectHasVenue(true)"
            @keydown.space.self.prevent="selectHasVenue(true)"
            @keydown.enter.self.prevent="selectHasVenue(true)"
          >
            <strong>Yes, I have a spot</strong>
            <span class="muted small">Set the restaurant or dining hall now (skips the group poll).</span>

            <div v-if="draft.hasVenue" class="stack choice-card-extra" @click.stop>
              <div class="venue-kind" role="radiogroup" aria-label="Kind of venue">
                <button
                  type="button"
                  role="radio"
                  :aria-checked="draft.venueKind === 'restaurant'"
                  :class="['chip', { selected: draft.venueKind === 'restaurant' }]"
                  @click="selectVenueKind('restaurant')"
                >
                  Restaurant
                </button>
                <button
                  type="button"
                  role="radio"
                  :aria-checked="draft.venueKind === 'dining-hall'"
                  :class="['chip', { selected: draft.venueKind === 'dining-hall' }]"
                  @click="selectVenueKind('dining-hall')"
                >
                  Dining hall
                </button>
              </div>

              <input
                v-if="draft.venueKind === 'restaurant'"
                ref="venueInputEl"
                v-model="draft.confirmedVenue"
                type="text"
                required
                maxlength="100"
                aria-label="Restaurant name"
                placeholder="e.g. Dumpling House, Saloniki"
              />

              <template v-else>
                <div class="hall-list" role="radiogroup" aria-label="Dining hall">
                  <label
                    v-for="hall in DINING_HALLS"
                    :key="hall.name"
                    :class="['hall-option', { selected: draft.confirmedVenue === hall.name }]"
                  >
                    <span class="row">
                      <input v-model="draft.confirmedVenue" type="radio" name="dining-hall" :value="hall.name" />
                      <span>
                        <strong>{{ hall.name }}</strong>
                        <span class="muted small"> · {{ hall.address }}</span>
                      </span>
                    </span>
                    <span class="hall-links small">
                      <a :href="DINING_HOURS_URL" target="_blank" rel="noopener">Hours</a>
                      <a :href="hall.menuUrl" target="_blank" rel="noopener">Menu</a>
                    </span>
                  </label>
                </div>
                <span class="muted small">
                  Hours and menus change over breaks, so check before you pick a time. More at
                  <a :href="DINING_INFO_URL" target="_blank" rel="noopener">MIT Dining</a>.
                </span>

                <strong class="small">Who pays the swipe?</strong>
                <div class="chip-group" role="radiogroup" aria-label="Who pays the swipe">
                  <button
                    type="button"
                    role="radio"
                    :aria-checked="draft.swipes === 'HOST_SWIPES'"
                    :class="['chip', { selected: draft.swipes === 'HOST_SWIPES' }]"
                    @click="draft.swipes = 'HOST_SWIPES'"
                  >
                    I'll swipe guests in
                  </button>
                  <button
                    type="button"
                    role="radio"
                    :aria-checked="draft.swipes === 'BRING_OWN'"
                    :class="['chip', { selected: draft.swipes === 'BRING_OWN' }]"
                    @click="draft.swipes = 'BRING_OWN'"
                  >
                    Guests bring their own swipe
                  </button>
                </div>
                <span class="muted small">Guests see this on the invite before they take a seat.</span>
              </template>
            </div>
          </div>
        </div>

        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
        <button type="submit" class="btn btn-primary">Continue</button>
      </form>

      <!-- Step 4: Additional details & Create -->
      <form v-else class="stack" @submit.prevent="submitCreateTable">
        <strong class="step-title">Anything else?</strong>

        <div class="review-summary stack">
          <div>
            <strong>{{ draft.title.trim() }}</strong>
            <div class="muted small">
              {{ draft.area.trim() }} ·
              {{ draft.hasVenue ? venueSummary : "Venue decided by group poll" }}
            </div>
            <div v-if="!draft.hasVenue && draft.seedOptions.length > 0" class="muted small">
              Starting ideas: {{ draft.seedOptions.join(", ") }}
            </div>
          </div>
          <div class="muted small">
            <div>{{ formattedScheduleReview }}</div>
            <div>RSVP by {{ formattedCutoffPreview }}</div>
          </div>
          <div class="small">
            <strong>Table of {{ clampedTotalSeats }}</strong>
            <span class="muted"> ({{ clampedGuestCapacity }} guest {{ clampedGuestCapacity === 1 ? "spot" : "spots" }} + you)</span>
          </div>
        </div>

        <label class="field">
          <span>Additional details (optional)</span>
          <textarea
            v-model="draft.details"
            class="textarea"
            maxlength="300"
            rows="2"
            placeholder="e.g. Splitting the bill, meet out front"
          />
        </label>

        <label class="field">
          <span>First invite link label (optional)</span>
          <input
            v-model="draft.linkLabel"
            type="text"
            maxlength="80"
            placeholder="e.g. Dorm group chat, Lab Slack"
          />
        </label>

        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
        <button type="submit" class="btn btn-primary" :disabled="busy">
          {{ busy ? "Creating…" : "Create table" }}
        </button>
      </form>
    </section>

    <button v-if="canStartOver" type="button" class="link-btn small quiet" :disabled="busy" @click="startOver">
      Start over
    </button>
  </main>
</template>
