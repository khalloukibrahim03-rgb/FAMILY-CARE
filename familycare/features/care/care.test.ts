// Council + care error mapping and care validation schemas.
import { mapCareError } from "./errors";
import {
  CARE_REQUEST_TYPES,
  careRequestSchema,
  checkinNoteSchema,
} from "@/features/council/schemas";

describe("mapCareError", () => {
  it("maps the once-per-day unique violation", () => {
    expect(
      mapCareError({ code: "23505", message: "duplicate key value violates unique constraint" }),
    ).toBe("care.error.alreadyCheckedIn");
    expect(mapCareError({ message: "relation daily_checkins_once_per_day" })).toBe(
      "care.error.alreadyCheckedIn",
    );
  });

  it("maps note and details length violations", () => {
    expect(
      mapCareError({ message: 'check constraint "daily_checkins_note_check"' }),
    ).toBe("care.error.noteTooLong");
    expect(
      mapCareError({ message: 'check constraint "care_requests_details_check"' }),
    ).toBe("care.error.detailsTooLong");
  });

  it("falls back to a generic error", () => {
    expect(mapCareError({ message: "network down" })).toBe("common.error");
    expect(mapCareError(null)).toBe("common.error");
  });
});

describe("careRequestSchema", () => {
  it("accepts a valid request", () => {
    expect(
      careRequestSchema.safeParse({ requestType: "call", details: "Miss you!" }).success,
    ).toBe(true);
  });

  it("rejects unknown request types", () => {
    expect(
      careRequestSchema.safeParse({ requestType: "vacation", details: "" }).success,
    ).toBe(false);
  });

  it("rejects details over 1000 characters with the mapped key", () => {
    const result = careRequestSchema.safeParse({
      requestType: CARE_REQUEST_TYPES[0],
      details: "x".repeat(1001),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("care.error.detailsTooLong");
    }
  });
});

describe("checkinNoteSchema", () => {
  it("accepts short notes and rejects over 500 characters", () => {
    expect(checkinNoteSchema.safeParse("Had a nice walk").success).toBe(true);
    expect(checkinNoteSchema.safeParse("x".repeat(501)).success).toBe(false);
  });
});
