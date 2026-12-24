import { expect, it } from "vitest";
import { registrationRedirect, sitekey } from "./turnstile";

it("keeps production registration on the canonical host without redirecting previews", () => {
  const pages = "akscusa-org-frontend.pages.dev";
  const path = "/programs/aksc-2027-winter-symposium/?from=flyer#register";
  const canonical = new URL(`https://akscusa.org${path}`);
  const preview = new URL(`https://branch.${pages}${path}`);
  expect(registrationRedirect(new URL(`https://${pages}${path}`))).toBe(
    canonical.href,
  );
  expect(registrationRedirect(canonical)).toBeUndefined();
  expect(registrationRedirect(preview)).toBeUndefined();
  expect(sitekey(preview.hostname)).not.toBe(sitekey(canonical.hostname));
  expect(sitekey(pages)).toBe(sitekey(canonical.hostname));
});
