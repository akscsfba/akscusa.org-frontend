import type { Page } from "@playwright/test";
import type { PublishedForm } from "~/features/registration/manifest";
import { formatPacificTime } from "~/lib/dates";
import { accessibilityFailures, expect, test, visit } from "./fixtures";
import { pagesURL } from "./servers";

const answers = {
  name: "Example Reader",
  email: "reader@example.org",
  phone: "+1 (408) 555-0100",
  organization: "Community Library",
  food_preference: "Meat",
  heard_about: "A friend",
};
const symposiumId = "aksc-2027-winter-symposium";
const symposiumPath = "/programs/jan-2027-symposium/";

async function beforeDeadline(page: Page) {
  const forms = await page.request.get("/program-registration.json");
  const events: Record<string, PublishedForm> = await forms.json();
  const event = events[symposiumId];
  test.skip(!event, "The symposium is no longer accepting registrations.");
  expect(event).toMatchObject({
    path: symposiumPath,
    closesAt: expect.any(Number),
  });
  await page.clock.setFixedTime(new Date(event.closesAt - 60_000));
  return event;
}

async function expectStatusInView(page: Page) {
  const status = page.locator("#registration-status");
  await expect(status).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      status.evaluate((element) => {
        const { top, left, width } = element.getBoundingClientRect();
        return element.contains(
          document.elementFromPoint(left + width / 2, top + 1),
        );
      }),
    )
    .toBe(true);
}

test("the first referral choice stays clickable over the sticky header", async ({
  page,
}) => {
  await beforeDeadline(page);
  await visit(page, symposiumPath);
  const referral = page.getByLabel("How did you hear about this event?");
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 768 });
    await referral.evaluate((el) =>
      window.scrollBy(0, el.getBoundingClientRect().top - 420),
    );
    await referral.click();
    const first = page.getByRole("option", { name: "A friend" });
    await expect(first).toBeInViewport();
    await first.click();
    await expect(referral).toHaveText("A friend");
  }
});

test("a dropdown near the bottom shows a full choice at 200% text", async ({
  page,
}) => {
  await beforeDeadline(page);
  await visit(page, symposiumPath);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const food = page.getByRole("combobox", {
    name: "Food preference",
    exact: true,
  });
  for (const [width, height] of [
    [320, 480],
    [375, 667],
  ]) {
    await page.setViewportSize({ width, height });
    await food.evaluate((el) =>
      window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 12),
    );
    await food.click();
    const first = page.getByRole("option", { name: "Vegetarian" });
    await expect(first).toBeInViewport({ ratio: 1 });
    await first.click();
    await expect(food).toHaveText("Vegetarian");
  }
});

test("a long credit leaves room for the book cover at 200% text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await visit(page, symposiumPath);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page.locator(".programme [data-poster-open]").nth(1).press("Enter");
  const stage = page.getByRole("region", { name: "Artwork" });
  await expect(stage).toBeVisible();
  await page.getByRole("button", { name: "Zoom in" }).click();
  expect(await stage.evaluate((el) => el.clientHeight)).toBeGreaterThanOrEqual(
    192,
  );
  await expect(stage.getByRole("img")).toBeInViewport();
});

test("the symposium flyer and book covers share one in-page viewer", async ({
  page,
}) => {
  await visit(page, symposiumPath);
  const poster = page.locator("article .poster__open");
  await expect(poster).toBeInViewport();
  const covers = page.locator(".programme [data-poster-open]");
  await expect(covers).toHaveCount(6);
  await expect(poster).toHaveAttribute("href", /winter-symposium-flyer\.jpeg$/);
  for (const trigger of [poster, covers.first()]) {
    await trigger.focus();
    await trigger.press("Enter");
    const dialog = page.locator("dialog.poster-viewer[open]");
    await expect(dialog).toHaveCount(1);
    await expect(dialog.locator("img")).toHaveJSProperty(
      "src",
      await trigger.evaluate((link: HTMLAnchorElement) => link.href),
    );
    await expect
      .poll(() =>
        dialog
          .locator("img")
          .evaluate(
            (img) => img instanceof HTMLImageElement && img.naturalWidth > 0,
          ),
      )
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
  await poster.click();
  await page.mouse.click(2, 300);
  await expect(page.locator("dialog.poster-viewer[open]")).toHaveCount(0);
  await expect(poster).toBeFocused();
});

test("the flyer zooms, scrolls and reopens fitted to the screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await visit(page, symposiumPath);
  const poster = page.locator("article .poster__open");
  await poster.click();
  const dialog = page.getByRole("dialog", { name: "Image viewer" });
  const stage = dialog.getByRole("region", { name: "Artwork" });
  const image = stage.getByRole("img");
  const zoom = dialog.getByRole("button", { name: "Zoom in" });
  await expect(zoom).toBeEnabled();
  await zoom.press("Enter");
  const fit = dialog.getByRole("button", { name: "Fit to screen" });
  await expect(fit).toBeVisible();
  await expect
    .poll(() => stage.evaluate((el) => el.scrollLeft > 0 && el.scrollTop > 0))
    .toBe(true);
  await stage.focus();
  await stage.press("Home");
  await expect.poll(() => stage.evaluate((el) => el.scrollTop)).toBe(0);
  await fit.click();
  await expect(zoom).toBeVisible();
  await image.click();
  await expect(fit).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(poster).toBeFocused();
  await poster.click();
  await expect(zoom).toBeEnabled();
  await expect(stage).not.toHaveAttribute("data-zoomed");
});

test("an open event page removes signup at the deadline without a reload", async ({
  page,
}) => {
  const event = await beforeDeadline(page);
  await page.clock.install({ time: new Date(event.closesAt - 60_000) });
  await visit(page, symposiumPath);
  await expect(page.locator("#register")).toBeVisible();
  await page.clock.fastForward(60_000);
  await expect(
    page.locator('#register, a[href="#register"], [data-registration-until]'),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "View schedule" })).toBeVisible();
});

test("an event without signup has no form and rejects direct requests", async ({
  page,
}) => {
  const program = "periyar-147th-birth-anniversary-celebration";
  await visit(page, `/programs/${program}/`);
  await expect(page.locator("#program-registration")).toHaveCount(0);
  const result = await page.request.post(
    `${pagesURL}/api/program-registration`,
    {
      headers: { Origin: pagesURL },
      form: { program, ...answers },
    },
  );
  expect(result.status()).toBe(410);
});

test("Programs opens the winter symposium and registration can be retried", ({
  page,
}) => register(page, false));
test("Registration recovers after losing the verification response", ({
  page,
}) => register(page, true));

async function register(page: Page, lostResponse: boolean) {
  const event = await beforeDeadline(page);
  expect(event.questions.filter((q) => q.required).map((q) => q.key)).toEqual([
    "name",
    "email",
    "food_preference",
    "heard_about",
  ]);
  expect(event.agenda).toHaveLength(7);
  expect(event.agenda?.flat()).toEqual(
    expect.arrayContaining([
      "Introduction",
      "Edited by Sukhadeo Thorat and Narender Kumar",
      "Dr. Babasaheb Ambedkar: Life & Mission",
      "Conclusion",
    ]),
  );
  await visit(page, "/programs/");
  await page.locator(`a[href="${symposiumPath}"]`).first().click();
  await page
    .locator('#program-registration button[type="submit"]:enabled')
    .waitFor();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("[data-registration-notice] + strong")).toHaveText(
    "In-person only",
  );
  await expect(page.locator("#register")).not.toContainText("In-person only");
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  await page.evaluate(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  const schedule = page.getByRole("link", { name: "View schedule" });
  await schedule.click();
  const heading = page.locator(".programme h2:target");
  await expect(heading).toBeInViewport();
  await expect(page.locator("#register")).toHaveCount(1);
  expect(
    await heading.evaluate((element) => {
      const form = document.querySelector("#register");
      return (
        form &&
        form.getBoundingClientRect().bottom <=
          element.getBoundingClientRect().top
      );
    }),
  ).toBe(true);
  await page.locator('article a[href="#register"]').click();
  await expect(page.locator("#program-registration")).toBeInViewport();
  await expect(page.locator("#program-registration time")).toContainText(
    formatPacificTime(new Date(event.closesAt)),
  );
  expect(await accessibilityFailures(page)).toEqual([]);

  let attempts = 0;
  let lostRequestId: string | undefined;
  await page.route(
    "https://challenges.cloudflare.com/turnstile/v0/api.js**",
    (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: `
      let checks = 0;
      window.turnstile = {
        render(container, options) {
          options.callback(options.action + '-token-' + ++checks);
          return 'widget';
        },
        remove() {}
      };
    `,
      }),
  );
  const verification = Promise.withResolvers<void>();
  await page.route("**/api/program-registration", async (route) => {
    const body = route.request().postData();
    if (attempts < 3) expect(body).toContain(`send-token-${attempts + 1}`);
    else expect(body).not.toContain("cf-turnstile-response");
    if (lostResponse && attempts === 4) {
      const requestId = body?.match(
        /name="requestId"\r\n\r\n([a-f0-9-]{36})/,
      )?.[1];
      expect(requestId).toBeTruthy();
      if (!lostRequestId) {
        lostRequestId = requestId;
        return route.abort();
      }
      expect(requestId).toBe(lostRequestId);
      return route.fulfill({
        status: 204,
        headers: { "X-Registration-Status": "duplicate" },
      });
    }
    const status = [503, 202, 429, 422, 204][attempts++];
    if (status === 422) await verification.promise;
    return route.fulfill({
      status,
      headers: status === 204 ? { "X-Registration-Email": "sent" } : {},
    });
  });
  const email = page.getByRole("textbox", { name: "Your email", exact: true });
  const name = page.getByRole("textbox", { name: "Your name", exact: true });
  const submit = page.getByRole("button", { name: "Send verification code" });
  await name.fill("   ");
  await email.fill(answers.email);
  await submit.click();
  await expect(name).toBeFocused();
  await expect(name).toHaveJSProperty(
    "validationMessage",
    "Enter your full name.",
  );
  await name.fill(answers.name);
  const phone = page.getByLabel("Phone", { exact: true });
  await expect(
    page
      .locator("#registration-answers label:visible")
      .filter({ hasText: "*" }),
  ).toHaveCount(4);
  await expect(phone).not.toHaveAttribute("required");
  await phone.fill("555-0100");
  await submit.click();
  await expect(phone).toBeFocused();
  await expect(page.getByText(/Enter a 10-digit US number/)).toBeVisible();
  await phone.fill(lostResponse ? answers.phone : "");
  const organization = page.getByRole("textbox", {
    name: "Name of your organization",
    exact: true,
  });
  await expect(organization).not.toHaveAttribute("required");
  await expect(page.getByText(/Enter “None”/)).toHaveCount(0);
  if (lostResponse) await organization.fill(answers.organization);
  const food = page.getByRole("combobox", {
    name: "Food preference",
    exact: true,
  });
  await submit.click();
  await expect(food).toBeFocused();
  await expect(food).toHaveAttribute("aria-invalid", "true");
  await food.press("Enter");
  await expect(page.getByRole("option")).toHaveText([
    "Vegetarian",
    "Meat",
    "No food",
  ]);
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(food).toHaveText(answers.food_preference);
  const referral = page.getByLabel("How did you hear about this event?");
  await referral.click();
  await page.getByRole("option", { name: "Other", exact: true }).click();
  const detail = page.getByLabel("Where did you hear about this event?");
  await submit.click();
  await expect(detail).toBeFocused();
  await expect(detail).toHaveAttribute("aria-invalid", "true");
  await detail.fill("Library group");
  await referral.click();
  await page.getByRole("option", { name: answers.heard_about }).click();
  await expect(detail).toBeHidden();
  await expect(detail).toBeDisabled();
  await expect(
    page.locator("#program-registration [required]:enabled"),
  ).toHaveCount(4);
  await page.setViewportSize({ width: 375, height: 667 });
  await submit.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#registration-status")).toContainText(
    "unavailable",
  );
  await expectStatusInView(page);
  await expect(email).toHaveValue("reader@example.org");
  await expect(submit).toBeFocused();
  await submit.click();
  const code = page.getByLabel("Email verification code");
  const verify = page.getByRole("button", {
    name: "Verify and register",
  });
  await expect(code).toBeFocused();
  await page.setViewportSize({ width: 320, height: 480 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.locator("#registration-status")).toContainText("Wait");
  await expectStatusInView(page);
  await code.fill("12");
  await verify.click();
  await expect(code).toHaveAttribute("aria-invalid", "true");
  const error = page.locator("#code-error");
  await expect(error).toContainText("six digits");
  await code.fill("123456");
  await expect(error).toBeEmpty();
  await page.setViewportSize(
    lostResponse ? { width: 375, height: 667 } : { width: 320, height: 480 },
  );
  expect(await code.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  expect(await verify.evaluate((el) => el.clientHeight)).toBeLessThan(180);
  await verify.click();
  try {
    await expect(organization).toBeDisabled();
    await expect(food).toBeDisabled();
    await expect(code).not.toBeEditable();
  } finally {
    verification.resolve();
  }
  await expect(error).toContainText("incorrect");
  await expect(code).toHaveAccessibleDescription(/incorrect/);
  await expect(error).toBeInViewport({ ratio: 1 });
  await expect(code).toBeInViewport({ ratio: 1 });
  await expect(organization).toBeEditable();
  await expect(food).toBeEnabled();
  await expect(code).toBeFocused();
  await code.fill("012345");
  await expect(error).toBeEmpty();
  await page.evaluate(() =>
    document.documentElement.style.removeProperty("font-size"),
  );
  await page.setViewportSize({ width: 1366, height: 768 });
  await verify.click();
  if (lostResponse) {
    await expect(page.locator("#registration-status")).toContainText(
      "connection",
    );
    await verify.click();
    await expect(page.locator("#registration-status")).toHaveText(
      "You’re already registered.",
    );
  } else {
    await expect(page.locator("#registration-status")).toHaveText(
      "You’re registered. We’ve emailed you the event details.",
    );
  }
  await expect(verify).toBeHidden();
  await expectStatusInView(page);
  await expect(page.locator("#registration-contact a")).toHaveAttribute(
    "href",
    "/contact/",
  );
  await expect(page.locator("[data-registration-notice]")).toHaveCount(0);
  await expect(page.getByText("In-person only", { exact: true })).toBeVisible();

  await page.clock.setFixedTime(new Date(event.closesAt));
  await page.reload();
  await expect(
    page.locator('#register, a[href="#register"], [data-registration-until]'),
  ).toHaveCount(0);
  await expect(page.getByText("In-person only", { exact: true })).toHaveCount(
    0,
  );
}
