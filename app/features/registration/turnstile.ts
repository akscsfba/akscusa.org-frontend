interface Turnstile {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      size: "compact" | "flexible";
      theme: "light";
      retry: "never";
      "response-field": false;
      callback: (token: string) => void;
      "error-callback": () => void;
      "expired-callback": () => void;
      "timeout-callback": () => void;
    },
  ): string;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const pagesHost = "akscusa-org-frontend.pages.dev";

// The bare Pages domain runs production, but its hostname belongs to the preview widget.
export function registrationRedirect(url: URL) {
  if (url.hostname !== pagesHost) return;
  const target = new URL(url);
  target.host = "akscusa.org";
  target.protocol = "https:";
  return target.href;
}

// Sitekeys are public. Each environment has a different server-side secret.
export function sitekey(host: string) {
  if (["localhost", "127.0.0.1", "[::1]"].includes(host))
    return "1x00000000000000000000AA";
  if (host.endsWith(`.${pagesHost}`)) return "0x4AAAAAAG-aKAQmy-gV7aPR";
  return "0x4AAAAAAG-aDVA0wjRwuGHT";
}

async function loadWidget() {
  if (window.turnstile) return window.turnstile;
  const script = document.createElement("script");
  script.src =
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(reject, 15000);
      script.onload = () => {
        clearTimeout(timer);
        resolve();
      };
      script.onerror = () => {
        clearTimeout(timer);
        reject();
      };
      document.head.appendChild(script);
    });
  } finally {
    if (!window.turnstile) script.remove();
  }
  if (!window.turnstile) throw new Error("Turnstile did not load.");
  return window.turnstile;
}

export async function registrationToken(
  container: HTMLElement,
  action: "send" | "register",
) {
  const widget: Turnstile = await loadWidget();
  let id: string | undefined;
  let timer: number | undefined;
  container.hidden = false;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error("Verification unavailable."));
      timer = window.setTimeout(fail, 120000);
      id = widget.render(container, {
        sitekey: sitekey(location.hostname),
        action,
        theme: "light",
        size: container.clientWidth < 300 ? "compact" : "flexible",
        retry: "never",
        "response-field": false,
        callback: resolve,
        "error-callback": fail,
        "expired-callback": fail,
        "timeout-callback": fail,
      });
      container.scrollIntoView({ block: "nearest" });
    });
  } finally {
    clearTimeout(timer);
    if (id !== undefined) widget.remove(id);
    container.hidden = true;
  }
}
