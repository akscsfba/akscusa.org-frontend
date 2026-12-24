import type { RegistrationQuestion } from "~/schemas/registration";

export interface RegistrationField {
  key: string;
  primaryKey: boolean;
  name: string;
  label: string;
  type: RegistrationQuestion["type"] | "tel" | "email";
  autocomplete: "name" | "email" | "tel" | "organization" | "off";
  required: boolean;
  maxLength: number;
  error: string;
  options?: string[];
  suggestions?: string[];
  otherLabel?: string;
}

export function registrationPrimaryKey(questions: RegistrationQuestion[]) {
  const keys = questions.filter(
    (question) =>
      question.primaryKey || (question.format === "email" && question.required),
  );
  const [key] = keys;
  return keys.length === 1 && key.required && key.type === "text"
    ? key.key
    : undefined;
}

export function registrationFields(questions: RegistrationQuestion[]) {
  const primaryKey = registrationPrimaryKey(questions);
  return questions.map((question): RegistrationField => {
    const { label, required, type, options, otherLabel, format } = question;
    const base = {
      key: question.key,
      primaryKey: question.key === primaryKey,
      name: `question_${question.key}`,
      label,
      required,
      maxLength: 240,
    };
    if (type === "select") {
      return {
        ...base,
        type,
        options,
        otherLabel,
        autocomplete: "off",
        error: "Select an option.",
      };
    }
    if (type === "checkbox") {
      return {
        ...base,
        type,
        options,
        autocomplete: "off",
        error: options.length
          ? "Select at least one option."
          : "Check this box to continue.",
      };
    }
    if (type === "textarea") {
      return {
        ...base,
        type,
        maxLength: 1000,
        autocomplete: "off",
        error: "Enter your answer.",
      };
    }
    const textbox = {
      ...base,
      suggestions: options.length ? options : undefined,
    };
    switch (format) {
      case "name":
        return {
          ...textbox,
          type: "text",
          autocomplete: "name",
          maxLength: 120,
          error: "Enter your full name.",
        };
      case "email":
        return {
          ...textbox,
          type: "email",
          autocomplete: "email",
          maxLength: 254,
          error: "Enter an email address such as name@example.org.",
        };
      case "tel":
        return {
          ...textbox,
          type: "tel",
          autocomplete: "tel",
          maxLength: 40,
          error:
            "Enter a 10-digit US number or an international number starting with + and the country code.",
        };
      case "organization":
        return {
          ...textbox,
          type: "text",
          autocomplete: "organization",
          error:
            "Enter your organization or “None” if you’re attending independently.",
        };
      default:
        return {
          ...textbox,
          type,
          autocomplete: "off",
          error: "Enter your answer.",
        };
    }
  });
}

export const otherOption = "Other";
