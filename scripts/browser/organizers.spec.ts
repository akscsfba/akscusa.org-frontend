import { expect, test, visit } from "./fixtures";
import { pagesURL } from "./servers";

test("local preview does not offer a blocked sign-in or request attendee data", async ({
  page,
}) => {
  const paths: string[] = [];
  await page.route("**/api/**", (route) => {
    paths.push(new URL(route.request().url()).pathname);
    return route.fulfill({
      status: 403,
      json: { error: "Use the main site." },
    });
  });
  await visit(page, "/registrations/");
  await expect(page.getByRole("status")).toContainText("sample data only");
  await expect(page.getByText("Sample attendee")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with GitHub" }),
  ).toBeHidden();
  expect(paths).toEqual(["/api/registrations/"]);
});

test("Pages refuses organizer requests outside the canonical domain", async ({
  request,
}) => {
  for (const path of [
    "registrations/",
    "registrations/conference~past",
    "organizers/",
    "auth/logout",
  ]) {
    const response = await request.fetch(`${pagesURL}/api/${path}`, {
      method: path === "auth/logout" ? "POST" : "GET",
    });
    expect(response.status(), path).toBe(403);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
  for (const path of [
    "/api/auth/github/login",
    "/callback?state=organizer.test",
  ]) {
    const response = await request.get(`${pagesURL}${path}`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    expect(response.headers().location).toBe("/registrations/");
  }
});

test("admins can still revoke access when events are unavailable", async ({
  page,
}) => {
  const user = { github_id: 1, github_login: "admin-user", role: "admin" };
  const revision = "b".repeat(32);
  await page.route("**/api/registrations/", (route) =>
    route.fulfill({ json: { user, events: [], catalogUnavailable: true } }),
  );
  await page.route("**/api/organizers/", (route) =>
    route.fulfill({
      json: [
        {
          github_id: 2,
          github_login: "helper",
          role: "organizer",
          revision,
          events: ["past"],
        },
      ],
    }),
  );
  await visit(page, "/registrations/");
  await expect(page.getByText(/Events could not be loaded/)).toBeVisible();
  await page.getByText("Manage access").click();
  page.once("dialog", (dialog) => dialog.accept());
  const request = page.waitForRequest((r) => r.method() === "POST");
  await page.getByRole("button", { name: "Revoke access for @helper" }).click();
  expect((await request).postDataJSON()).toEqual({
    action: "revoke",
    id: 2,
    revision,
  });
});

test("admins can review registrations and assign an event on small and large screens", async ({
  page,
}) => {
  const user = { github_id: 1, github_login: "admin-user", role: "admin" };
  const event = { id: "conference~workshop", title: "Community workshop" };
  let saved: unknown;
  let memberRequests = 0;
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/registrations/")
      return route.fulfill({
        json: { user, events: [event] },
      });
    if (path === "/api/organizers/") {
      if (request.method() === "GET") {
        memberRequests++;
        return route.fulfill({ json: [{ ...user, events: [] }] });
      }
      const body = request.postDataJSON();
      if (body.action === "save") saved = body;
      return route.fulfill({ json: { id: 2, login: "helper" } });
    }
    expect(path).toBe(`/api/registrations/${event.id}`);
    return route.fulfill({
      json: {
        columns: ["Name", "Email"],
        rows: [["2026-12-01 12:00:00", "<Reader>", "reader@example.org"]],
        next: null,
      },
    });
  });
  await visit(page, "/registrations/");
  await expect(page.getByRole("cell", { name: "<Reader>" })).toBeVisible();
  expect(memberRequests).toBe(0);
  await page.getByText("Manage access").click();
  await page.getByLabel("GitHub username").fill("helper");
  await page.getByRole("button", { name: "Find account" }).click();
  await page.getByRole("checkbox", { name: /Community workshop/ }).check();
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(
      await page
        .locator("h1")
        .evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
  }
  await page.getByRole("button", { name: "Save access" }).click();
  await expect
    .poll(() => saved)
    .toEqual({
      action: "save",
      revision: null,
      id: 2,
      login: "helper",
      role: "organizer",
      events: [event.id],
    });
});
