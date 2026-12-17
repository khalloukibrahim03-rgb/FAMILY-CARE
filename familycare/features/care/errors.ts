// Care module (check-ins + requests): server error → i18n key mapping.
import type { StringKey } from "@/shared/i18n";

export function mapCareError(error: unknown): StringKey {
  const err = error as { message?: string; code?: string } | null;
  const message = err?.message ?? "";
  if (err?.code === "23505" || /once_per_day|duplicate key|unique/i.test(message)) {
    return "care.error.alreadyCheckedIn";
  }
  if (/daily_checkins_note_check/i.test(message)) return "care.error.noteTooLong";
  if (/care_requests_details_check/i.test(message)) return "care.error.detailsTooLong";
  return "common.error";
}
