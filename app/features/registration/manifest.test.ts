import { expect, it } from "vitest";
import { registrationManifest } from "./manifest";
import type { RegistrationForm } from "./presenters";

const form: RegistrationForm = {
  id: "volunteer-orientation",
  path: "/volunteer/",
  eventTitle: "Volunteer orientation",
  date: "June 1, 2027",
  closesAt: Date.parse("2027-06-01T16:00:00Z"),
  questions: [
    {
      key: "member_id",
      label: "Member ID",
      type: "text",
      required: true,
      primaryKey: true,
      options: [],
    },
  ],
};

it("publishes the event details needed to confirm a standalone registration", () => {
  expect(registrationManifest([undefined, form])).toEqual({
    [form.id]: {
      path: form.path,
      eventTitle: form.eventTitle,
      date: form.date,
      closesAt: form.closesAt,
      questions: form.questions,
    },
  });
});

it("rejects conflicting form IDs instead of sharing an attendee list", () => {
  expect(() =>
    registrationManifest([form, { ...form, path: "/another-page/" }]),
  ).toThrow("Duplicate registration ID");
});
