import { z } from "astro/zod";

export const metadataColumns = [
  "request_id",
  "registered_at",
  "email_verified_at",
];

// Question IDs become quoted SQLite identifiers, never participant-provided values.
export const registrationColumn = z
  .string()
  .regex(
    /^[a-z][a-z0-9_]{0,47}$/,
    "Use lowercase letters, digits and underscores, starting with a letter.",
  )
  .refine(
    (key) =>
      !metadataColumns.includes(key) &&
      !["program", "answers_json", "rowid", "oid"].includes(key),
    "This field ID is reserved.",
  );
