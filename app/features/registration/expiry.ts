const selector = "[data-registration-until]";

export function removeRegistration() {
  document.querySelectorAll(selector).forEach((element) => element.remove());
}

// A static page can stay deployed or open long past the signup deadline.
function expireRegistration() {
  const marker = document.querySelector<HTMLElement>(selector);
  if (!marker) return;
  const remaining = Number(marker.dataset.registrationUntil) - Date.now();
  if (remaining <= 0) {
    removeRegistration();
    return;
  }
  // Browser timers overflow beyond roughly 24 days.
  window.setTimeout(expireRegistration, Math.min(remaining, 2_147_483_647));
}

expireRegistration();
