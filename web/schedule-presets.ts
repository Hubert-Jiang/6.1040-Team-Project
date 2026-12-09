export type DurationPreset = "60" | "90" | "120" | "custom";
export type CutoffPreset = "2h" | "4h" | "1d" | "custom";

export const DURATION_CHIPS: readonly { key: DurationPreset; label: string; minutes: number | null }[] = [
  { key: "60", label: "1 hr", minutes: 60 },
  { key: "90", label: "1.5 hrs", minutes: 90 },
  { key: "120", label: "2 hrs", minutes: 120 },
  { key: "custom", label: "Custom", minutes: null },
];

export const CUTOFF_CHIPS: readonly { key: CutoffPreset; label: string; hoursBefore: number | null }[] = [
  { key: "2h", label: "2h before", hoursBefore: 2 },
  { key: "4h", label: "4h before", hoursBefore: 4 },
  { key: "1d", label: "1 day before", hoursBefore: 24 },
  { key: "custom", label: "Custom", hoursBefore: null },
];

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function parseLocalInput(raw: string): Date | null {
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

export function durationMinutesForPreset(preset: DurationPreset): number | null {
  if (preset === "60") return 60;
  if (preset === "90") return 90;
  if (preset === "120") return 120;
  return null;
}

export function cutoffHoursForPreset(preset: CutoffPreset): number | null {
  if (preset === "2h") return 2;
  if (preset === "4h") return 4;
  if (preset === "1d") return 24;
  return null;
}

export function detectDurationPreset(start: Date, end: Date): DurationPreset {
  const diffMins = Math.round((end.getTime() - start.getTime()) / 60_000);
  if (diffMins === 60) return "60";
  if (diffMins === 90) return "90";
  if (diffMins === 120) return "120";
  return "custom";
}

export function detectCutoffPreset(start: Date, cutoff: Date): CutoffPreset {
  const diffMs = start.getTime() - cutoff.getTime();
  if (diffMs === 2 * 3_600_000) return "2h";
  if (diffMs === 4 * 3_600_000) return "4h";
  if (diffMs === 24 * 3_600_000) return "1d";
  return "custom";
}

export function formatSchedulePoint(raw: string): string {
  const date = parseLocalInput(raw);
  if (!date) return "";
  const dayStr = date.toLocaleDateString([], { month: "short", day: "numeric" });
  const timeStr = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `${dayStr}, ${timeStr}`;
}
