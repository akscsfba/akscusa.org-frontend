import {
  accessibilityFailures,
  expect,
  publishedPaths,
  representativePaths,
  test,
  visit,
} from "./fixtures";

test("helpline uses its new route at every screen size", async ({ page }) => {
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await visit(page, "/helpline");
    await expect(page.locator("main h1")).toContainText("Anti-Caste Helpline");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://akscusa.org/helpline/",
    );
    await expect(page.locator('a[href^="/anti-caste-helpline"]')).toHaveCount(
      0,
    );
    const layout = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width + 1);
  }
});

test.describe("published pages", () => {
  test.describe.configure({ mode: "parallel" });

  // Start the two more expensive widths first so neither worker waits at the end.
  for (const width of [1440, 320, 375, 768]) {
    const audit = width === 320 || width === 1440;
    test(`layout${audit ? " and accessibility" : ""} at ${width}px`, async ({
      page,
      browserName,
    }) => {
      test.setTimeout(audit ? 240_000 : 120_000);
      const paths = await publishedPaths(page);
      const representatives = new Set(representativePaths(paths));
      const inspected = browserName === "chromium" ? paths : representatives;
      await page.setViewportSize({ width, height: 900 });

      for (const path of inspected) {
        await visit(page, path);
        const layout = await page.evaluate(() => {
          const ids = [...document.querySelectorAll("[id]")].map(
            (element) => element.id,
          );
          return {
            mains: document.querySelectorAll("main").length,
            headings: document.querySelectorAll("h1").length,
            width: document.documentElement.clientWidth,
            scrollWidth: document.documentElement.scrollWidth,
            duplicateIds: ids.filter((id, index) => ids.indexOf(id) !== index),
          };
        });
        expect.soft(layout.mains, path).toBe(1);
        expect.soft(layout.headings, path).toBe(1);
        expect
          .soft(layout.scrollWidth, path)
          .toBeLessThanOrEqual(layout.width + 1);
        expect.soft(layout.duplicateIds, path).toEqual([]);
        // Run axe after measuring the untouched page, without a second navigation.
        if (width === 1440 || (width === 320 && representatives.has(path))) {
          expect.soft(await accessibilityFailures(page), path).toEqual([]);
        }
      }
    });
  }
});

test("representative pages reflow with 200 percent text", async ({ page }) => {
  test.setTimeout(90_000);
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      "/helpline/",
      "/book-readings/",
      "/who-said-what/",
    ]) {
      await visit(page, path);
      await page.addStyleTag({
        content: "html { font-size: 200% !important; }",
      });
      const layout = await page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        const meetingLinks =
          document
            .getElementById("meeting-terms")
            ?.closest("section")
            ?.querySelectorAll("dd a") ?? [];
        return {
          width,
          scrollWidth: document.documentElement.scrollWidth,
          clippedMeetingLinks: [...meetingLinks]
            .filter((link) => {
              const bounds = link.getBoundingClientRect();
              return (
                bounds.left < -1 ||
                bounds.right > width + 1 ||
                link.scrollWidth > link.clientWidth + 1 ||
                link.scrollHeight > link.clientHeight + 1
              );
            })
            .map((link) => link.textContent?.trim()),
        };
      });
      expect
        .soft(layout.scrollWidth, `${path} at ${width}px with 200% text`)
        .toBeLessThanOrEqual(layout.width + 1);
      expect
        .soft(
          layout.clippedMeetingLinks,
          `${path} meeting links at ${width}px with 200% text`,
        )
        .toEqual([]);
    }
  }
});

test("unknown routes return a branded 404 with recovery links", async ({
  page,
}) => {
  const response = await page.goto("/quality-gate-missing-page/", {
    waitUntil: "domcontentloaded",
  });
  expect(response?.status()).toBe(404);
  await expect(page.locator("main h1")).toContainText("This page is not here");
  await expect(page.locator('main a[href="/helpline/"]')).toHaveCount(1);
});

test("the testimony action reaches the existing submission form", async ({
  page,
}) => {
  await visit(page, "/testimonies-of-practice-of-caste-in-the-usa/");
  await expect(
    page.getByRole("link", { name: "Share your testimony", exact: true }),
  ).toHaveAttribute("href", "https://bit.ly/CasteInUsa");
});

test("sharing metadata names the actual page and a local brand image", async ({
  page,
}) => {
  await visit(page, "/");
  const title = await page.title();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    title,
  );
  const canonical = await page
    .locator('link[rel="canonical"]')
    .getAttribute("href");
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    canonical ?? "",
  );
  const image = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  expect(image).toBeTruthy();
  const response = await page.request.get(new URL(image ?? "").pathname);
  await expect(response).toBeOK();
});
