// Time helpers — pure and testable. Compact, locale-neutral labels.
export function utcToday(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export function utcDayStartIso(d: Date = new Date()): string {
  return `${utcToday(d)}T00:00:00.000Z`;
}

// Validate a calendar date without accepting rollover dates such as 2026-02-30.
export function isValidDateString(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Expand a yearly family event into calendar occurrences.
 * Shows the previous year's occurrence for context and the next two years.
 * Feb 29 events are shown only in leap years rather than silently shifting dates.
 */
export function yearlyOccurrences(
  eventDate: string,
  recurrence: "none" | "yearly",
  today: string,
): string[] {
  if (!isValidDateString(eventDate) || !isValidDateString(today)) return [];
  if (recurrence === "none") return [eventDate];

  const eventYear = Number(eventDate.slice(0, 4));
  const currentYear = Number(today.slice(0, 4));
  const monthDay = eventDate.slice(4);
  const firstYear = Math.max(eventYear, currentYear - 1);
  const lastYear = currentYear + 2;
  const occurrences: string[] = [];

  for (let year = firstYear; year <= lastYear; year += 1) {
    const occurrence = `${String(year).padStart(4, "0")}${monthDay}`;
    if (isValidDateString(occurrence)) occurrences.push(occurrence);
  }
  return occurrences;
}

// "now" | "5m" | "3h" | "2d" | "Mar 7"
export function relativeTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.max(0, Math.floor((now.getTime() - then) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

// "14:05"-style local clock time for check-in confirmations.
export function clockTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

// 42 → "0:42"; 387 → "6:27"
export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "";
  }
  const s = Math.floor(totalSeconds);
  const minutes = Math.floor(s / 60);
  const rest = s % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

// Task due dates are plain YYYY-MM-DD strings in UTC.
export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Advance a due date by its recurrence; null recurrence → null.
export function nextDueDate(
  dueDate: string | null,
  recurrence: "daily" | "weekly" | "monthly" | null,
): string | null {
  if (!recurrence) return null;
  const base = dueDate ?? utcToday();
  if (recurrence === "daily") return addDaysIso(base, 1);
  if (recurrence === "weekly") return addDaysIso(base, 7);
  // monthly: add one month, clamping the day (Jan 31 → Feb 28)
  const d = new Date(`${base}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return null;
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const daysInMonth = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, daysInMonth));
  return d.toISOString().slice(0, 10);
}

// "Dec 7"
export function formatDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}
