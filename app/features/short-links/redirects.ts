export const shortCodePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const site = "https://akscusa.org";

// Keep pasted AKSC links on the current host in dev and Pages previews.
export function shortLinkDestination(value: string): string | undefined {
  if (
    !/^(?:https?:\/\/[^/]|\/(?!\/))/i.test(value) ||
    /[\s\\\p{Cc}]/u.test(value)
  )
    return;
  try {
    const url = new URL(value, site);
    if (url.username || url.password) return;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (host !== "akscusa.org" && host !== "www.akscusa.org") return url.href;
    if (
      url.port ||
      url.pathname.includes("//") ||
      /^\/(?:admin|404)(?:\/|$)/i.test(url.pathname)
    )
      return;
    if (
      /\/(?:\.|%2e){1,2}(?:\/|[?#]|$)/i.test(value) ||
      /%2f|%5c/i.test(url.pathname)
    )
      return;
    const path = url.pathname.replace(/\/?$/, "/");
    return path + url.search + url.hash;
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return;
  }
}

export function isShortLinkDestination(value: string): boolean {
  return shortLinkDestination(value) !== undefined;
}

export interface ShortLink {
  code: string;
  destination: string;
}

export function shortLinkLocation(destination: string, search: string): string {
  const url = new URL(destination, site);
  // Pages forwards the incoming query only when the destination has none.
  if (!url.search) url.search = search;
  return destination.startsWith("/")
    ? url.pathname + url.search + url.hash
    : url.href;
}

export function shortLinkRules(links: readonly ShortLink[]): string {
  // Pages allows 2,000 static rules; each code has a trailing-slash alias.
  if (links.length > 1_000) {
    throw new Error(
      "Short links exceed Cloudflare Pages' 2,000 redirect limit.",
    );
  }
  const codes = new Set<string>();
  for (const { code } of links) {
    if (codes.has(code)) throw new Error(`Duplicate short link: ${code}`);
    codes.add(code);
  }
  return links
    .map(({ code, destination }) => {
      const target = shortLinkDestination(destination);
      if (!shortCodePattern.test(code) || !target) {
        throw new Error(`Invalid short link: ${code} -> ${destination}`);
      }
      if (
        target.startsWith("/") &&
        codes.has(new URL(target, site).pathname.slice(1, -1))
      ) {
        throw new Error(
          `Short link /${code} points to another short link. Use the final page URL instead.`,
        );
      }
      return `/${code} ${target} 302\n/${code}/ ${target} 302\n`;
    })
    .join("");
}
