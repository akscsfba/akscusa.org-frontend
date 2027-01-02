/**
 * The dated sections: writing, statements, campaigns, gatherings, and programs,
 * plus the speaker biographies a conference references.
 *
 * They share `editorialBase`, so one change to the shared shape reaches all of
 * them and they can be listed and linked by the same code.
 */

import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { registrationSettings } from "./registration";

import {
  conferenceFormatIds,
  interventionKindIds,
  interventionStatusIds,
  programKindIds,
  programStatusIds,
} from "~/features/editorial/taxonomy";
import {
  cmsEntryId,
  cmsSlug,
  editorialBase,
  linkSchema,
  localImageSchema,
  optionalCmsField,
  optionalCmsList,
  optionalEditorialImage,
  optionalUrl,
  posterListSchema,
  slugReferences,
} from "~/schemas/shared";

export const articles = defineCollection({
  loader: glob({
    base: "./cms/content/articles",
    pattern: "**/*.md",
    generateId: cmsEntryId,
  }),
  schema: z.object({
    ...editorialBase,
    /**
     * The id of a term in the editor-maintained `categories` collection. The
     * blog's shelves are editorial judgement rather than a rule the templates
     * depend on, so a new one is added as content and not as an enum member.
     */
    category: cmsSlug,
    authors: optionalCmsList(
      z
        .array(
          z.object({
            name: z.string(),
            role: optionalCmsField(z.string()),
          }),
        )
        .default([]),
    ),
  }),
});

export const pressReleases = defineCollection({
  loader: glob({
    base: "./cms/content/press-releases",
    pattern: "**/*.md",
    generateId: cmsEntryId,
  }),
  schema: z.object({
    ...editorialBase,
    /** Place of issue, printed ahead of the date in the classic release style. */
    dateline: optionalCmsField(z.string()),
    /** Every organisation the release is issued in the name of. */
    issuedBy: z.array(z.string()).min(1),
    contactEmail: optionalCmsField(z.email()),
    attachments: optionalCmsList(z.array(linkSchema).default([])),
  }),
});

// The monthly newsletter AKSC sends to its mailing list, published here as
// well so an issue has an address that outlasts the inbox it arrived in. An
// issue is long-form Markdown like an article; its flyers are posters, shown
// beside the issue's details as a program's are.
export const newsletters = defineCollection({
  loader: glob({
    base: "./cms/content/newsletters",
    pattern: "**/*.md",
    generateId: cmsEntryId,
  }),
  schema: z.object({
    ...editorialBase,
    /** The month the issue covers, for example "December 2026". */
    issue: z.string().min(1),
    posters: posterListSchema("newsletters"),
  }),
});

export const interventions = defineCollection({
  loader: glob({
    base: "./cms/content/interventions",
    pattern: "**/*.md",
    generateId: cmsEntryId,
  }),
  schema: z.object({
    ...editorialBase,
    kind: z.enum(interventionKindIds),
    status: z.enum(interventionStatusIds),
    /** Set once the work is over, so a concluded entry can show a date range. */
    concludedDate: optionalCmsField(z.coerce.date()),
    /** What the intervention achieved, shown on concluded entries. */
    outcome: optionalCmsField(z.string()),
    resources: optionalCmsList(z.array(linkSchema).default([])),
  }),
});

export const conferences = defineCollection({
  loader: glob({
    base: "./cms/content/conferences",
    pattern: "**/*.md",
    generateId: cmsEntryId,
  }),
  schema: z.object({
    ...editorialBase,
    /** Which annual conference this is, counting from the first in 2018. */
    edition: optionalCmsField(z.number().int().positive()),
    /** Set only for a conference that runs over more than one day. */
    endDate: optionalCmsField(z.coerce.date()),
    location: optionalCmsField(z.string()),
    format: z.enum(conferenceFormatIds),
    theme: optionalCmsField(z.string()),
    registration: optionalCmsField(cmsSlug),
    speakers: slugReferences(
      "speaker",
      "A conference cannot list the same speaker twice.",
    ),
    resources: optionalCmsList(z.array(linkSchema).default([])),
  }),
});

// A speaker may appear at several conferences, so biographies are stored once
// and conferences reference them by stable slug. They have no standalone route:
// the conference remains the context in which a biography is presented.
export const speakers = defineCollection({
  loader: glob({
    base: "./cms/content/speakers",
    pattern: "**/*.md",
    generateId: cmsEntryId,
  }),
  schema: z.object({
    name: z.string(),
    role: z.string(),
    /** Paragraphs are separated by blank lines in the CMS text field. */
    bio: z.string(),
    portrait: optionalEditorialImage,
    sourceUrl: optionalUrl,
    draft: z.boolean().default(false),
  }),
});

// Programs are repeating public events and initiatives. New programs are
// announced over time and organisers need to publish them without a developer,
// so they belong in the CMS rather than in one-off page copy.
export const programs = defineCollection({
  loader: glob({
    base: "./cms/content/programs",
    pattern: "**/*.md",
    generateId: cmsEntryId,
  }),
  schema: z.object({
    ...editorialBase,
    heroImage: optionalCmsField(localImageSchema("programs")),
    kind: z.enum(programKindIds),
    status: z.enum(programStatusIds),
    /** Time or range as published, retained separately from the calendar day. */
    schedule: optionalCmsField(z.string()),
    registration: optionalCmsField(cmsSlug),
    location: optionalCmsField(z.string()),
    /**
     * Every organisation that convened the program, as its flyer credits them.
     * AKSC organises in coalition and the original flyers name their partners,
     * so dropping them loses who actually did the work. Optional when the
     * record does not identify its organisers.
     */
    organisers: optionalCmsList(z.array(z.string()).default([])),
    posters: posterListSchema("programs"),
    resources: optionalCmsList(z.array(linkSchema).default([])),
  }),
});

export const registrations = defineCollection({
  loader: glob({
    base: "./cms/content/registrations",
    pattern: "**/*.md",
    generateId: cmsEntryId,
  }),
  schema: registrationSettings,
});
