import { expect, it } from "vitest";
import { program } from "./test-fixtures";
import { programRegistration } from "~/features/programs/presenters";
import { registrationManifest } from "~/features/registration/manifest";
import { registrationSettings } from "~/schemas/registration";

it("resolves a table collision without changing either public path", () => {
  const settings = {
    registrationClosesAt: new Date("2099-01-22T16:00:00Z"),
    registrationTableSuffix: "winter-2099",
  };
  const first = program("winter", "2099-01-23", {
    ...settings,
    status: "scheduled",
  });
  const second = program("workshop", "2099-01-23", {
    ...settings,
    status: "scheduled",
  });
  const forms = () =>
    registrationManifest([
      programRegistration(first)?.form,
      programRegistration(second)?.form,
    ]);
  expect(forms).toThrow("Duplicate registration ID");
  second.data.registrationTableSuffix = "workshop-2099";
  expect(forms()["workshop-2099"].path).toBe("/programs/workshop/");
});

it("rejects unsafe suffixes and treats blank CMS values as unset", () => {
  expect(
    registrationSettings.safeParse({ registrationTableSuffix: "bad suffix" })
      .success,
  ).toBe(false);
  expect(
    registrationSettings.parse({ registrationTableSuffix: "" })
      .registrationTableSuffix,
  ).toBeUndefined();
});
