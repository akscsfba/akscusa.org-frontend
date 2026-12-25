# AKSC USA frontend

Astro site for [akscusa.org](https://akscusa.org), styled with Tailwind CSS,
edited through Sveltia CMS, and deployed to Cloudflare Pages. Editorial media is
committed beside the entry that owns it and published as static assets; customer
orders will go to Cloudflare D1.

Output is static. The Cloudflare adapter is installed but stays disabled until
some routes need server rendering.

## Requirements

- Node.js 24 LTS (see `.nvmrc`)
- npm 11 or newer

## Local setup

```sh
npm install
npm run dev
```

Site at `http://localhost:4321`, CMS at `http://localhost:4321/admin/`.

## Magazine

The magazine page embeds the HTML document and offers **Download magazine** and
**Open full-page** links. The download serves the same document, including
embedded images.
It is a regular site page at `/magazine/`, linked from the footer, with the document at
`/magazine/document.html`. The shared route setting in
`app/features/magazine/routes.ts` controls the page and document routes, links,
canonical URL, and sitemap.

This is statically rendered, not a CMS collection: it is a single document,
not an ongoing set of editor-published entries. Replace
`app/features/magazine/assets/aksc-10th-year-magazine.html` to update it.
The page copy lives in `app/content/pages/magazine/index.md`.

## Short links

1. Sign in at `/admin/`, open the editor and choose **Short links → New short link**.
2. Enter the **Short code** only, without a slash or domain. For example,
   `jan27sym` gives you `https://akscusa.org/jan27sym`. Choose a descriptive title.
3. Paste the **Destination URL or page path**. Use the final page address
   copied from your browser, such as `https://akscusa.org/books/`, a path
   like `/programs/jan-2027-symposium/`, or an external HTTP(S) link.
4. Leave **Draft** off, save, then **Submit for review**. Try the short code on
   the Pages preview. The live address works after the change is merged and
   deployed. No code edits or Cloudflare dashboard changes are needed.

These repeating, contributor-managed records belong in the CMS, not D1.
Markdown files in `cms/content/short-links/` generate Cloudflare Pages'
`_redirects` file at build time. Both `/code` and `/code/` use HTTP 302 so an
editor can update the destination without a permanently cached redirect.
Internal destinations must be published public pages, not other short links.
The build rejects missing pages and redirect chains. Existing page and asset
names are reserved; a collision fails the build rather than hiding a page.
Pages supports at most 1,000 short links here (two rules per link).

The filename is the stable code: updating the title or destination preserves
the address. To change a code, create a new entry and delete the old one.
Marking an entry as a draft or deleting it removes its published redirect on
the next deployment. Drafts remain usable in local development.
Astro's static development server drops incoming query strings; deployed Pages
redirects forward them unless the destination already defines its own query.

## Project structure

```text
app/                 # Code and one-off page copy, maintained in Git
├── assets/          # Brand and cross-feature source images
├── components/      # `navigation/` and reusable `ui/`
├── config/          # Navigation and site-wide configuration
├── content/pages/   # Copy for one-off pages, edited by developers
├── content.config.ts  # Lists the collections; the schemas are in `schemas/`
├── features/        # One directory per section of the site
├── layouts/         # Base document and shared site chrome
├── lib/             # Cross-feature helpers that belong to no one section
├── pages/           # File-based routes
└── schemas/         # Content collection definitions, one file per domain
cms/                 # Everything the CMS owns
├── content/         # Structured records and their entry-owned media
└── public/          # Astro `publicDir`, served verbatim
    ├── admin/       # Sveltia CMS application and content model
    └── media/shared/ # Genuinely shared editor assets
scripts/             # Build tooling, never shipped
└── cms/             # Backend repository and dev routing for `/admin/`
```

`cms/content/` holds repeating, structured records that benefit from a form and
a nontechnical editor. One-off page copy stays in `app/content/pages/` and is
reviewed like code. A test fails if a CMS collection points into `app/`.

Only `cms/public/` is the `publicDir`, so the Sveltia admin is served as a
static file while editorial Markdown stays build input. The media integration
publishes only supported asset files from entry directories; it does not expose
their Markdown or configuration. Build tooling belongs in `scripts/`.

An entry that can own media has one directory:

```text
cms/content/articles/<slug>/
├── index.md
├── photograph.jpg
└── document.pdf
```

Its public assets use `/media/articles/<slug>/photograph.jpg` and the matching
document path. The public address is a build/dev projection, not a second
committed copy. Taxonomy records without media can remain simple Markdown files.

Feature directories use lowercase kebab-case; keep section-specific components
with their feature. `config/navigation.ts` is the single source of truth for
navbar links. All UI is mobile-first and verified at small, medium, and desktop
widths.

## Code conventions

These exist so that the answer to "where does this go?" is the same whoever is
asking, and so a file can be understood without reading the ten around it.

### Imports

`~/` resolves to `app/`. Use it for anything outside the current directory:

```ts
import Container from "~/components/ui/Container.astro";
import { loadEditorialEntries } from "~/features/editorial/queries/entries";
import { formatDate } from "~/lib/dates";
```

Siblings keep a relative path (`./EntryCard.astro`), because a sibling import
says "this belongs with me" and survives the directory being moved. There are no
`../` imports; if you find yourself writing one, use the alias.

ESLint enforces this in application code. It also rejects casts through
`unknown` and direct content reads outside feature queries and the shared
collection loader.

Node-run build tools use the `#content-media` package import for the shared
media resolver. Node cannot resolve Astro's `~/` alias; both names reach the
same module rather than maintaining separate filesystem rules.

### Where things go

| Kind of code                                  | Goes in                            |
| --------------------------------------------- | ---------------------------------- |
| Reads a content collection                    | `features/<feature>/queries/`      |
| Turns an entry into the strings a page prints | `features/<feature>/presenters.ts` |
| A structural vocabulary                       | `features/editorial/taxonomy.ts`   |
| An editor-maintained vocabulary               | `cms/content/topics`, `categories` |
| Pure helper, no content access                | `features/<feature>/<name>.ts`     |
| Useful to more than one feature               | `app/lib/`                         |
| A collection's schema                         | `app/schemas/<domain>.ts`          |
| Markup for one section                        | `features/<feature>/components/`   |
| Markup reused across sections                 | `app/components/ui/`               |

A route in `app/pages/` should read as a list of sections. If its frontmatter is
filtering, grouping, joining, or reducing, that work belongs in the feature's
`queries/` module and the page should call one function.

### Modules worth knowing

- `app/lib/collections.ts` — what counts as published and what order entries
  come back in. `loadPublished(collection, compare)` is how a collection is
  read; the comparator is required so a list's order is stated where the list is
  loaded. Never re-implement the draft rule. Pure ordering/calendar helpers are
  implemented in `collection-policy.ts` and re-exported by `collections.ts`, so
  presenter tests need not load Astro's build-only content API.
- `app/lib/dates.ts` — every date format the site uses. Dates are read as UTC
  unless the thing happens at an hour in a place, which is why a reading uses
  the Pacific formatters and an article does not.
- `app/features/editorial/sections.ts` — the six editorial sections, their
  routes, and their titles. `entryHref` builds every editorial link.
- `app/schemas/shared.ts` — schema fragments used by more than one collection,
  including `editorialBase`, the shape those six sections share.
- `app/features/page-copy/queries/entries.ts` — `loadPage(id)` reads required
  one-off copy. Routes keep their `pageType` narrowing and presentation rather
  than importing a content reader directly.
- `app/lib/content-media.ts` — the source-file and format rules for entry-owned
  and shared media. `scripts/media/` uses the same resolver for development
  serving and static build copying.

### Components

Props are typed with a `Props` interface, and a component takes a view model
rather than a raw `CollectionEntry` wherever one exists, so a schema change
cannot quietly reshape a page. A view-model type is exported from the module
that builds it, not declared in the component that receives it.

Anything more than a few lines of browser JavaScript moves out of `<script>`
into a `.ts` module the script imports, so it is type-checked, linted, and
readable on its own:

```astro
<script>
  import { mountCarousels } from "~/features/home/carousel";

  mountCarousels();
</script>
```

Comments explain why, not what. A comment that restates the code is noise; one
that records a constraint, a rejected alternative, or a browser behaviour that
forced the shape of the code is the reason the file is maintainable.

## Visual system

`app/styles/global.css` defines Ambedkar blue as the primary scale, a teal
`accent` as a controlled secondary, and a crimson `alert` reserved for urgency.
Type is a three-role system of self-hosted variable fonts: Archivo for headings
and labels (`font-display`), Instrument Sans for interface text (`font-sans`),
and Newsreader for long-form reading (`font-serif`). Structure is drawn with
hairline rules rather than shadows: the one line with weight is the 2px accent
rule that draws itself in on scroll, carried by `section-head` or on its own as
`rule-draw`. Use named Tailwind tokens rather than one-off colors or font
families.

The homepage and page mastheads share `BannerBackground.astro`: a supplied photo,
or the full AKSC logo when no photo is supplied, uses the same proportional sizing,
placement, and fade. Desktop images scale to the banner's height, meeting its top,
bottom, and right edges without inset margins; their left edge fades into the ink.
This keeps wide screens from scaling the logo taller than the banner.
Photography receives the brand-blue tint; the logo retains its own
colors. This is static presentation, not a CMS field or a separate emblem design.

## Images

- Section images: `app/features/<feature>/assets/`.
- Brand artwork: `app/assets/brand/`; other shared images: `app/assets/shared/`.
- Editorial media lives beside its entry's `index.md`. The CMS supplies the
  `/media/<collection-folder>/<slug>/...` URL used by the published page.
  Do not collect entry-owned files in a shared `archive/` directory.
- Render imports through `ResponsiveImage.astro` or Astro's image components so
  dimensions, `srcset`, and optimized formats are generated.
- Posters and flyers go through `Poster.astro`, which sizes the figure to the
  artwork and enlarges it in an in-page `<dialog>` rather than a new tab.
- Lowercase kebab-case filenames and useful alt text.

## Markdown content

One-off page copy lives in `app/content/pages/<feature>/index.md`, validated by
`app/schemas/pages.ts` so missing fields fail the build. Contributors edit copy,
calls to action, and image descriptions without touching layouts. Structured
records live in `cms/content/` and are edited in the CMS instead.

When migrating existing AKSC pages, preserve the original copy. Do not
paraphrase or drop substantive assurances or calls to action without approval.

`akscusa.org` is the canonical domain of this implementation. Published content
must not point to a retired application, including through `sourceUrl`
provenance. Keep genuine third-party citations and media credits. The strict
link gate checks the built output; [QUALITY-GATE.md](QUALITY-GATE.md) tracks
remaining acceptance work.

## Editorial collections

Six CMS collections share one base shape, defined once as `editorialBase` in
`app/schemas/shared.ts` and reused by each: `title`, `date`, `summary`,
`topics`, `heroImage`, `sourceUrl`, `featured`, and `draft`. Each then adds only
the fields its own kind of entry needs.

| Collection      | Folder                       | Route             | Adds                                                      |
| --------------- | ---------------------------- | ----------------- | --------------------------------------------------------- |
| `articles`      | `cms/content/articles`       | `/articles`       | `category`, `authors`                                     |
| `pressReleases` | `cms/content/press-releases` | `/press-releases` | `dateline`, `issuedBy`, `contactEmail`, `attachments`     |
| `interventions` | `cms/content/interventions`  | `/interventions`  | `kind`, `status`, `concludedDate`, `outcome`, `resources` |
| `conferences`   | `cms/content/conferences`    | `/conferences`    | `edition`, `location`, `format`, speaker references       |
| `programs`      | `cms/content/programs`       | `/programs`       | `kind`, `status`, `schedule`, `location`, `posters`       |
| `registrations` | `cms/content/registrations`  | Linked event only | External URL or AKSC deadline, questions and note         |
| `bookReadings`  | `cms/content/book-readings`  | `/book-readings`  | `location`, `book`, `participants`, `registrationUrl`     |

Vocabularies come from one of two places, depending on whether the site's code
depends on the terms.

The **structural** ones stay in `app/features/editorial/taxonomy.ts`:
intervention kinds and statuses, conference formats, program kinds and
statuses, and General Body paper kinds. A term there decides what a template
does — whether a concluded intervention prints a date range, which shelf a
program falls on — so adding one means writing the behaviour that goes with it.
`app/schemas/` turns those lists into Zod enums. The CMS cannot import
TypeScript, so `cms/public/admin/config.yml` repeats them as `select` options
and `scripts/cms/config.test.ts` fails if the two drift apart.

The **editorial** ones are content, in `cms/content/topics/` and
`cms/content/categories/`. Naming a new subject or a new article shelf is
editorial judgement, not a code change, so an editor adds a term in the CMS and
every form that files an entry under one offers it immediately. Entries store a
term's filename and pick it through a relation widget, so a term can be renamed
without rewriting the entries that carry it and cannot be mistyped.
`app/features/editorial/queries/taxonomy.ts` is how a page reads them, and
`scripts/content/taxonomy.test.ts` catches an entry left pointing at a term
that no longer exists.

`topics` is shared across every collection, including books and comics, so an
article, a statement, a campaign, and a book about the same subject stay
relatable without duplicating an entry.

Each section has an index at its route and an entry page at
`<route>/<slug>/`. Book readings are listed as a record rather than as cards:
one entry per book, carrying the run of sittings it took and the flyers those
sittings were announced with. The articles and interventions indexes narrow
themselves in place: the chips under the masthead filter the entries already on
the page and remember the choice in the query string, such as
`/articles/?category=books-and-media`, so a vocabulary an editor keeps adding to
never turns into a page per term. Only terms that entries actually use are
offered.
Articles remain in the existing CMS collection and are rendered statically.
The static Anti-Caste Helpline page lives at `/helpline/`. Retired `/blog/`
and `/anti-caste-helpline/` URLs return 404 rather than redirecting.
`app/features/editorial/` holds the shared list, card, and entry components, so
a change to one section's chrome lands on all six.

### Entry slugs

A media-owning entry's slug is its directory name in `cms/content/`; its
Markdown is `index.md` inside that directory. Flat taxonomy records use their
filename instead. Astro reads that stable identifier as the `[slug]` route
parameter, so it is the entry's permanent web address.

Sveltia builds one from the collection's `slug` template when the entry is
first saved. `{{slug}}` is the slugified identifier field, which Sveltia
assumes is `title` unless the collection names another with
`identifier_field`. Authors and speakers are named by `name`, and topics and
categories by `label`; a collection that leaves this unsaid where it has no
`title` field gets a random UUID for a filename instead of a readable one, so
`scripts/cms/config.test.ts` fails if any collection's identifier field is
missing from its own `fields`.

No template dates a slug by `{{year}}-{{month}}-{{day}}`. Those tags are the
moment the entry is created, not any date it carries — Sveltia derives them
from a field only for a preview path — so a reading written up months after the
sitting, or a meeting minuted the following year, would be filed under the day
someone typed it. A General Body meeting reads its own date instead, as
`{{date | date('YYYY')}}`, and a reading is named by its title alone, which
already carries the chapter range or the "continued" that tells one sitting
from another. A test fails on the creation-date tags so they cannot come back.

The slug is not shown while an entry is being written, and renaming the title
afterwards does not rename the entry directory. To read one back, look at its
directory in `cms/content/<collection>/`, at the last segment of the entry's URL, or at
**Edit Slug** in the entry editor's 3-dot menu.

**Changing a permalink is a maintainer operation for an entry with media.**
The pinned CMS can rename the Markdown file and rewrite configured-branch
relations, but does not move existing asset files with that rename. Do not use
Edit Slug alone for a media-owning entry. Move its whole directory in a reviewed
Git change, update its `/media/<collection>/<slug>/...` URLs and references to
the old entry ID/address, then run `npm run validate`. The ownership and link
guards reject incomplete moves instead of silently serving orphaned files.

Coordinate independent unpublished branches before renaming: the CMS's relation
cascade does not rewrite them. Ordinary display-name or label edits do not
require a slug rename and remain normal CMS operations.

Publish a new related record before selecting it from another entry. Relation
choices are read from the configured branch, not assembled across other editors'
unpublished branches.

### List thumbnails

Sveltia puts a picture on a collection card by itself only when the collection
has an image field at the top level, and a book's cover is the only one on this
site. Every other picture hangs off an object or a list so that it can carry its
own alt text and credit, and the automatic search does not descend into either.
Those collections name the path themselves — `thumbnail: portrait.src` for an
author or a speaker, `thumbnail: panels.*.src` for a comic, where the `*` takes
the first entry the list holds. A test fails if a collection buries its images
and names nothing, because the symptom otherwise is a wall of blank cards that
looks like missing content rather than missing configuration.

Entries marked `draft` are visible in `npm run dev` and left out of the build.

### Speakers, shared across conferences

Speaker biographies live once in `cms/content/speakers/` and have no standalone
route. A conference stores an ordered list of stable speaker slugs; its page
resolves and presents those biographies in the conference context. Genuinely
missing or misspelled references fail the build. A known speaker withheld as a
draft is omitted from production without breaking the conference, and remains
visible in development. Portraits are optional uploads in the static media
library, so the same biography and image can be reused by future conferences
without copying either.

### Books, linked by stable id

`books` is another collection outside that base shape, because a book has no
publication date of its own here and never appears in a dated index. It lives in
`cms/content/books` and is served at `/books/` and `/books/<slug>/`.

One book usually carries several readings, so the metadata is stored once and
referenced. A reading names the book it worked through in its `book` field, by
the book entry's stable content id (its slug) rather than its ISBN, the CMS
offers that as a relation to the books collection, and
`app/features/books/queries/books.ts` resolves it at build time. Referencing
the slug rather than the ISBN means correcting a book's ISBN afterwards cannot
sever every reading that names it. A book names its authors the same way, by
the slug of an entry in the authors collection. Three checks keep those links
honest and fail the build rather than degrading quietly:

- an ISBN-13, where a book has one, must pass its check digit, so a typo cannot
  slip through (`app/features/books/isbn.ts`), and no two books may claim the
  same ISBN;
- a reading may not reference a book slug that no book entry claims;
- a book may not reference an author slug that no author entry claims.

A book page lists every session that read it, and `/book-readings/` clubs those
sessions into one entry per book, which links back to it. A book worked through
over four Sundays is one entry naming its four sittings rather than four
entries, because a visitor scanning the page is asking what has been read. A
reading whose book is only a draft renders without the book rather than failing
the build, so drafting a book cannot take the site down. Set **Chapter breakdown**
on a reading to display it alongside the session date in the reading log and
author lists. Leave it blank for a date-only link; the full session title stays
on the session page.

A book identifies itself by its slug, not by its ISBN, so the ISBN is optional:
the circle reads pamphlets, PDFs of out-of-print texts, and editions older than
the scheme, and requiring a number would mean either keeping those out of the
catalogue or inventing one. A book without an ISBN prints no ISBN row and no
Open Library link; everything else about it works unchanged. Any number of books
may have none, since an absent ISBN is not a value two of them can share.

ISBNs are printed as bare digits. Where an ISBN-13 breaks into its registration
group and registrant depends on the ISBN range tables rather than fixed offsets,
so the site does not invent hyphenation; the reading log's search accepts an
ISBN typed either way.

A new book is entered as a complete record: title, authors, edition details, an
ISBN if the edition has one, and an AKSC-written summary. The entry slug is chosen
before publishing, because it is the book's permanent address and what every
reading links to. The cover belongs to the entry: it is
uploaded from the Books collection, committed beside
`cms/content/books/<slug>/index.md`, and served from `/media/books/<slug>/`.
An optional `coverSource` names where the file
came from — the current set was taken from Open Library — and prints under the
picture; a book with none prints the generic caption instead, and a book with
no cover shows none. No external catalogue is contacted during a build.

Author portraits live beside the author's `index.md`, and reading flyers beside
the reading's `index.md`. These local uploads are validated as media paths and
remain available with the site itself.

### Authors, and the page each one gets

Authors live in `cms/content/authors/` with a name, optional other spellings, an
optional biography and portrait, and a `draft` flag. A book stores the slugs of
its authors, so the byline on every page is resolved from those entries rather
than read off the book, and an author is one record however many books they
carry. This is what the field could not do as a list of names: a catalogue
returning "Kancha Ilaiah" for one book and "Kancha Ilaiah Shepherd" for another
made one person into two, split their books between them, and gave the author
dropdown on `/book-readings/` two half-empty options. That dropdown now files an
entry under each author's slug, and the `aliases` field records the other
spellings so the CMS finds an existing author when a book is added.

Each author has a page at `/authors/<slug>/` listing every book of theirs the
circle has read, the sittings each book took, and their biography and portrait.
The route is generated only for an author at least one published book names —
an author entry nothing references has nothing to put on a page, and a byline is
the only way in.

**Every author gets a page, including an author of a single book.** The
alternative considered was a route that appears only once a second book of
theirs is read. It was rejected: it makes a published address depend on how much
of a person's work the circle has happened to get through, so a link breaks when
a book is drafted, and a byline would have to be clickable for some names and
not others with nothing on the page to explain which. A one-book page still
carries the biography and the portrait, which no book page shows.

There is no `/authors/` index. The books index and the reading log are already
lists of the same reading, and a second list of it ordered by author would be a
page duplicating what those two say.

Portraits belong to the author entry. Its `portrait` is an image the editor
uploads, committed beside `cms/content/authors/<slug>/index.md`, and its optional `credit`
records the photographer, the licence, and the source page, which the site
prints under the picture. The credit is what lets a borrowed photograph be
published at all: a CC BY-SA portrait needs its attribution shown, and an
editor who can upload the picture can therefore also supply what must be said
about it. A photograph AKSC holds needs no credit and prints none. An author
with no portrait shows no picture — the page opens on a name rather than a
face.

### Comics and toolkit scenarios, published as panels

`comics` and `toolkitScenarios` are the two drawn collections. Neither takes the
editorial base shape: a comic has no body copy, and a scenario is not dated at
all. Both are a titled sequence of panels, so they share one panel shape defined
once in `app/schemas/artwork.ts`.

| Collection         | Folder                          | Route                 | Ordered by              |
| ------------------ | ------------------------------- | --------------------- | ----------------------- |
| `comics`           | `cms/content/comics`            | `/comics`             | `date`, newest first    |
| `toolkitScenarios` | `cms/content/toolkit-scenarios` | `/anti-caste-toolkit` | `order`, counted from 1 |

A scenario is ordered by hand rather than by date, because a playbook is read in
the sequence its authors chose. Scenarios have no route of their own: a four
panel scene is not worth a click, so they are sections of the toolkit page.

Every panel carries **two** descriptions, and they are not interchangeable:

- `alt` describes the drawing — who is in it, where they are, what they are
  doing.
- `transcript` is every word drawn inside the panel, in reading order, one line
  per bubble, with `Speaker: line` naming who is talking.

A comic bakes its argument into a picture. Without a transcript none of that
argument reaches a screen reader, a translation, or a search result; and
repeating the lettering inside `alt` would have a screen reader announce it
twice. `app/features/artwork/` holds the shared panel machinery: the transcript
parser, the build-time size reader, and `PanelSequence.astro`, which renders a
sequence with numbered anchors, per-panel transcripts, and a full-screen viewer
with keyboard paging. Transcripts are `details` elements and work with no
JavaScript; the viewer's controls stay hidden until the script that gives them
meaning has run.

Panels are committed beside their comic or toolkit scenario's `index.md` and
served from that entry's `/media/<collection-folder>/<slug>/` path.
`app/features/artwork/panels.ts` uses the shared source-file resolver to read
dimensions at build time; a page of 37 images would otherwise reflow as each one
arrives.

`scripts/content/artwork.test.ts` fails the build on a panel with no
description, on a panel that is referenced but not committed, and on a comic
with no credit. Retained unreferenced files are a housekeeping concern, not a
reason to reject an otherwise valid edit. Publishing other
artists' work is the point of the collection, so an uncredited comic is a bug.

`cms/content/` is in `.prettierignore`. Sveltia writes those files when an
editor saves, and it does not format them the way Prettier would, so checking
them would fail every pull request the CMS opens.

## Commands

| Command                  | Purpose                                                                 |
| ------------------------ | ----------------------------------------------------------------------- |
| `npm run dev`            | Start Astro at `http://localhost:4321`                                  |
| `npm run build`          | Build the static site into `dist/`                                      |
| `npm run preview`        | Preview the production build locally                                    |
| `npm run check`          | Run Astro and TypeScript diagnostics                                    |
| `npm run lint`           | Run ESLint                                                              |
| `npm run format`         | Format supported files                                                  |
| `npm run format:check`   | Verify formatting                                                       |
| `npm test`               | Run Vitest once                                                         |
| `npm run test:browser`   | Exercise the built site in Chromium and Firefox                         |
| `npm run generate-types` | Generate Cloudflare runtime binding types                               |
| `npm run verify:pages`   | Smoke-test `dist` through Wrangler Pages                                |
| `npm run verify:links`   | Check built links, assets, anchors, and retired-site references         |
| `npm run deploy:pages`   | Deploy `dist` with the Pages command                                    |
| `npm run validate`       | Run all checks, build, Pages/link verification, and browser regressions |

`npm run validate` reports each stage's elapsed time in the terminal and
the GitHub Actions job summary. It stops at the first failure. Chromium and
Firefox share two workers. Chromium can use both once Firefox finishes.
The sitemap suite runs layout and accessibility checks on the same
page load when their route and viewport match. To compare against a
serial run, use `npm run test:browser -- --workers=1` on the same build.

The browser suite uses Astro preview for static pages and Wrangler Pages for
redirects and Functions. Both serve the same `dist/` build. `verify:pages`
also checks the entire sitemap through Wrangler before the browser suite runs.
Install the browser engines once after installing dependencies:

```sh
npx playwright install chromium firefox
```

CI also installs the engines' system libraries on its Ubuntu runner. On other
systems, resolve any missing browser libraries using the platform's supported
package manager. The suite does not require WebKit.

Use `npm run test:browser -- --grep "<scenario>"` for a focused interaction
change. The suite covers the published sitemap rather than pinning ordinary
editorial titles. It blocks third-party requests so a network outage elsewhere
does not decide a local regression result; `verify:links` independently enforces
the cutover and local resource contracts. Browser failure traces and screenshots
go to the ignored `test-results/` directory.

## Sveltia CMS

The static `/admin/` launcher opens the pinned Sveltia editor in `/admin/editor/`.
Collections and their configuration remain in `cms/`; records are validated by
`app/schemas/`. This is workflow orchestration, not a new editorial collection:
public pages and the launcher remain statically rendered, with no D1 editorial
storage. Only authentication and workspace GitHub operations run server-side.

**Sign in with GitHub** uses the existing `/auth` and `/callback` Pages Functions.
An encrypted, HttpOnly, Secure, same-site cookie holds the GitHub credential for
eight hours. It is never passed to the CMS, JavaScript storage, or a URL.
HKDF derives a purpose-specific encryption key from the existing server-side
`GITHUB_CLIENT_SECRET`; no additional session secret is required. Rotating the
OAuth secret signs everyone out without changing their saved work.
The CMS uses its supported OAuth handshake and custom API roots with an inert
session token; the gateway verifies the actual GitHub identity and repository
write access. Personal-token login is not supported by the remote gateway.
Local filesystem editing remains available through the separate loopback-only
launcher path described below; it does not use a remote workspace.

### GitHub sign-in setup on Pages

1. Open GitHub's [new OAuth app form](https://github.com/settings/applications/new).
   Create an **OAuth App**, not a GitHub App, under an account or organization
   that will maintain the site.
2. Set the application name to `AKSC CMS`, the homepage URL to
   `https://akscusa.org`, and the authorization callback URL to
   `https://akscusa.org/callback`. Leave Device Flow disabled. If an
   **Expire user access tokens** option is shown, disable it for this
   integration, which does not implement refresh tokens. Register the app.
3. Copy its **Client ID**, then select **Generate a new client secret** and
   keep the secret securely for the next step. Do not put either value in Git
   or paste the secret into chat.
4. In Cloudflare, open **Workers & Pages**, select the existing **Pages**
   project for `akscusa.org`, and choose **Production** under
   **Settings > Variables and Secrets**.
5. Add `GITHUB_CLIENT_ID` with the app's Client ID and `GITHUB_CLIENT_SECRET`
   with its client secret. Select **Secret / Encrypt** for **both** values,
   then save. If the client ID was previously saved as plaintext, replace that
   binding with a secret of the same name.
6. Keep the Pages build command
   `CMS_REPO=akscsfba/akscusa.org-frontend npm run build` and output directory
   `dist`. No `CMS_AUTH_BASE_URL` setting is needed: `backend.base_url` already
   points to `https://akscusa.org`.
7. Merge these changes into `main` of the repository connected to Pages and
   let the production deployment finish. If the code was deployed before the
   secrets were saved, create a new deployment afterward so it receives them.
8. Open `https://akscusa.org/admin/` and select **Sign in with GitHub**.
   Allow the popup and approve the OAuth app. Each editor needs write access
   to `akscsfba/akscusa.org-frontend`; an organization owner may also need to
   approve the OAuth app if the organization restricts third-party access.

Both credentials use Pages secrets because `wrangler.jsonc` is the source of truth
for plaintext runtime variables. A plaintext client ID entered only in the
dashboard is not sufficient for this deployment. Do not add OAuth credentials
to `wrangler.jsonc`, CMS configuration, or client-side code.

`ALLOWED_DOMAINS=akscusa.org` is committed in `wrangler.jsonc`; the function
validates the initiating site and popup message origin before releasing a token.
Use the canonical domain for OAuth, not a Pages preview URL or local dev server.
`_routes.json` limits function invocations to `/auth`, `/callback`, `/workspace`,
`/workspace/*`, `/api/program-registration`, `/api/auth/*`, `/api/organizers/`
and `/api/registrations/*`; other pages retain static-serving behavior. The gateway
reads the repository from the build-generated `/admin/workspace.json` through
the Pages `ASSETS` binding, not from caller input. `CMS_REPO` remains a build
setting, and an unset placeholder refuses workspace operations.

If sign-in still opens `api.netlify.com`, the browser is loading the old CMS
configuration: confirm the latest code is deployed and hard-refresh `/admin/`.
An OAuth client configuration error means one of the Pages secrets is missing;
save both in Production and deploy again. A GitHub redirect URI error means the
OAuth app's callback URL does not match `https://akscusa.org/callback`.

### Review workflow

1. Sign in at `/admin/`. One active branch is created or resumed for your stable
   GitHub user ID, across reloads and devices: `content/<id>/batch-<generation>`.
   Generation zero is the first batch; later generations use the last merged
   batch PR number. GitHub's atomic branch creation resolves duplicate requests.
2. Select **Open editor**, then **Sign in with GitHub** inside Sveltia. This
   second, supported handshake uses your existing session; it does not request
   another GitHub grant. Sveltia has no public login-injection API in 0.201.1.
   **Full screen** expands the editor to the browser window while keeping the
   workspace controls available. **Exit full screen** or Escape returns to the
   embedded view without reloading the editor or losing unsaved changes.
3. Use the existing collection forms. In simple mode, the vendor's **Save**
   action means **save to your workspace branch**, not publish to the live site.
   Save an author, then select that author when adding a book, then select that
   book in a reading. Saved relations, taxonomy, uploads, and deletions all use
   the same branch immediately. There are no per-entry PRs.
4. Finish saving, then **Submit for review** in the launcher. Every saved change
   is included; unsaved form edits are not. Main is merged into the workspace
   without force-updating it. Conflicts stop submission with an explicit error:
   resolve them on GitHub (or locally) without resetting the branch, then refresh.
   A workspace with no file differences cannot be submitted.
   The launcher shows **Submitting…** and locks conflicting controls until
   submission and status refresh finish, without reloading the editor. If a
   request fails, its error remains visible and the controls become available
   for retry; closed pull requests must be reopened first.
5. Submission opens **one normal, non-draft PR** to main; duplicate submission
   returns the same open PR. Further saves update it. CI runs on the normal PR,
   and Cloudflare's configured Git integration supplies previews. Preview URLs
   are available on the GitHub PR; do not rely on vendor-generated repository
   links, which treat the custom gateway host as a GitHub Enterprise host.
6. Review and merge on GitHub under existing production protections. Refresh
   workspace status after merging, close old editor tabs, and open the next
   batch from fresh main. Old branches are not reset, reused, or automatically
   deleted. Ordinary saves use GitHub's expected-head comparison; stale tabs
   and requests cannot overwrite newer saves or write to a retired batch.
   Each editor also holds a private, path-scoped snapshot cookie: the pinned
   CMS refetches the head before saving, so a GitHub expected-head check alone
   would not detect a stale form. Another tab's save or a main sync invalidates
   that snapshot. Copy any unsaved text, choose **Reload editor**, and reapply
   it to the latest data. Reloading or switching batches asks before closing
   an open editor; successful saves advance only that editor's snapshot.

A PR **closed without merging** is not a completed batch. Its branch and work
are preserved; use **View pull request**, explicitly reopen it on GitHub, and
refresh. Missing unmerged branches, multiple active batches, or commits arriving
after a merge block automatic rollover. A maintainer must recover/reconcile
that work first; never delete a branch just to clear the error. This release has
no automatic discard or partial-batch migration tool.

Branch names are not permissions. Every gateway operation checks the signed-in
GitHub identity and repository write access. Mutations allow only the current
branch and editorial/media paths, with no fallback to main; raw YAML has inert
`workspace-required`/uninitialized-gateway defaults. The gateway rejects
cross-origin writes and returns authenticated data with `Cache-Control: no-store`.
Keep production branch protection/rulesets requiring validation and appropriate
reviews: users with repository access can still use Git outside this interface.
OAuth requires repository Contents and Pull requests write access, not stage
labels or an enrichment automation credential.

The frontmatter **`draft`** flag is independent of the batch. Merging does not
clear `draft: true`; it remains hidden in production-style previews and builds.
Clear that content flag when an entry should appear. Media remains public once
deployed; draft is not a confidentiality control.

### Legacy entry migration

The legacy `cms/<collection>/<slug>` branches have been retired. Unpublished
entries and their media were combined into the owning editor's
`content/<id>/batch-0` branch without changing or publishing their contents.
The original branch heads remain recoverable through `cms-cutover/` Git tags.
Signing in after deployment resumes that batch; submitting it creates one PR.

Workspaces are enabled in `wrangler.jsonc` and use the existing OAuth setup.
`CMS_WORKSPACES_ENABLED` can be set to `"false"` to pause remote editing; it is
not a setup step. No additional Cloudflare secret is needed.

Close old editor tabs and reload `/admin/` after deployment. If Sveltia retained
a legacy token sign-in, sign out inside the editor and choose **Sign in with
GitHub** again. Do not copy tokens or manipulate vendor storage. If an old tab
recreates a `cms/` branch, the gateway preserves it and blocks batch editing
until its new work has been recovered. Keep main branch protection: old GitHub
grants cannot be retroactively revoked by this code.

### Backend repository

`cms/public/admin/config.yml` ships the placeholder `OWNER/REPOSITORY`. The
backend commits to whatever that names, from a local dev server just as readily
as from the deployed site, so keeping it inert means local testing cannot reach
the live site. A test enforces it.

`CMS_REPO` names the real repository. It applies to `astro build` and the dev
server, and is read from the shell and `.env`.

- Cloudflare Pages: set it in the build command under Settings > Build.

  ```sh
  CMS_REPO=akscsfba/akscusa.org-frontend npm run build
  ```

- GitHub Actions validation: `gh variable set CMS_REPO --body <owner>/<repo>`.

Remote workspaces are deliberately unavailable on local and preview origins.
For local verification, run `npm run test -- functions/_lib scripts/cms` and,
after building, `npm run test:browser -- workspace.spec.ts local-cms.spec.ts`.
The full-path browser case uses the exact 0.201.1 bundle, native forms, actual
OAuth state/session handlers, `handleWorkspace`, gateway authorization and
path-scoped editor leases. Only upstream GitHub/OAuth is simulated; the adapter
faithfully applies each real `Set-Cookie`, and the browser returns those cookies.
Four author/book/reading/media saves advance Git heads and leases, related
entries are selectable before merging, and repeated submission creates one PR.
Separate launcher error/layout tests still mock workspace responses. No tests
write to real GitHub. A pinned Chromium view-transition cancellation can emit
the nonfatal `AbortError: Transition was skipped` during editor restart; the
vendor is not patched or forked to suppress it.

For an authenticated deployment trial, use a separate test repository and
canonical test host with its own OAuth app, allowed domain, and
build `CMS_REPO`. Do not point local testing at the production repository.

### Editing a local checkout

Run `npm run dev`, open `http://localhost:4321/admin/`, and choose **Edit local
checkout**, then **Work with Local Repository**. Use a Chromium browser with
File System Access support and select this repository's root folder. Saves
change checkout files directly, including entry-owned media. Commit, review and
publish them with your normal Git workflow; this mode does not create batches
or PRs and needs no OAuth/Cloudflare secrets or workspace enablement.

The separate `/admin/local/` bootstrap accepts only `localhost`, its subdomains,
or `127.0.0.1`. It overrides the repository and every remote API/auth endpoint
with inert local values even if `CMS_REPO` is configured, and limits network
connections with a local-only CSP. It never calls the workspace gateway and
refuses initialization on the production host. Sveltia 0.201.1 requires a Git
backend and a nonempty `auth_methods` list even for its supported filesystem
mode. Consequently its remaining **Sign in with GitHub** button deliberately
opens a nonexistent local endpoint; choose **Work with Local Repository**,
not that button. Personal-token sign-in is hidden.

Browser coverage replaces only the OS directory picker with real browser OPFS
filesystem handles and exercises native Sveltia serialization/writing. Firefox
checks the isolated bootstrap but skips filesystem writing because it lacks
the required File System Access picker.

### Entry-owned static media

Use an entry's image/file controls to upload beside its `index.md`. Media-owning
collections use a per-entry media directory and publish through
`/media/<collection-folder>/<slug>/...`. The development server and production
build expose the same paths. No separate bucket or account is required.

The CMS configuration uses explicit templates, for example:

```yaml
path: "{{slug}}/index"
media_folder: /cms/content/articles/{{slug}}
public_folder: /media/articles/{{slug}}
```

Do not replace the media folder with an empty string: the pinned CMS then writes
bare filenames despite `public_folder`, which do not match this site's public
media contract.

The entry directory is the ownership unit. Keep its slug stable; permalink
changes need the reviewed whole-directory procedure above, not a Markdown-only
CMS rename. Removing a published entry still goes through review. The global
media library is for genuinely shared files, not a substitute for entry
ownership.

The media projection accepts PNG, JPEG, WebP, and PDF files, not Markdown,
configuration, or symlinks. Assets remain publicly addressable independently of
the entry's HTML `draft` flag, as uploads were before colocation. Draft is an
editorial visibility control, not secret storage.

Deleting an entry is not permission to delete an image or PDF another entry
uses. Retained, unreferenced files can be reviewed as housekeeping; a missing
referenced file must still fail the content or link gate. Remove shared assets
only after checking their references, in the same reviewed change where needed.

## Program registration

Start with the **[Programs guide](docs/programs.md)** for a complete event
example, the publishing checklist and the registration architecture.

Leave **Registration** blank on a program or conference for no registration.
Otherwise create an entry in **Registrations** and select it on the event.
In the registration entry, set `registrationUrl`
for an external form, or set `registrationClosesAt` in Pacific time and add
**Registration questions** for an AKSC form. Keep the slug stable once
registration opens: the event slug identifies the attendee list by default.
Only published, linked forms are served. Never store responses in Sveltia.

Each event defines its own questions, order and required fields. No fields
are added automatically. Give each question a unique label and a permanent
field ID (`key`), then choose a control. The ID becomes the D1 column and
CSV header. Use lowercase letters, numbers and underscores, starting with a
letter. Reserve `email` for verified email. Keep IDs unchanged when editing
labels, and never reuse a retired ID for an unrelated question.

- **Text box** accepts any short answer. Optionally add suggestions or choose
  a format for name, verified email, phone or organization.
- **Long answer** accepts multiple lines of text.
- **Dropdown** needs a list of choices. Add an Other prompt for a write-in answer.
- **Checkbox** without choices records Yes or No. Required means the visitor
  must check it. With choices, visitors can select multiple options; required
  means at least one. Each selected choice gets a line in the same CSV cell.

Required verified email is the primary key automatically. If email is optional
or omitted, mark exactly one other required text box as **Primary key**.
Choose something unique per attendee, not a shared value such as an organization.
Keep that field ID and its primary-key setting fixed after registration opens.
Phone fields accept ten-digit US numbers with or without `+1` and international
numbers with an explicit `+` country code. The browser and server use the same
Zod rules. Numbers are stored with their country code, for example
`+14085550100`, or digits only (`14085550100`) when used as a primary key.
This checks the format, not ownership of the number.

For example, a walk can use a membership ID instead of email:

```yaml
registrationQuestions:
  - label: Membership ID
    key: member_id
    type: text
    required: true
    primaryKey: true
  - label: Preferred route
    key: route
    type: select
    required: true
    options: [Short, Long]
```

Only use the **Verified email** text box format when needed. If an address is supplied,
Gmail sends a six-digit code and the first verified registration per event and email
wins. Without an address, registration submits directly. The first submission
for the chosen key wins even if the visitor registers from a different device.
After the first verified email registration, Gmail sends a receipt with the
published event details and schedule. Duplicate submissions
do not send another receipt. If delivery fails, the registration stays saved
and the page tells the visitor to keep the event details. Requests without
email receive only the on-page acknowledgement.

`/program-registration.json` contains the current questions, paths and deadlines
for published events. The Pages Function validates answers by permanent
field ID, not by position, before writing to `REGISTRATIONS_DB`.

Programs use `registrations_<slug>` and conferences use
`registrations_conference~<slug>` by default. To avoid a collision
before opening registration, set **Registration
table suffix** (`registrationTableSuffix`) instead of changing the URL or
creating a database. Use that suffix in place of the slug for exports.
Changing it later selects a different table; it does not move existing rows.
The first direct submission or code verification creates it automatically.
The primary key is a non-null `TEXT` column. Other answers use nullable `TEXT` columns. Multiple selections
share one column separated by line breaks. On the next submission a new ID
adds a column; reordering or rewording a question does not. Removing a field
leaves its column intact for historical reporting.
Keep the slug stable, including after form changes.
The temporary `registration_codes` table is shared across active events
so Gmail limits apply across the whole account.

To test with synthetic details locally, run `npx wrangler d1 migrations apply
REGISTRATIONS_DB --local`, then `npm run build` and `npx wrangler pages dev dist`.
The Astro dev server alone does not run Pages Functions.

### Turnstile for registration

Built-in forms run a managed Cloudflare Turnstile check after field validation,
before each code send, resend or direct registration. The Pages Function checks
the token with Siteverify before sending mail or writing an attendee record.
Entering a code uses the existing one-time verification and attempt limits.
External registration links are unaffected.

Production uses the `akscusa.org` widget. Registration pages on the bare
`akscusa-org-frontend.pages.dev` production hostname redirect to `akscusa.org`.
Branch and deployment subdomains use the preview widget. Public sitekeys are in
`app/features/registration/turnstile.ts`. Keep each matching private key in
the encrypted Pages secret `TURNSTILE_SECRET_KEY` for that environment.
When changing domains or widgets update the hostname configuration and
public keys together. Deploy after saving the secrets. Missing credentials
or a failed verification prevent submission.

For localhost only, put Cloudflare's **always passes** [test secret](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)
in the ignored `.dev.vars` as `TURNSTILE_SECRET_KEY` and restart Wrangler.
The browser uses the matching public test sitekey on loopback. Never deploy
test credentials. Local testing still needs a connection to Cloudflare;
automated tests simulate the widget and Siteverify without live credentials.

### Gmail setup for registration

Use a dedicated AKSC sender. Only the organizer authorizes Gmail; visitors can
register from any email provider.

1. In [Google Cloud](https://console.cloud.google.com/), enable the Gmail API.
   Configure Google Auth Platform branding and audience. Request only
   `https://www.googleapis.com/auth/gmail.send`. For external apps in Testing,
   add the sender as a test user. Testing refresh tokens normally expire after
   seven days; configure the appropriate production or internal audience
   before launch and complete Google's review if required.
2. Create a **Web application** OAuth client. To use Google's
   [OAuth Playground](https://developers.google.com/oauthplayground/), register
   `https://developers.google.com/oauthplayground` as an authorized redirect URI.
   In the Playground settings, select **Use your own OAuth credentials**, enter
   the client ID and secret, and select offline access. Authorize only the
   `gmail.send` scope above as the sender. Exchange the authorization code
   and save the refresh token privately. Remove the Playground redirect URI
   when done. Never use a Gmail password.
3. In Cloudflare Pages **Settings → Variables and Secrets**, add encrypted
   `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and
   `REGISTRATION_HMAC_KEY`. The registration key is independent of Gmail. It
   protects verification codes, rate-limit identifiers and retry fingerprints.
   Generate a separate key per environment with `openssl rand -hex 32`.
   When renaming `REGISTRATION_CODE_SECRET`, keep its existing value so pending
   codes and rate limits remain valid. Never put secrets in `wrangler.jsonc`, Git, logs,
   chat, or client code. Use separate test credentials for trusted previews
   and local testing in the Git-ignored `.dev.vars` file. Do not supply
   production credentials to preview builds.
4. Apply the migrations below and restart Pages locally or redeploy the
   configured environment. Missing credentials prevent new codes from being sent.
   `npm test -- scripts/registrations/verification.test.mjs` exercises the flow
   without Google credentials or real mail.

Codes expire in ten minutes, allow five attempts and can be used once. A
replacement supersedes the previous code only after Gmail accepts the send.
Failed resends do not reset the previous code’s expiry or attempt count.
Sends are limited to one per
minute and five per hour per address, 30 per hour per client IP, and 400 per
rolling day per database, including failed deliveries. These limits cover
verification codes only. Each new verified registration also uses one confirmation
email from the same Gmail quota. These limits do not
reserve Gmail quota for other uses of the mailbox.

`wrangler.jsonc` binds `REGISTRATIONS_DB` to `akscusa-registrations` in
production and `akscusa-registrations-preview` in Pages previews. Restrict D1
access to authorized organizers. For future schema changes, sign in with
`npx wrangler login` and apply migrations to preview before production:

```sh
npx wrangler d1 migrations apply REGISTRATIONS_DB --env preview --remote
npx wrangler d1 migrations apply REGISTRATIONS_DB --remote
```

### Organizer dashboard

`https://akscusa.org/registrations/` is a static shell, not a CMS collection.
Only the Pages Functions return private data. They check the current D1
permissions on every request, independently of CMS and repository access.
Attendees do not need a GitHub account.

1. Apply the migrations above, including `0004_organizers.sql`.
2. Register a **separate GitHub OAuth App** for AKSC Organizers. Set the homepage
   to `https://akscusa.org/registrations/` and the callback to
   `https://akscusa.org/api/auth/github/callback`. No repository scopes are needed.
   Set `ORGANIZER_CLIENT_ID` and `ORGANIZER_CLIENT_SECRET` as encrypted Pages
   production secrets before deploying. Do not reuse the CMS app.
3. Confirm the first admin's identity and look up their permanent numeric ID with
   `gh api users/USERNAME --jq '{id,login}'`. In the production registrations
   D1 console, substitute the actual values in this statement:

   ```sql
   INSERT INTO organizers (github_id, github_login, role)
   VALUES (<numeric ID>, '<GitHub login>', 'admin');
   ```

4. Sign in and open **Manage access**. Find an account by username, verify
   the linked profile and ID, then select its events or grant admin access.
   Admins see all events and can manage other accounts, not their own.
   Revoking a user removes their assignments and sessions immediately.
   Sessions expire after eight hours. Only a digest of the session cookie is
   stored, not the GitHub token.

The list includes published forms before the first signup, plus stored events
after registration closes. Archived tables use their suffix and column IDs
when labels are no longer published. Never reuse a suffix for another event:
it identifies both the saved answers and the access grants. Direct D1 access
bypasses these restrictions and should be limited to trusted operators.

### Export registration lists

An organizer with D1 access can generate one private CSV per event with
registrations. From the repository root, discover the event tables, then
pipe the results directly to the exporter. The generated read-only query
contains table and column names only, never attendee answers. Run both steps for each export:

```sh
query=$(npx wrangler d1 execute REGISTRATIONS_DB --remote --json \
  --command="SELECT m.name, p.name AS column_name FROM sqlite_schema m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name GLOB 'registrations_*' ORDER BY m.name,p.cid" \
  | node scripts/registrations/prepare-export.ts) &&
npx wrangler d1 execute REGISTRATIONS_DB --remote --json \
  --command="$query" \
  | npm run export:registrations
```

For just the symposium, append `-- --program=aksc-2027-winter-symposium` to the npm command.
Use `--local` instead of `--remote` for local test data. Each run creates a
fresh, Git-ignored `registration-exports/export-…/` directory containing
`<event-slug>.csv` files with that event's questions and UTC timestamps.
When questions change, each distinct field ID gets a column. Older requests
with unverified email addresses are excluded. Requests without email are
included with no verification timestamp.
Share only with authorized organizers
and delete the files when no longer needed. Do not publish them through Pages.

## Customer orders

Cloudflare D1 is the system of record. The order flow is not implemented, so no
schema or binding is created speculatively. When work starts:

1. `npx wrangler d1 create akscusa-customer-orders`.
2. Uncomment and complete the `ORDERS_DB` binding in `wrangler.jsonc`.
3. Add versioned SQL migrations before any order routes.
4. Move those routes to Cloudflare server rendering, keeping editorial pages
   prerendered.

Order writes must run server-side. Never put customer details, payment
credentials, or order records in Markdown, R2, client bundles, or logs.

## Cloudflare Pages

Production uses Pages' native Git integration:

1. Connect the repository and set the production branch to `main`.
2. Build command `CMS_REPO=<owner>/<repo> npm run build`, output directory
   `dist`.
3. Leave the deploy command empty. If your build flow requires one, use
   `npm run deploy:pages`; never `wrangler deploy`, which targets Workers.
4. Set `NODE_VERSION` to `24.20.0`.
5. Complete [GitHub sign-in setup](#github-sign-in-setup-on-pages), adding both
   `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` as encrypted Production secrets
   before deployment.

If a newly added variable seems missing, the deployment may have reused a cached
build; clear the build cache under Settings > Build and retry.

For `npm run deploy:pages`, create an API token with **Account > Cloudflare
Pages > Edit**, scoped to the account owning the project, and set it as
`CLOUDFLARE_API_TOKEN`. A user's account role does not widen an under-scoped
token.

Pull request previews come from the same Git integration, so no deployment
workflow is needed. `.github/workflows/validate.yml` only runs `npm run
validate`, and skips draft pull requests: the CMS opens one per saved entry, and
validation waits until the entry leaves Draft and the request is marked ready
for review. It also runs on pushes to `main`, so direct changes are not invisible
to CI. This does not itself prevent deployment or replace branch protection.
Set the `CMS_REPO` repository variable so that build matches the deployed one.

## Figma

Figma MCP setup is deferred. Guidance for implementing supplied designs lives in
`.github/instructions/figma.instructions.md`. Add the Figma Dev Mode MCP server
with Copilot CLI's `/mcp add` flow when ready.
