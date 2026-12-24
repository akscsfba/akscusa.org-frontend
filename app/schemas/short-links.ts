import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

import {
  shortLinkDestination,
  shortCodePattern,
} from "~/features/short-links/redirects";

export const shortLinks = defineCollection({
  loader: glob({
    base: "./cms/content/short-links",
    pattern: "*.md",
    generateId: ({ entry }) =>
      z.string().regex(shortCodePattern).parse(entry.replace(/\.md$/, "")),
  }),
  schema: z.object({
    title: z.string().min(1),
    destination: z
      .string()
      .transform(shortLinkDestination)
      .pipe(
        z.string({
          error:
            "Paste a public page URL or /path/ without spaces or credentials.",
        }),
      ),
    draft: z.boolean().default(false),
  }),
});
