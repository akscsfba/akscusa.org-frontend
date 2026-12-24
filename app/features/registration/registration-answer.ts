import { z } from "astro/zod";
import { otherOption, type RegistrationField } from "./registration-fields";

const phone = z
  .string()
  .regex(/^\+?(?:[\d .-]|\(\d+\))+$/)
  .transform((value) => {
    const number = value.replace(/[ ().-]/g, "");
    if (number.startsWith("+")) return number;
    return number.length === 11 && number.startsWith("1")
      ? `+${number}`
      : `+1${number}`;
  })
  .pipe(z.e164())
  .refine(
    (number) =>
      !number.startsWith("+1") || /^\+1[2-9]\d{2}[2-9]\d{6}$/.test(number),
  );

const email = z
  .email()
  .refine((value) => value.indexOf("@") <= 64)
  .toLowerCase();

function singleLine(maxLength: number) {
  return z
    .string()
    .max(maxLength)
    .regex(/^[^\r\n]*$/)
    .trim()
    .min(1);
}

function answerSchema(field: RegistrationField) {
  const line = singleLine(field.maxLength);
  const options = field.options ?? [];
  switch (field.type) {
    case "checkbox":
      return z
        .array(z.enum(options.length ? options : ["Yes"]))
        .min(field.required ? 1 : 0)
        .refine((values) => new Set(values).size === values.length)
        .transform((values) =>
          options.length
            ? options.filter((option) => values.includes(option)).join("\n")
            : values.length
              ? "Yes"
              : "No",
        );
    case "select":
      return z.enum(field.otherLabel ? [...options, otherOption] : options);
    case "textarea":
      return z
        .string()
        .transform((value) => value.replaceAll("\r\n", "\n"))
        .pipe(z.string().max(field.maxLength).trim().min(1));
    case "email":
      return line.pipe(email);
    case "tel":
      return line
        .pipe(phone)
        .transform((number) => (field.primaryKey ? number.slice(1) : number));
    case "text":
      return field.autocomplete === "name" ? line.regex(/\p{L}/u) : line;
  }
}

export function registrationAnswer(field: RegistrationField, data: FormData) {
  const input =
    field.type === "checkbox"
      ? data.getAll(field.name)
      : (data.get(field.name) ?? "");
  if (!field.required && typeof input === "string" && !input.trim()) return "";
  const result = answerSchema(field).safeParse(input);
  if (!result.success) return;
  if (field.otherLabel && result.data === otherOption) {
    const detail = singleLine(field.maxLength).safeParse(
      data.get(`other_${field.name}`),
    );
    return detail.data;
  }
  return result.data;
}
