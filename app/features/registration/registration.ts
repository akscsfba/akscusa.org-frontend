import { setupRegistrationValidation } from "./registration-validation";
import { registrationRequestId } from "./request-id";
import { registrationRedirect, registrationToken } from "./turnstile";

const form = document.querySelector<HTMLFormElement>("#program-registration");
const button = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
const feedback = document.querySelector<HTMLElement>("#registration-status");
const title = document.querySelector<HTMLElement>("#register-title");
const challenge = form?.querySelector<HTMLElement>("#registration-turnstile");
const answers = form?.querySelector<HTMLFieldSetElement>(
  "#registration-answers",
);

const verification = form?.querySelector<HTMLElement>("#verification");
const resend = form?.querySelector<HTMLButtonElement>("#resend-code");
const email = form?.querySelector<HTMLInputElement>('input[type="email"]');
const code = form?.querySelector<HTMLInputElement>("#registration-code");
const codeError = form?.querySelector<HTMLElement>("#code-error");
const hint = form?.querySelector<HTMLElement>("#code-hint");

const redirect = form && registrationRedirect(new URL(location.href));
if (redirect) {
  location.replace(redirect);
} else if (form && button && feedback && title && challenge && answers) {
  const finish = (state: "received" | "duplicate" | "closed") => {
    const closed = state === "closed";
    form.hidden = true;
    document.querySelector("#registration-instructions")?.remove();
    document.querySelector("[data-registration-notice]")?.remove();
    const link = document.querySelector('a[href="#register"]');
    title.textContent = closed
      ? "Registration closed"
      : (form.dataset.eventTitle ?? "Registration");
    if (link) link.textContent = closed ? "Registration closed" : "Registered";
    feedback.textContent = closed
      ? "We’re no longer accepting registrations for this event."
      : state === "duplicate"
        ? "You’re already registered."
        : "You’re registered.";
    if (!closed)
      document
        .querySelector("#registration-contact")
        ?.removeAttribute("hidden");
  };

  const validate = setupRegistrationValidation(form);
  const requestId = registrationRequestId();
  let destination = "";
  const clearCodeError = () => {
    code?.removeAttribute("aria-invalid");
    if (codeError) codeError.textContent = "";
  };
  const showCodeError = (message: string) => {
    if (!code || !codeError) return;
    feedback.textContent = "";
    codeError.textContent = message;
    code.setAttribute("aria-invalid", "true");
    code.focus({ preventScroll: true });
    code.select();
    codeError.parentElement?.scrollIntoView({ block: "center" });
  };
  const resetCode = () => {
    destination = "";
    if (code && verification) {
      code.value = "";
      code.disabled = true;
      clearCodeError();
      verification.hidden = true;
    }
    button.textContent =
      email?.required || email?.value.trim()
        ? "Send verification code"
        : "Register";
    feedback.textContent = "";
  };
  email?.addEventListener("input", resetCode);
  code?.addEventListener("input", clearCodeError);

  if (Date.now() >= Number(form.dataset.closesAt)) {
    finish("closed");
  } else {
    button.disabled = false;
  }
  const submit = async (action: "send" | "verify" | "register") => {
    if (button.disabled || !validate()) return;
    if (action === "verify" && code && !/^\d{6}$/.test(code.value)) {
      showCodeError("Enter the six digits from your email.");
      return;
    }
    const address = email?.value.trim() ?? "";
    const data = new FormData(form);
    data.set("action", action);
    if (action !== "send") data.set("requestId", requestId(data));
    if (action === "send") data.delete("code");
    button.disabled = true;
    // Lock the submitted snapshot, not the Turnstile widget or its response.
    answers.disabled = action !== "send";
    if (code) code.readOnly = action === "verify";
    if (resend) resend.disabled = true;
    if (email) email.readOnly = true;
    let showStatus = true;
    try {
      if (action !== "verify") {
        feedback.textContent = "Checking your browser…";
        try {
          const token = await registrationToken(challenge, action);
          data.set("cf-turnstile-response", token);
        } catch {
          feedback.textContent =
            "The browser check couldn’t finish. Allow challenges.cloudflare.com and try again.";
          return;
        }
      }
      feedback.textContent =
        action === "send"
          ? "Sending your code…"
          : action === "verify"
            ? "Verifying your code…"
            : "Registering…";
      const result = await fetch(form.action, {
        method: "POST",
        body: data,
        redirect: "error",
      });
      if (
        result.status === 202 &&
        action === "send" &&
        hint &&
        code &&
        verification
      ) {
        destination = address;
        hint.textContent = `Enter the code sent to ${address} within 10 minutes and before registration closes.`;
        verification.hidden = false;
        code.disabled = false;
        code.value = "";
        clearCodeError();
        button.textContent = "Verify and register";
        feedback.textContent = "Code sent. Check your inbox or spam folder.";
        showStatus = false;
        code.focus();
      } else if (
        (result.status === 204 && action !== "send") ||
        result.status === 410
      ) {
        const duplicate =
          result.headers.get("X-Registration-Status") === "duplicate";
        finish(
          result.status === 410
            ? "closed"
            : duplicate
              ? "duplicate"
              : "received",
        );
        const delivery = result.headers.get("X-Registration-Email");
        if (delivery === "sent")
          feedback.textContent += " We’ve emailed you the event details.";
        if (delivery === "failed")
          feedback.textContent +=
            " We couldn’t email the details. Save this page for the schedule and location.";
        feedback.focus({ preventScroll: true });
      } else if (result.status === 403) {
        feedback.textContent =
          "The browser check failed or expired. Try again for a fresh check.";
      } else if (result.status === 422 && code) {
        showStatus = false;
        showCodeError(
          "Code incorrect or expired. Try the latest code or request a new one.",
        );
      } else if (result.status === 429) {
        feedback.textContent =
          "Wait one minute before requesting another code.";
      } else {
        feedback.textContent =
          result.status === 400
            ? "Check your answers and try again."
            : "Registration is unavailable. Please try again later.";
      }
    } catch {
      feedback.textContent =
        "We couldn't verify your request. Check your connection and try again.";
    } finally {
      if (!form.hidden) {
        answers.disabled = false;
        if (code) code.readOnly = false;
        if (email) email.readOnly = false;
        button.disabled = false;
        if (resend && code) resend.disabled = code.disabled;
        if (document.activeElement === document.body)
          button.focus({ preventScroll: true });
      }
      if (showStatus) feedback.scrollIntoView({ block: "center" });
    }
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const address = email?.value.trim();
    if (destination && destination !== address) resetCode();
    void submit(!address ? "register" : destination ? "verify" : "send");
  });
  resend?.addEventListener("click", () => void submit("send"));
}
