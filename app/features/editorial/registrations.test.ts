import { expect, it, vi } from "vitest";
import { conference, program } from "./test-fixtures";
import { registrationFor } from "~/features/registration/presenters";
import { registrationManifest } from "~/features/registration/manifest";
import { registrationSettings } from "~/schemas/registration";

const settings = registrationSettings.parse({
  title: "Winter signups",
  registrationClosesAt: "2099-01-22T16:00:00Z",
  registrationQuestions: [
    { key: "email", label: "Email", type: "text", format: "email" },
  ],
});
const formsById = new Map([["winter", settings]]);

it("omits closed forms and past events from the published manifest", () => {
  const event = program("workshop", "2099-01-23", {
    status: "scheduled",
    registration: "winter",
  });
  const past = program("past", "2099-01-21", {
    status: "scheduled",
    registration: "winter",
  });
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2099-01-22T15:59:59Z"));
    expect(registrationFor(event, formsById)?.form).toBeDefined();
    expect(registrationFor(past, formsById)).toBeUndefined();
    vi.setSystemTime(new Date("2099-01-22T16:00:00Z"));
    expect(
      registrationManifest([registrationFor(event, formsById)?.form]),
    ).toEqual({});
  } finally {
    vi.useRealTimers();
  }
});

it("only opens registration for a linked, published form on a scheduled program", () => {
  const event = program("workshop", "2099-01-23", { status: "scheduled" });
  expect(registrationFor(event, formsById)).toBeUndefined();
  event.data.registration = "winter";
  expect(registrationFor(event, new Map())).toBeUndefined();
  expect(registrationFor(event, formsById)?.form).toMatchObject({
    id: "workshop",
    path: "/programs/workshop/",
    eventTitle: "workshop",
    questions: settings.registrationQuestions,
  });
  event.data.status = "concluded";
  expect(registrationFor(event, formsById)).toBeUndefined();
});

it("keeps conference signups separate from programs with the same slug", () => {
  const event = conference("workshop", "2099-01-23", {
    registration: "winter",
  });
  expect(registrationFor(event, formsById)?.form).toMatchObject({
    id: "conference~workshop",
    path: "/conferences/workshop/",
  });
});

it("resolves a table collision without changing either public path", () => {
  const registrations = new Map([
    ["first", { ...settings, registrationTableSuffix: "winter-2099" }],
    ["second", { ...settings, registrationTableSuffix: "winter-2099" }],
  ]);
  const first = program("winter", "2099-01-23", {
    registration: "first",
    status: "scheduled",
  });
  const second = program("workshop", "2099-01-23", {
    registration: "second",
    status: "scheduled",
  });
  const forms = () =>
    registrationManifest([
      registrationFor(first, registrations)?.form,
      registrationFor(second, registrations)?.form,
    ]);
  expect(forms).toThrow("Duplicate registration ID");
  registrations.set("second", {
    ...settings,
    registrationTableSuffix: "workshop-2099",
  });
  expect(forms()["workshop-2099"].path).toBe("/programs/workshop/");
});

it("rejects unsafe suffixes and treats blank CMS values as unset", () => {
  expect(
    registrationSettings.safeParse({
      ...settings,
      registrationTableSuffix: "bad suffix",
    }).success,
  ).toBe(false);
  expect(
    registrationSettings.parse({ ...settings, registrationTableSuffix: "" })
      .registrationTableSuffix,
  ).toBeUndefined();
});

it("requires one registration destination before publishing", () => {
  expect(registrationSettings.safeParse({ title: "Empty" }).success).toBe(
    false,
  );
  expect(
    registrationSettings.safeParse({
      ...settings,
      registrationUrl: "https://example.org",
    }).success,
  ).toBe(false);
});
