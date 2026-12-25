import { afterEach, describe, expect, it, vi } from "vitest";
import { registrationFor } from "~/features/registration/presenters";

import { conferenceDetails, programDetails } from "./presenters";
import { conference, program } from "./test-fixtures";

it("uses only the registration link resolved for the page", () => {
  const event = program("discussion", "2027-01-23", {
    status: "scheduled",
  });
  const link = {
    href: "https://example.org/register",
    closesAt: event.data.date.getTime(),
  };
  expect(programDetails(event, link).at(-1)?.href).toBe(link.href);
  expect(
    programDetails(event).some(({ term }) => term === "Registration"),
  ).toBe(false);
});

const registrations = new Map([
  [
    "partner",
    {
      title: "Partner",
      draft: false,
      registrationUrl: "https://example.org/conference",
    },
  ],
]);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe.each(["UTC", "America/Los_Angeles"])(
  "conference calendar wording on a %s build",
  (zone) => {
    it("keeps registration through the entire single conference day", () => {
      vi.stubEnv("TZ", zone);
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-09-19T23:59:59.999Z"));
      const event = conference("one-day", "2026-09-19", {
        registration: "partner",
      });
      const details = conferenceDetails(
        event,
        registrationFor(event, registrations),
      );
      expect(details).toContainEqual({
        term: "Registration",
        description: "Register and see full details",
        href: "https://example.org/conference",
        registrationClosesAt: Date.parse("2026-09-20T00:00:00Z"),
      });
    });

    it("uses the effective final day for a multi-day conference", () => {
      vi.stubEnv("TZ", zone);
      vi.useFakeTimers();
      const event = conference("multi-day", "2026-09-18", {
        registration: "partner",
        endDate: new Date("2026-09-20"),
      });
      for (const instant of [
        "2026-09-19T12:00:00Z",
        "2026-09-20T00:00:00Z",
        "2026-09-20T23:59:59.999Z",
      ]) {
        vi.setSystemTime(new Date(instant));
        expect(
          conferenceDetails(event, registrationFor(event, registrations)).at(-1)
            ?.term,
        ).toBe("Registration");
      }
      vi.setSystemTime(new Date("2026-09-21T00:00:00Z"));
      expect(registrationFor(event, registrations)).toBeUndefined();
    });

    it("does not invent a registration destination", () => {
      expect(
        conferenceDetails(conference("unconfirmed", "2026-09-19")),
      ).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ term: "Registration" }),
        ]),
      );
    });
  },
);
