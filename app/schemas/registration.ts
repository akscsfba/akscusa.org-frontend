import { z } from "astro/zod";
import { registrationPrimaryKey } from "~/features/registration/registration-fields";
import {
  optionalCmsField,
  optionalCmsList,
  optionalUrl,
  readingDate,
} from "./shared";
import { registrationColumn } from "./registration-column";
import { cmsSlug } from "./cms-slug";

const label = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^\r\n]+$/);
const question = z
  .object({
    key: registrationColumn,
    label,
    type: z.enum(["text", "textarea", "select", "checkbox"]),
    format: optionalCmsField(
      z.enum(["plain", "name", "email", "tel", "organization"]),
    ),
    required: z.boolean().default(true),
    primaryKey: optionalCmsField(z.boolean()),
    options: optionalCmsList(z.array(label).max(40).default([])),
    otherLabel: optionalCmsField(label),
  })
  .superRefine((field, ctx) => {
    if (field.primaryKey && (field.type !== "text" || !field.required)) {
      ctx.addIssue({
        code: "custom",
        message: "The primary key must be a required text box.",
      });
    }
    if ((field.format === "email") !== (field.key === "email")) {
      ctx.addIssue({
        code: "custom",
        message: "Use the ID email only for the verified email field.",
      });
    }
    if (field.type !== "text" && field.format && field.format !== "plain") {
      ctx.addIssue({
        code: "custom",
        message: "Only text boxes can specify a text format.",
      });
    }
    if (field.type !== "select" && field.otherLabel) {
      ctx.addIssue({
        code: "custom",
        message: "Only dropdowns can have an Other prompt.",
      });
    }
    if (field.type === "textarea" && field.options.length) {
      ctx.addIssue({
        code: "custom",
        message: "Long answers cannot have choices.",
      });
    }
    const options = field.options.map((option) => option.toLowerCase());
    if (field.otherLabel) options.push("other");
    if (
      (field.type === "select" && !field.options.length) ||
      new Set(options).size !== options.length
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one choice and avoid duplicate options.",
      });
    }
  });

export const registrationQuestions = z
  .array(question)
  .max(20)
  .refine(
    (questions) =>
      new Set(questions.map((field) => field.key)).size === questions.length,
    "Give each question a unique field ID.",
  )
  .refine((questions) => {
    const labels = [
      "registered at (utc)",
      "email verified at (utc)",
      ...questions.map((item) => item.label.toLowerCase()),
    ];
    return new Set(labels).size === labels.length;
  }, "Use unique question labels, distinct from the export timestamps.");

export type RegistrationQuestion = z.infer<typeof question>;

export const registrationSettings = z
  .object({
    title: z.string().trim().min(1),
    draft: z.boolean().default(false),
    registrationNote: optionalCmsField(z.string()),
    registrationUrl: optionalUrl,
    registrationClosesAt: optionalCmsField(readingDate),
    registrationTableSuffix: optionalCmsField(cmsSlug),
    registrationQuestions: optionalCmsField(registrationQuestions),
  })
  .refine(
    ({ draft, registrationUrl, registrationClosesAt }) =>
      draft || Boolean(registrationUrl) !== Boolean(registrationClosesAt),
    {
      message:
        "Choose exactly one: an external registration URL or an AKSC registration deadline.",
      path: ["registrationClosesAt"],
    },
  )
  .refine(
    ({ registrationClosesAt, registrationQuestions }) =>
      !registrationClosesAt ||
      Boolean(registrationPrimaryKey(registrationQuestions ?? [])),
    {
      message:
        "Require verified email or mark exactly one required text box as the primary key.",
      path: ["registrationQuestions"],
    },
  );

export type RegistrationSettings = z.infer<typeof registrationSettings>;
