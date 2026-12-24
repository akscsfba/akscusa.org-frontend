import { otherOption, registrationFields } from "./registration-fields";
import { registrationAnswer } from "./registration-answer";

export function setupRegistrationValidation(form: HTMLFormElement) {
  const definitions = form.dataset.questions;
  if (!definitions) throw new Error("Missing event registration questions.");
  const checks = registrationFields(JSON.parse(definitions)).map((field) => {
    const controls = form.querySelectorAll(`[name="${field.name}"]`);
    const control = controls[0];
    const error = form.querySelector(`#registration-${field.name}-error`);
    if (
      !(
        control instanceof HTMLInputElement ||
        control instanceof HTMLSelectElement ||
        control instanceof HTMLTextAreaElement
      ) ||
      !error
    ) {
      throw new Error(`Missing registration control: ${field.name}`);
    }

    // Starwind submits a visually hidden input, but errors belong on the trigger.
    const select = control.closest("[data-sw-select]");
    const trigger = select?.querySelector<HTMLButtonElement>(
      "[data-sw-select-trigger]",
    );
    const detail = form.querySelector<HTMLInputElement>(
      `[name="other_${field.name}"]`,
    );
    const syncDetail = () => {
      if (!detail) return;
      const show = control.value === otherOption;
      detail.disabled = !show;
      detail.required = show;
      detail.labels?.forEach((label) => {
        label.hidden = !show;
      });
    };
    syncDetail();

    const validate = (data: FormData) => {
      syncDetail();
      const input = detail && !detail.disabled ? detail : (trigger ?? control);
      const valid = registrationAnswer(field, data) !== undefined;
      const message = valid
        ? ""
        : input === detail
          ? "Enter your answer or choose another option."
          : field.error;
      for (const element of [trigger ?? control, detail]) {
        element?.removeAttribute("aria-invalid");
        element?.setCustomValidity("");
      }
      error.textContent = message;
      if (message) {
        input.setCustomValidity(message);
        input.setAttribute("aria-invalid", "true");
        return input;
      }
    };
    const update = () => {
      syncDetail();
      if (error.textContent) validate(new FormData(form));
    };
    controls.forEach((item) => {
      item.addEventListener("input", update);
      item.addEventListener("change", update);
    });
    detail?.addEventListener("input", update);
    select?.addEventListener("starwind:value-change", () =>
      queueMicrotask(update),
    );
    return validate;
  });

  form.noValidate = true;
  return () => {
    const data = new FormData(form);
    const firstInvalid = checks
      .map((check) => check(data))
      .find((input) => input !== undefined);
    firstInvalid?.focus();
    return !firstInvalid;
  };
}
