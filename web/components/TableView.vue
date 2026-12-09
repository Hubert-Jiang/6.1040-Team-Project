<script setup lang="ts">
import DiningHallInfo from "./DiningHallInfo.vue";
import { diningHallNamed } from "../dining-halls.ts";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { openTableUrl } from "../../src/venues/opentable.ts";
import { authState, client, getStoredSession, logoutCurrentSession, setStoredSession } from "../auth-client.ts";
import { calendarHref, googleCalendarHref } from "../commitment.ts";
import { createLiveRefresher } from "../live-refresh.ts";
import { renderQrSvgData } from "../qr.ts";
import HostSteps from "./HostSteps.vue";
import InviteEmailPanel from "./InviteEmailPanel.vue";
import TablePoll, {
  checkAddPollOption,
  resolvePollActionError,
  type PollActionKind,
  type TablePollData,
} from "./TablePoll.vue";
import DateTimeField from "./DateTimeField.vue";
import TableRoster, { type TableRosterData } from "./TableRoster.vue";
import {
  CUTOFF_CHIPS,
  DURATION_CHIPS,
  cutoffHoursForPreset,
  detectCutoffPreset,
  detectDurationPreset,
  durationMinutesForPreset,
  formatSchedulePoint,
  parseLocalInput,
  toLocalInput,
  type CutoffPreset,
  type DurationPreset,
} from "../schedule-presets.ts";

interface Table {
  title: string;
  status: string;
  area: string;
  startTime: string;
  endTime: string;
  cutoffTime: string;
  details?: string;
  confirmedVenue?: string;
  swipes?: string | null;
  capacity: number;
  reservedCount: number;
  waitlistCount: number;
  locked: boolean;
  rsvpRemindersEnabled?: boolean;
}

interface LinkRow {
  link: string;
  token: string;
  label?: string | null;
  active: boolean;
}

const route = useRoute();
const router = useRouter();
const tableId = computed(() => String(route.params.id ?? ""));
const table = ref<Table | null>(null);
const loaded = ref(false);
const loadError = ref("");
const actionInFlight = ref(false);
const errorMessage = ref("");
const linkError = ref("");
const roster = ref<TableRosterData | null>(null);
const rosterLoading = ref(false);
const rosterError = ref("");
const poll = ref<TablePollData | null>(null);
const pollLoading = ref(false);
const pollBusy = ref(false);
const pollError = ref("");
const showVenueEntry = ref(false);
const bookedVenue = ref("");
const addingLink = ref(false);
const justCreated = ref(false);
const newLinkInputEl = ref<HTMLInputElement | null>(null);
const bookedVenueInputEl = ref<HTMLInputElement | null>(null);
let loadGeneration = 0;

const isActiveTable = (status: string) => status === "OPEN" || status === "CONFIRMED" || status === "BOOKED";
const profileReturnTo = computed(() => `/profile?returnTo=${encodeURIComponent(route.fullPath)}`);
const settingsReturnTo = computed(() => `/settings?returnTo=${encodeURIComponent(route.fullPath)}`);
const rsvpBusy = ref(false);
const rsvpError = ref("");
const editingDetails = ref(false);
const confirmingCancel = ref(false);
const editBusy = ref(false);
const editError = ref("");
const detailsUpdatedMessage = ref("");
const editDurationPreset = ref<DurationPreset>("90");
const editCutoffPreset = ref<CutoffPreset>("4h");
const editEndInputEl = ref<{ focus: () => void } | null>(null);
const editCutoffInputEl = ref<{ focus: () => void } | null>(null);
const editForm = ref({
  title: "",
  area: "",
  startTime: "",
  endTime: "",
  cutoffTime: "",
  confirmedVenue: "",
  details: "",
});
const editEndPreview = computed(() => formatSchedulePoint(editForm.value.endTime));
const editCutoffPreview = computed(() => formatSchedulePoint(editForm.value.cutoffTime));

const links = ref<LinkRow[]>([]);
const newLabel = ref("");
const copied = ref("");
const qrLink = ref<string | null>(null);
const togglingLink = ref<string | null>(null);
let copiedTimer: ReturnType<typeof setTimeout> | null = null;
const shareUrl = (token: string) => `${window.location.origin}/invite/${token}`;
const activeQr = computed(() => (qrLink.value ? renderQrSvgData(shareUrl(qrLink.value)) : null));

const canAcceptGuests = computed(() =>
  Boolean(table.value && ["OPEN", "CONFIRMED"].includes(table.value.status) && !table.value.locked),
);
const activeLinks = computed(() => links.value.filter((l) => l.active));
const firstActiveLinkId = computed(() => activeLinks.value[0]?.link ?? null);
const hostName = computed(
  () => roster.value?.host?.name || authState.user?.name || authState.user?.email || "Your host",
);
const showHostCalendarLinks = computed(() =>
  Boolean(table.value && isActiveTable(table.value.status)),
);
const calendarLink = computed(() =>
  table.value && showHostCalendarLinks.value
    ? calendarHref({
        id: tableId.value,
        title: table.value.title,
        start: table.value.startTime,
        end: table.value.endTime,
        location: table.value.confirmedVenue || table.value.area,
        description: table.value.details ?? undefined,
      })
    : "",
);
const googleCalendarLink = computed(() =>
  table.value && showHostCalendarLinks.value
    ? googleCalendarHref({
        title: table.value.title,
        start: table.value.startTime,
        end: table.value.endTime,
        location: table.value.confirmedVenue || table.value.area,
        details: table.value.details ?? undefined,
      })
    : "",
);

// Highlight the first active invite link's copy button when OPEN with 0 seated guests
const shouldHighlightCopyLink = computed(() =>
  Boolean(
    table.value &&
      table.value.status === "OPEN" &&
      !table.value.locked &&
      table.value.reservedCount === 0 &&
      firstActiveLinkId.value !== null,
  ),
);

const isConfirmPrimary = computed(() =>
  Boolean(table.value && table.value.status === "OPEN" && table.value.reservedCount >= 1),
);

const inviteStatusText = computed(() => {
  if (!table.value) return "";
  if (table.value.locked || !["OPEN", "CONFIRMED"].includes(table.value.status)) {
    return "RSVPs closed";
  }
  if (links.value.length > 0) {
    return `${activeLinks.value.length} active`;
  }
  return "";
});

const showManualVenueForm = computed(() => {
  if (!table.value || table.value.status !== "CONFIRMED" || table.value.confirmedVenue) return false;
  if (showVenueEntry.value) return true;
  if (!pollLoading.value && !poll.value?.open) return true;
  return false;
});

function isPrimaryCopyLink(link: LinkRow): boolean {
  return shouldHighlightCopyLink.value && link.link === firstActiveLinkId.value;
}

function clearCopied() {
  if (copiedTimer !== null) {
    clearTimeout(copiedTimer);
    copiedTimer = null;
  }
  copied.value = "";
}

async function startAddingLink() {
  linkError.value = "";
  addingLink.value = true;
  await nextTick();
  newLinkInputEl.value?.focus();
}

function cancelAddingLink() {
  addingLink.value = false;
  newLabel.value = "";
  linkError.value = "";
}

async function openVenueEntry() {
  errorMessage.value = "";
  showVenueEntry.value = true;
  await nextTick();
  bookedVenueInputEl.value?.focus();
}

function cancelVenueEntry() {
  showVenueEntry.value = false;
  bookedVenue.value = "";
}

// guests reach a table only through a share link, so the host makes one per group chat and can toggle any off or on
async function loadLinks(generation = loadGeneration) {
  const currentId = tableId.value;
  const listed = await client.api.links.list({ session: getStoredSession() ?? "", gathering: currentId });
  if (generation !== loadGeneration || tableId.value !== currentId) return;
  if ("error" in listed) {
    if (listed.error === "UNAUTHORIZED") {
      await handleUnauthorized();
      return;
    }
    links.value = [];
    return;
  }
  links.value = listed.shared.links as LinkRow[];
  const firstActive = activeLinks.value[0];
  if (firstActive && table.value) {
    const view = await client.api.tables.view({ token: firstActive.token });
    if (generation !== loadGeneration || tableId.value !== currentId) return;
    if (!("error" in view) && table.value) {
      table.value.rsvpRemindersEnabled = view.rsvpRemindersEnabled;
    }
  }
}

async function addLink() {
  if (actionInFlight.value) return;
  const trimmedLabel = newLabel.value.trim();
  if (trimmedLabel.length > 80) {
    linkError.value = "Link name must be 80 characters or fewer.";
    return;
  }
  actionInFlight.value = true;
  linkError.value = "";
  try {
    const result = await client.api.links.create({
      session: getStoredSession() ?? "",
      gathering: tableId.value,
      label: trimmedLabel || undefined,
    });
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      if (result.error === "INVALID_REQUEST") {
        linkError.value = "Link name must be 80 characters or fewer.";
      } else if (result.error === "NOT_FOUND") {
        linkError.value = "Could not find this table to make a link.";
      } else {
        linkError.value = "Could not reach the server to make a link. Please try again.";
      }
      return;
    }
    linkError.value = "";
    newLabel.value = "";
    addingLink.value = false;
    await loadLinks();
  } finally {
    actionInFlight.value = false;
  }
}

async function toggleLink(link: LinkRow) {
  if (togglingLink.value || actionInFlight.value) return;
  togglingLink.value = link.link;
  actionInFlight.value = true;
  linkError.value = "";
  try {
    const session = getStoredSession() ?? "";
    const result = link.active
      ? await client.api.links.revoke({ session, link: link.link })
      : await client.api.links.activate({ session, link: link.link });
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      linkError.value = link.active ? "Could not turn off that link." : "Could not turn on that link.";
    } else {
      linkError.value = "";
      if (link.active && copied.value === link.token) {
        clearCopied();
      }
      if (link.active && qrLink.value === link.token) {
        qrLink.value = null;
      }
    }
    await loadLinks();
  } finally {
    togglingLink.value = null;
    actionInFlight.value = false;
  }
}

function toggleQr(token: string) {
  qrLink.value = qrLink.value === token ? null : token;
}

async function copy(token: string) {
  try {
    await navigator.clipboard.writeText(shareUrl(token));
  } catch {
    linkError.value = "Could not copy that link.";
    return;
  }
  linkError.value = "";
  justCreated.value = false;
  clearCopied();
  copied.value = token;
  copiedTimer = setTimeout(() => {
    if (copied.value === token) {
      copied.value = "";
    }
    copiedTimer = null;
  }, 2000);
}

function toLocalDatetimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return toLocalInput(date);
}

function syncEditCutoffToStart(start: Date) {
  const nowMs = Date.now();
  const hours = cutoffHoursForPreset(editCutoffPreset.value);
  if (hours !== null) {
    const candidate = new Date(start.getTime() - hours * 3_600_000);
    if (candidate.getTime() > nowMs && candidate.getTime() <= start.getTime()) {
      editForm.value.cutoffTime = toLocalInput(candidate);
      return;
    }
  } else {
    const current = parseLocalInput(editForm.value.cutoffTime);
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
      editCutoffPreset.value = fallback.key;
      editForm.value.cutoffTime = toLocalInput(candidate);
      return;
    }
  }

  editCutoffPreset.value = "custom";
  const midpoint = new Date(Math.min(start.getTime(), Math.max(nowMs + 15 * 60_000, Math.floor((nowMs + start.getTime()) / 2))));
  editForm.value.cutoffTime = toLocalInput(midpoint);
}

function onEditStartChange(value: string) {
  editForm.value.startTime = value;
  editError.value = "";
  const start = parseLocalInput(value);
  if (!start) return;

  const mins = durationMinutesForPreset(editDurationPreset.value);
  if (mins !== null) {
    editForm.value.endTime = toLocalInput(new Date(start.getTime() + mins * 60_000));
  } else {
    const currentEnd = parseLocalInput(editForm.value.endTime);
    if (!currentEnd || currentEnd.getTime() <= start.getTime()) {
      editForm.value.endTime = toLocalInput(new Date(start.getTime() + 90 * 60_000));
    }
  }
  syncEditCutoffToStart(start);
}

async function selectEditDurationPreset(preset: DurationPreset) {
  editError.value = "";
  editDurationPreset.value = preset;
  const mins = durationMinutesForPreset(preset);
  const start = parseLocalInput(editForm.value.startTime);
  if (mins !== null && start) {
    editForm.value.endTime = toLocalInput(new Date(start.getTime() + mins * 60_000));
  } else if (preset === "custom") {
    await nextTick();
    editEndInputEl.value?.focus();
  }
}

function onEditEndChange(value: string) {
  editForm.value.endTime = value;
  editError.value = "";
  const start = parseLocalInput(editForm.value.startTime);
  const end = parseLocalInput(value);
  if (start && end && end.getTime() > start.getTime()) {
    editDurationPreset.value = detectDurationPreset(start, end);
  } else {
    editDurationPreset.value = "custom";
  }
}

function isEditCutoffPresetAvailable(hoursBefore: number | null): boolean {
  if (hoursBefore === null) return true;
  const start = parseLocalInput(editForm.value.startTime);
  if (!start) return true;
  return start.getTime() - hoursBefore * 3_600_000 > Date.now();
}

async function selectEditCutoffPreset(preset: CutoffPreset) {
  editError.value = "";
  editCutoffPreset.value = preset;
  const hours = cutoffHoursForPreset(preset);
  const start = parseLocalInput(editForm.value.startTime);
  if (hours !== null && start) {
    editForm.value.cutoffTime = toLocalInput(new Date(start.getTime() - hours * 3_600_000));
  } else if (preset === "custom") {
    await nextTick();
    editCutoffInputEl.value?.focus();
  }
}

function onEditCutoffChange(value: string) {
  editForm.value.cutoffTime = value;
  editCutoffPreset.value = "custom";
  editError.value = "";
}

function openEditDetails() {
  if (!table.value || !isActiveTable(table.value.status)) return;
  confirmingCancel.value = false;
  editError.value = "";
  detailsUpdatedMessage.value = "";
  const startLocal = toLocalDatetimeInput(table.value.startTime);
  const endLocal = toLocalDatetimeInput(table.value.endTime);
  const cutoffLocal = toLocalDatetimeInput(table.value.cutoffTime);
  const start = parseLocalInput(startLocal);
  const end = parseLocalInput(endLocal);
  const cutoff = parseLocalInput(cutoffLocal);
  editDurationPreset.value = start && end ? detectDurationPreset(start, end) : "custom";
  editCutoffPreset.value = start && cutoff ? detectCutoffPreset(start, cutoff) : "custom";
  editForm.value = {
    title: table.value.title,
    area: table.value.area,
    startTime: startLocal,
    endTime: endLocal,
    cutoffTime: cutoffLocal,
    confirmedVenue: table.value.confirmedVenue ?? "",
    details: table.value.details ?? "",
  };
  editingDetails.value = true;
}

function cancelEditDetails() {
  editingDetails.value = false;
  editError.value = "";
}

async function saveDetails() {
  if (editBusy.value || !table.value) return;
  const title = editForm.value.title.trim();
  const area = editForm.value.area.trim();
  const confirmedVenue = editForm.value.confirmedVenue.trim();
  const details = editForm.value.details.trim();

  if (!title || !area) {
    editError.value = "Title and area are required.";
    return;
  }
  if (title.length > 100 || area.length > 100 || confirmedVenue.length > 100) {
    editError.value = "Title, area, and confirmed venue must be 100 characters or fewer.";
    return;
  }
  if (details.length > 300) {
    editError.value = "Details must be 300 characters or fewer.";
    return;
  }

  const startDate = new Date(editForm.value.startTime);
  const endDate = new Date(editForm.value.endTime);
  const cutoffDate = new Date(editForm.value.cutoffTime);
  if (
    !editForm.value.startTime ||
    !editForm.value.endTime ||
    !editForm.value.cutoffTime ||
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    Number.isNaN(cutoffDate.getTime())
  ) {
    editError.value = "Please enter valid start, end, and RSVP cutoff times.";
    return;
  }
  if (cutoffDate.getTime() > startDate.getTime() || startDate.getTime() >= endDate.getTime()) {
    editError.value = "RSVP cutoff must be on or before start time, and start time must be before end time.";
    return;
  }
  if (endDate.getTime() <= Date.now()) {
    editError.value = "End time must be in the future.";
    return;
  }

  editBusy.value = true;
  editError.value = "";
  detailsUpdatedMessage.value = "";
  try {
    const result = await client.api.tables["update-details"]({
      session: getStoredSession() ?? "",
      gathering: tableId.value,
      title,
      area,
      startTime: startDate.toISOString(),
      endTime: endDate.toISOString(),
      cutoffTime: cutoffDate.toISOString(),
      confirmedVenue: confirmedVenue || undefined,
      details: details || undefined,
    });
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      if (result.error === "CONFLICT") {
        editError.value = "Details can only be edited on an open, confirmed, or booked gathering.";
      } else if (result.error === "NOT_FOUND") {
        editError.value = "Only the host can update this table's details.";
      } else if (result.error === "INVALID_REQUEST") {
        editError.value =
          "Check your event details and schedule: title and area are required, and RSVP cutoff must be on or before start time, which must be before a future end time.";
      } else if (result.error === "TIMEOUT") {
        editError.value = "Updating details timed out. Please try again.";
      } else if (result.error === "ABORTED") {
        editError.value = "Updating details was cancelled.";
      } else {
        editError.value = "Could not update details. Please try again.";
      }
      return;
    }
    editingDetails.value = false;
    detailsUpdatedMessage.value = "Details updated. Seated guests have been notified.";
    await load();
    if (table.value && isActiveTable(table.value.status)) {
      await Promise.all([loadLinks(loadGeneration), loadRoster({ background: true }), loadPoll({ background: true })]);
    }
  } finally {
    editBusy.value = false;
  }
}

function formatSchedule(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "";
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

function formatCutoff(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const dayStr = date.toLocaleDateString([], { month: "short", day: "numeric" });
  const timeStr = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `${dayStr}, ${timeStr}`;
}

// the party is the guests with a spot plus the host
const bookingUrl = computed(() =>
  table.value?.confirmedVenue && !diningHallNamed(table.value.confirmedVenue)
    ? openTableUrl({ venue: table.value.confirmedVenue, partySize: table.value.reservedCount + 1, time: new Date(table.value.startTime) })
    : "",
);

async function handleUnauthorized() {
  refresher.stop();
  setStoredSession(null);
  authState.user = null;
  authState.checked = true;
  await router.replace({ path: "/login", query: { redirect: route.fullPath } });
}

async function load(options: { background?: boolean } = {}) {
  const currentId = tableId.value;
  const generation = loadGeneration;
  const result = await client.gatherings.view({ session: getStoredSession() ?? "", gathering: currentId });
  if (generation !== loadGeneration || tableId.value !== currentId) return;
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") {
      await handleUnauthorized();
      return;
    }
    if (result.error === "NOT_FOUND" || result.error === "INVALID_REQUEST") {
      table.value = null;
      loadError.value = "";
    } else if (!options.background) {
      table.value = null;
      loadError.value = "Could not load this table right now. Please try again.";
    }
  } else {
    loadError.value = "";
    table.value = {
      ...result,
      rsvpRemindersEnabled: table.value?.rsvpRemindersEnabled,
    };
  }
  loaded.value = true;
}

async function loadRoster(options: { background?: boolean } = {}) {
  if (!table.value || !isActiveTable(table.value.status)) {
    roster.value = null;
    rosterLoading.value = false;
    rosterError.value = "";
    return;
  }
  const currentId = tableId.value;
  const generation = loadGeneration;
  if (!options.background && !roster.value) {
    rosterLoading.value = true;
  }
  const result = await client.api.tables.profiles({ session: getStoredSession() ?? "", gathering: currentId });
  if (generation !== loadGeneration || tableId.value !== currentId) return;
  rosterLoading.value = false;
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") {
      await handleUnauthorized();
      return;
    }
    if (result.error === "CONFLICT" || result.error === "FORBIDDEN" || result.error === "NOT_FOUND") {
      roster.value = null;
      rosterError.value = "";
      return;
    }
    if (!options.background || !roster.value) {
      rosterError.value = "Could not load tablemates right now.";
    }
    return;
  }
  rosterError.value = "";
  roster.value = { host: result.host, seated: result.seated };
}

const removingGuest = ref(false);

/** Frees a seated guest's seat as the host, then reloads the table so the roster, counts, and poll all agree. */
async function removeGuest(guest: string) {
  if (removingGuest.value) return;
  removingGuest.value = true;
  try {
    const result = await client.api.tables["remove-guest"]({ session: getStoredSession() ?? "", gathering: tableId.value, guest });
    if ("error" in result && result.error === "UNAUTHORIZED") {
      await handleUnauthorized();
      return;
    }
    // a conflict means the guest already left or seats just locked, which the reload shows either way
    await refreshLive();
    if ("error" in result && result.error !== "CONFLICT") rosterError.value = "Could not remove that guest right now.";
  } finally {
    removingGuest.value = false;
  }
}

function clearPoll() {
  poll.value = null;
  pollLoading.value = false;
  pollError.value = "";
}

async function loadPoll(options: { background?: boolean } = {}) {
  if (!table.value || !isActiveTable(table.value.status)) {
    clearPoll();
    return;
  }
  const currentId = tableId.value;
  const generation = loadGeneration;
  if (!options.background && !poll.value) {
    pollLoading.value = true;
  }
  const result = await client.api.tables.poll({ session: getStoredSession() ?? "", gathering: currentId });
  if (generation !== loadGeneration || tableId.value !== currentId) return;
  pollLoading.value = false;
  if ("error" in result) {
    if (result.error === "UNAUTHORIZED") {
      await handleUnauthorized();
      return;
    }
    if (result.error === "CONFLICT" || result.error === "FORBIDDEN" || result.error === "NOT_FOUND") {
      clearPoll();
      return;
    }
    if (!options.background || !poll.value) {
      pollError.value = "Could not load location poll right now.";
    }
    return;
  }
  pollError.value = "";
  poll.value = {
    open: result.open,
    confirmedVenue: result.confirmedVenue ?? null,
    hosting: result.hosting,
    options: result.options,
  };
}

async function runPollAction(
  action: PollActionKind,
  request: () => Promise<{ error: string } | object>,
  options: { attemptedLabel?: string; reloadTable?: boolean } = {},
) {
  if (pollBusy.value || !table.value) return;
  const currentId = tableId.value;
  const generation = loadGeneration;
  pollBusy.value = true;
  pollError.value = "";
  try {
    const result = await request();
    if (generation !== loadGeneration || tableId.value !== currentId) return;
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      if (result.error === "CONFLICT" || result.error === "NOT_FOUND" || result.error === "FORBIDDEN") {
        await load({ background: true });
        if (generation !== loadGeneration || tableId.value !== currentId) return;
        await loadPoll({ background: true });
        if (generation !== loadGeneration || tableId.value !== currentId) return;
      }
      pollError.value = resolvePollActionError(action, result.error, {
        poll: poll.value,
        tableActive: table.value ? isActiveTable(table.value.status) : false,
        attemptedLabel: options.attemptedLabel,
      });
      return;
    }
    if (options.reloadTable) {
      await load({ background: true });
      if (generation !== loadGeneration || tableId.value !== currentId) return;
    }
    await loadPoll({ background: true });
  } finally {
    if (generation === loadGeneration && tableId.value === currentId) {
      pollBusy.value = false;
    }
  }
}

async function addPollOption(rawLabel: string) {
  const check = checkAddPollOption(poll.value, rawLabel);
  if (check.error) {
    pollError.value = check.error;
    return;
  }
  await runPollAction(
    "add",
    () => client.api.tables.poll.add({ session: getStoredSession() ?? "", gathering: tableId.value, label: check.trimmed }),
    { attemptedLabel: check.trimmed },
  );
}

async function votePollOption(option: string) {
  await runPollAction("vote", () =>
    client.api.tables.poll.vote({ session: getStoredSession() ?? "", gathering: tableId.value, option }),
  );
}

async function unvotePollOption(option: string) {
  await runPollAction("unvote", () =>
    client.api.tables.poll.unvote({ session: getStoredSession() ?? "", gathering: tableId.value, option }),
  );
}

async function removePollOption(option: string) {
  await runPollAction("remove", () =>
    client.api.tables.poll.remove({ session: getStoredSession() ?? "", gathering: tableId.value, option }),
  );
}

async function choosePollVenue(option: string) {
  await runPollAction(
    "chooseVenue",
    () => client.api.tables.poll["choose-venue"]({ session: getStoredSession() ?? "", gathering: tableId.value, option }),
    { reloadTable: true },
  );
}

async function refreshLive() {
  await load({ background: true });
  if (table.value && isActiveTable(table.value.status)) {
    await Promise.all([loadRoster({ background: true }), loadPoll({ background: true })]);
  } else {
    roster.value = null;
    rosterError.value = "";
    clearPoll();
  }
}

const refresher = createLiveRefresher({
  refresh: refreshLive,
  isPaused: () => !table.value || actionInFlight.value || pollBusy.value || editingDetails.value,
});

async function consumeCreatedQueryFlag() {
  if (route.query.created === "1") {
    justCreated.value = true;
    await router.replace({ path: route.path });
  }
}

async function initForTable() {
  loadGeneration += 1;
  const generation = loadGeneration;
  const currentId = tableId.value;
  table.value = null;
  loaded.value = false;
  loadError.value = "";
  errorMessage.value = "";
  linkError.value = "";
  links.value = [];
  addingLink.value = false;
  newLabel.value = "";
  roster.value = null;
  rosterLoading.value = false;
  rosterError.value = "";
  clearPoll();
  pollBusy.value = false;
  showVenueEntry.value = false;
  bookedVenue.value = "";
  editingDetails.value = false;
  confirmingCancel.value = false;
  editBusy.value = false;
  editError.value = "";
  detailsUpdatedMessage.value = "";
  qrLink.value = null;
  clearCopied();
  await consumeCreatedQueryFlag();
  await load();
  if (generation === loadGeneration && tableId.value === currentId && table.value) {
    await Promise.all([loadLinks(generation), loadRoster(), loadPoll()]);
  }
}

onMounted(async () => {
  await initForTable();
  refresher.start();
});

watch(tableId, async (next, prev) => {
  if (next === prev || !next) return;
  justCreated.value = false;
  refresher.stop();
  await initForTable();
  refresher.start();
});

onUnmounted(() => {
  refresher.stop();
  clearCopied();
});

async function act(action: "confirm" | "book" | "cancel") {
  actionInFlight.value = true;
  try {
    const input = { session: getStoredSession() ?? "", gathering: tableId.value };
    const result =
      action === "book" && bookedVenue.value.trim()
        ? await client.gatherings.book({ ...input, venue: bookedVenue.value.trim() })
        : await client.gatherings[action](input);
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      errorMessage.value = "That did not go through. The table may have passed its cutoff or changed since this page loaded.";
    } else {
      errorMessage.value = "";
      if (action === "cancel") {
        confirmingCancel.value = false;
      }
      if (action === "book") {
        bookedVenue.value = "";
        showVenueEntry.value = false;
      }
    }
    await load();
    if (table.value && isActiveTable(table.value.status)) {
      await Promise.all([loadLinks(loadGeneration), loadRoster({ background: true }), loadPoll({ background: true })]);
    } else {
      await loadLinks(loadGeneration);
      roster.value = null;
      rosterError.value = "";
      clearPoll();
    }
  } finally {
    actionInFlight.value = false;
  }
}

async function toggleRsvpReminders(enabled: boolean) {
  if (rsvpBusy.value || !table.value) return;
  rsvpBusy.value = true;
  rsvpError.value = "";
  try {
    const result = await client.api.tables["set-rsvp-reminders"]({
      session: getStoredSession() ?? "",
      gathering: tableId.value,
      rsvpRemindersEnabled: enabled,
    });
    if ("error" in result) {
      if (result.error === "UNAUTHORIZED") {
        await handleUnauthorized();
        return;
      }
      if (result.error === "CONFLICT") {
        rsvpError.value = "RSVP reminders can only be updated while the table is open or confirmed.";
      } else if (result.error === "FORBIDDEN" || result.error === "NOT_FOUND") {
        rsvpError.value = "Only the host can update RSVP reminder settings.";
      } else if (result.error === "TIMEOUT") {
        rsvpError.value = "Updating RSVP reminders timed out. Please try again.";
      } else if (result.error === "ABORTED") {
        rsvpError.value = "Updating RSVP reminders was cancelled.";
      } else {
        rsvpError.value = "Could not update RSVP reminders. Please try again.";
      }
      return;
    }
    if (table.value) {
      table.value.rsvpRemindersEnabled = result.rsvpRemindersEnabled;
    }
  } finally {
    rsvpBusy.value = false;
  }
}

async function signOut() {
  refresher.stop();
  await logoutCurrentSession();
  await router.replace({ path: "/login", query: { redirect: route.fullPath } });
}
</script>

<template>
  <main :class="['shell', 'stack', { wide: table && isActiveTable(table.status) }]">
    <div v-if="table" class="cols">
      <div class="col">
      <!-- 1. Main Table Card -->
      <section class="card stack">
        <RouterLink to="/" class="muted back">← Your tables</RouterLink>
        <div>
          <div class="row">
            <strong class="title">{{ table.title }}</strong>
            <!-- the tracker below already says open, confirmed or booked -->
            <span v-if="!isActiveTable(table.status)" :class="['status', `status-${table.status.toLowerCase()}`]">{{ table.status }}</span>
          </div>
        </div>

        <p v-if="detailsUpdatedMessage" class="success small" role="status">{{ detailsUpdatedMessage }}</p>

        <form v-if="editingDetails && isActiveTable(table.status)" class="stack" @submit.prevent="saveDetails">
          <label class="field">
            <span>Title</span>
            <input v-model="editForm.title" type="text" required maxlength="100" />
          </label>
          <label class="field">
            <span>Area</span>
            <input v-model="editForm.area" type="text" required maxlength="100" />
          </label>
          <div class="field">
            <span>Starts</span>
            <DateTimeField :model-value="editForm.startTime" label="Start" @update:model-value="onEditStartChange" />
          </div>
          <div class="field">
            <div class="row">
              <span>Duration</span>
              <span v-if="editEndPreview" class="muted small">Ends {{ editEndPreview }}</span>
            </div>
            <div class="chip-group" role="group" aria-label="Edit event duration">
              <button
                v-for="dur in DURATION_CHIPS"
                :key="dur.key"
                type="button"
                :class="['chip', { selected: editDurationPreset === dur.key }]"
                @click="selectEditDurationPreset(dur.key)"
              >
                {{ dur.label }}
              </button>
            </div>
            <DateTimeField
              v-if="editDurationPreset === 'custom'"
              ref="editEndInputEl"
              :model-value="editForm.endTime"
              label="End"
              @update:model-value="onEditEndChange"
            />
          </div>
          <div class="field">
            <div class="row">
              <span>RSVP cutoff</span>
              <span v-if="editCutoffPreview" class="muted small">{{ editCutoffPreview }}</span>
            </div>
            <div class="chip-group" role="group" aria-label="Edit RSVP cutoff presets">
              <button
                v-for="preset in CUTOFF_CHIPS"
                :key="preset.key"
                type="button"
                :class="['chip', { selected: editCutoffPreset === preset.key }]"
                :disabled="!isEditCutoffPresetAvailable(preset.hoursBefore)"
                @click="selectEditCutoffPreset(preset.key)"
              >
                {{ preset.label }}
              </button>
            </div>
            <DateTimeField
              v-if="editCutoffPreset === 'custom'"
              ref="editCutoffInputEl"
              :model-value="editForm.cutoffTime"
              label="RSVP cutoff"
              @update:model-value="onEditCutoffChange"
            />
          </div>
          <label class="field">
            <span>Confirmed venue (optional)</span>
            <input
              v-model="editForm.confirmedVenue"
              type="text"
              maxlength="100"
              placeholder="Leave blank if undecided"
            />
          </label>
          <label class="field">
            <span>Details (optional)</span>
            <textarea
              v-model="editForm.details"
              class="textarea"
              maxlength="300"
              placeholder="Dietary notes, vibe, etc."
            />
          </label>
          <p v-if="editError" class="error small" role="alert">{{ editError }}</p>
          <div class="wizard-actions">
            <button type="button" class="btn" :disabled="editBusy" @click="cancelEditDetails">Cancel</button>
            <button type="submit" class="btn btn-primary" :disabled="editBusy">
              {{ editBusy ? "Saving…" : "Save changes" }}
            </button>
          </div>
        </form>

        <div class="event-logistics">
          <dl class="logistics-grid">
            <div class="logistics-item">
              <dt class="logistics-label">Where</dt>
              <dd class="logistics-value">
                <template v-if="table.confirmedVenue">
                  <strong>{{ table.confirmedVenue }}</strong>
                  <span class="logistics-sub">{{ table.area }}</span>
                </template>
                <template v-else>
                  <strong>{{ table.area }}</strong>
                  <span class="logistics-sub">Venue TBD</span>
                </template>
              </dd>
            </div>
            <div class="logistics-item">
              <dt class="logistics-label">When</dt>
              <dd class="logistics-value">{{ formatSchedule(table.startTime, table.endTime) }}</dd>
            </div>
            <div class="logistics-item">
              <dt class="logistics-label">RSVP by</dt>
              <dd class="logistics-value">{{ formatCutoff(table.cutoffTime) }}</dd>
            </div>
          </dl>
          <div v-if="showHostCalendarLinks && (calendarLink || googleCalendarLink)" class="calendar-links">
            <a v-if="calendarLink" class="calendar-chip" :href="calendarLink" download="dinner.ics">Download .ics</a>
            <a
              v-if="googleCalendarLink"
              class="calendar-chip"
              :href="googleCalendarLink"
              target="_blank"
              rel="noopener"
            >
              Add to Google Calendar
            </a>
          </div>
        </div>

        <p v-if="table.details" class="table-details">{{ table.details }}</p>
        <DiningHallInfo :venue="table.confirmedVenue" :swipes="table.swipes" />

        <HostSteps :status="table.status">
          <template v-if="table.status === 'OPEN'">Host must confirm before RSVPs close, or the table expires.</template>
          <template v-else-if="table.status === 'CONFIRMED'">Book for {{ table.reservedCount + 1 }}, then mark it booked.</template>
          <template v-else>Booked — guests can see the final venue.</template>
        </HostSteps>

        <div class="seats">
          <div class="row">
            <span class="seat-count">
              {{ table.reservedCount + 1 }} of {{ table.capacity + 1 }}
              <small>seats taken</small>
            </span>
            <span v-if="table.locked" class="status status-locked">Locked</span>
          </div>
          <div :class="['pips', { locked: table.locked }]" aria-hidden="true">
            <span v-for="n in table.capacity + 1" :key="n" :class="['pip', { taken: n <= table.reservedCount + 1 }]" />
          </div>
          <div v-if="table.waitlistCount" class="row">
            <span class="muted small">{{ table.waitlistCount }} waiting</span>
          </div>
        </div>

        <button
          v-if="table.status === 'OPEN'"
          type="button"
          :class="['btn', { 'btn-primary': isConfirmPrimary }]"
          :disabled="actionInFlight"
          @click="act('confirm')"
        >
          Confirm table
        </button>

        <template v-else-if="table.status === 'CONFIRMED' && table.confirmedVenue">
          <button type="button" class="btn btn-primary" :disabled="actionInFlight" @click="act('book')">
            Mark as booked
          </button>
          <a v-if="bookingUrl" class="btn" :href="bookingUrl" target="_blank" rel="noopener">
            Find {{ table.confirmedVenue }} on OpenTable
          </a>
        </template>

        <template v-else-if="table.status === 'CONFIRMED'">
          <button
            v-if="!showManualVenueForm"
            type="button"
            class="link-btn small quiet"
            :disabled="actionInFlight"
            @click="openVenueEntry"
          >
            Already booked a venue directly?
          </button>
          <form v-else class="stack" @submit.prevent="act('book')">
            <label class="field">
              <span>Where did you book?</span>
              <input
                ref="bookedVenueInputEl"
                v-model="bookedVenue"
                required
                maxlength="100"
                placeholder="e.g. Dumpling House"
              />
            </label>
            <div :class="poll?.open ? 'wizard-actions' : 'stack'">
              <button
                v-if="poll?.open"
                type="button"
                class="btn"
                :disabled="actionInFlight"
                @click="cancelVenueEntry"
              >
                Cancel
              </button>
              <button type="submit" class="btn btn-primary" :disabled="actionInFlight || !bookedVenue.trim()">
                Mark as booked
              </button>
            </div>
          </form>
        </template>

        <div v-if="isActiveTable(table.status) && !editingDetails" class="table-secondary-actions">
          <button
            type="button"
            class="btn"
            :disabled="editBusy || actionInFlight"
            @click="openEditDetails"
          >
            Edit details
          </button>
        </div>

        <div v-if="isActiveTable(table.status)" class="cancel-table-area">
          <div v-if="confirmingCancel" class="cancel-confirm-box" role="alert">
            <span class="small">Cancel this table? Guests will be notified.</span>
            <div class="cancel-confirm-actions">
              <button
                type="button"
                class="btn btn-small btn-danger"
                :disabled="actionInFlight"
                @click="act('cancel')"
              >
                {{ actionInFlight ? "Cancelling…" : "Yes, cancel table" }}
              </button>
              <button
                type="button"
                class="btn btn-small"
                :disabled="actionInFlight"
                @click="confirmingCancel = false"
              >
                Keep table
              </button>
            </div>
          </div>
          <button
            v-else
            type="button"
            class="link-btn danger small quiet"
            :disabled="actionInFlight"
            @click="confirmingCancel = true"
          >
            Cancel table
          </button>
        </div>

        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
      </section>

      <!-- 2. Invite Links Card (immediately below main table card) -->
      <section class="card stack">
        <div class="row">
          <strong>Invite links</strong>
          <span v-if="inviteStatusText" class="muted small">{{ inviteStatusText }}</span>
        </div>

        <p v-if="justCreated && activeLinks.length > 0" class="calm-note small" role="status">
          Table ready — copy your invite link below and drop it in your chat.
        </p>

        <ul v-if="links.length > 0" class="list">
          <li v-for="l in links" :key="l.link">
            <div class="share-row">
              <RouterLink
                v-if="l.active"
                class="share-link-label share-link-open"
                :to="`/invite/${l.token}`"
                title="Open guest view"
              >
                {{ l.label || "Invite link" }}
              </RouterLink>
              <span v-else class="share-link-label share-link-inactive">{{ l.label || "Invite link" }}</span>

              <span class="actions">
                <span v-if="!l.active" class="badge">Off</span>
                <button
                  v-if="l.active"
                  type="button"
                  :class="[
                    'copy-btn',
                    {
                      'copy-btn-primary': isPrimaryCopyLink(l) && copied !== l.token,
                      copied: copied === l.token,
                    },
                  ]"
                  @click="copy(l.token)"
                >
                  <svg
                    v-if="copied === l.token"
                    width="13"
                    height="13"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                  </svg>
                  <svg
                    v-else
                    width="13"
                    height="13"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
                    <path d="M3.5 10.5H3a1.5 1.5 0 0 1-1.5-1.5V3A1.5 1.5 0 0 1 3 1.5h6A1.5 1.5 0 0 1 10.5 3v.5" />
                  </svg>
                  <span>{{ copied === l.token ? "Copied" : "Copy" }}</span>
                </button>
                <button
                  v-if="l.active"
                  type="button"
                  class="copy-btn qr-btn"
                  :aria-expanded="qrLink === l.token"
                  :aria-label="`Show QR code for ${l.label || 'Invite link'}`"
                  @click="toggleQr(l.token)"
                >
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <path
                      d="M1 1h6v6H1V1zm1.5 1.5v3h3v-3h-3zM9 1h6v6H9V1zm1.5 1.5v3h3v-3h-3zM1 9h6v6H1V9zm1.5 1.5v3h3v-3h-3zM9 9h2v2H9V9zm4 0h2v2h-2V9zm-2 2h2v2h-2v-2zm-2 2h2v2H9v-2zm4 0h2v2h-2v-2z"
                    />
                  </svg>
                </button>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="l.active"
                  :aria-label="`${l.active ? 'Turn off' : 'Turn on'} ${l.label || 'Invite link'}`"
                  :class="['toggle-switch', { on: l.active }]"
                  :disabled="actionInFlight || togglingLink === l.link"
                  @click="toggleLink(l)"
                >
                  <span class="toggle-knob" aria-hidden="true" />
                </button>
              </span>
            </div>
            <div v-if="qrLink === l.token && l.active && activeQr" class="qr-widget">
              <div class="qr-svg-wrap">
                <svg
                  :viewBox="`0 0 ${activeQr.size + 8} ${activeQr.size + 8}`"
                  role="img"
                  :aria-label="`QR code for ${l.label || 'Invite link'}`"
                >
                  <path :d="activeQr.path" fill="currentColor" />
                </svg>
              </div>
              <div class="qr-widget-meta">
                <strong>{{ l.label || "Invite link" }}</strong>
                <span class="muted small">Scan to open invite</span>
                <button type="button" class="link-btn small" @click="qrLink = null">Close</button>
              </div>
            </div>
          </li>
        </ul>
        <p v-else-if="!canAcceptGuests" class="muted small">No invite links for this table.</p>

        <template v-if="canAcceptGuests">
          <form v-if="links.length === 0" class="row" @submit.prevent="addLink">
            <input
              v-model="newLabel"
              class="input"
              maxlength="80"
              placeholder="Link name, e.g. Dorm group chat"
            />
            <button
              type="submit"
              :class="['btn', 'btn-small', { 'btn-primary': table.status === 'OPEN' }]"
              :disabled="actionInFlight"
            >
              Make link
            </button>
          </form>

          <button
            v-else-if="!addingLink"
            type="button"
            class="btn btn-small link-add-trigger"
            :disabled="actionInFlight"
            @click="startAddingLink"
          >
            + Create a new link
          </button>

          <form v-else class="row" @submit.prevent="addLink">
            <input
              ref="newLinkInputEl"
              v-model="newLabel"
              class="input"
              maxlength="80"
              placeholder="Link name, e.g. Dorm group chat"
              @keydown.escape.prevent="cancelAddingLink"
            />
            <button type="submit" class="btn btn-small" :disabled="actionInFlight">Make link</button>
            <button type="button" class="link-btn small muted" :disabled="actionInFlight" @click="cancelAddingLink">
              Cancel
            </button>
          </form>
        </template>

        <p v-if="linkError" class="error small" role="alert">{{ linkError }}</p>

        <InviteEmailPanel
          v-if="canAcceptGuests"
          :gathering="tableId"
          :table-title="table.title"
          :area="table.area"
          :confirmed-venue="table.confirmedVenue"
          :start-time="table.startTime"
          :end-time="table.endTime"
          :cutoff-time="table.cutoffTime"
          :details="table.details"
          :host-name="hostName"
          :rsvp-reminders-enabled="table.rsvpRemindersEnabled"
          :can-toggle-rsvp-reminders="canAcceptGuests"
          :rsvp-busy="rsvpBusy"
          :rsvp-error="rsvpError"
          @sent="loadLinks()"
          @toggle-rsvp-reminders="toggleRsvpReminders"
          @unauthorized="handleUnauthorized"
        />
      </section>

      </div>

      <div v-if="isActiveTable(table.status)" class="col">
      <!-- 3. Location Poll (before TableRoster) -->
      <TablePoll
        :gathering="tableId"
        :diners="roster ? [roster.host, ...roster.seated] : []"
        :poll="poll"
        :loading="pollLoading"
        :busy="pollBusy"
        :error="pollError"
        :edit-profile-to="profileReturnTo"
        @add="addPollOption"
        @vote="votePollOption"
        @unvote="unvotePollOption"
        @remove="removePollOption"
        @choose-venue="choosePollVenue"
      />

      <!-- 4. Table Roster -->
      <TableRoster
        :roster="roster"
        :loading="rosterLoading"
        :error="rosterError"
        :edit-profile-to="profileReturnTo"
        :can-remove="!table.locked"
        :busy="removingGuest"
        @remove="removeGuest"
      />
      </div>
    </div>

    <section v-else-if="loaded && loadError" class="card stack">
      <RouterLink to="/" class="muted back">← Your tables</RouterLink>
      <p class="error" role="alert">{{ loadError }}</p>
      <button type="button" class="btn" @click="initForTable">Try again</button>
    </section>

    <section v-else-if="loaded" class="card stack">
      <RouterLink to="/" class="muted back">← Your tables</RouterLink>
      <strong>No such table</strong>
      <p class="muted">This table does not exist, or you are not its host. Guests open a table from its share link.</p>
    </section>

    <p v-else class="muted">Loading…</p>

    <p v-if="authState.user" class="muted small">
      Signed in as {{ authState.user.email }} ·
      <RouterLink :to="profileReturnTo" class="link-btn">Dining profile</RouterLink> ·
      <RouterLink :to="settingsReturnTo" class="link-btn">Settings</RouterLink> ·
      <button type="button" class="link-btn" @click="signOut">Sign out</button>
    </p>
  </main>
</template>
