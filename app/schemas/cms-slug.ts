import { z } from "astro/zod";

// Sveltia's ASCII slugger keeps underscores and tildes. Astro's default
// Markdown slugger does not keep all the same characters.
export const cmsSlug = z
  .string()
  .regex(
    /^[a-z0-9_~-]+$/,
    "Use a lowercase ASCII filename with letters, numbers, hyphens, underscores or tildes.",
  );
