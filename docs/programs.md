# Programs: publishing and registration

The [2027 Winter Symposium](../cms/content/programs/jan-2027-symposium/index.md)
is a Programs entry. Its [registration entry](../cms/content/registrations/jan-2027-symposium/index.md)
owns the questions, deadline, note and table suffix.
The site handles layout, validation, registration and confirmation emails.
The form does not collect money, enforce a seat limit or issue tickets.

- [Create an event](#create-an-event)
- [Preview, publish and close](#preview-publish-and-close)
- [How registration works](#how-registration-works)
- [Operate and troubleshoot](#operate-and-troubleshoot)

## Create an event

### Choose the registration path first

Programs and conferences have one optional **Registration** selector.
Create the form or external link in **Registrations**, then select it on
the event. Publish both entries. Unlinked forms do not accept responses.

| What visitors need                                       | What to configure in Programs                               | Where responses go                                 |
| -------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------- |
| Read the announcement or walk in                         | Leave the event's Registration selector blank.              | No responses collected.                            |
| Register with a partner or an existing ticketing service | Set `registrationUrl` only.                                 | The external service, not AKSC's D1 or CSV export. |
| Register on this site                                    | Set `registrationClosesAt` and add `registrationQuestions`. | The event's private D1 table.                      |

Do not combine the external URL with an AKSC deadline. A registration note
explains admission or seating; it does **not** enable registration, set a
price or reserve seats.

### Author a program

1. Sign in at `/admin/`, open the editor and choose **Programs**. Create a new
   entry for each occurrence that needs its own attendee list. Choose a durable
   slug such as `2027-community-workshop`. Reusing last year's slug also reuses
   its registrations and duplicate checks.
2. Set the title, calendar date, kind (`event` or `initiative`), status
   (`scheduled` for an upcoming program) and a short summary. Include the
   time zone in **Time** and the room, address or online instructions in
   **Location**. Add organizers, topics and resources as appropriate.
3. Upload an **Event photograph** or choose one from the site's media library.
   External photo URLs aren't supported. Leave the photograph blank for
   the standard header. Use **Posters and flyers** for original artwork.
   With a photograph and agenda, a single flyer leads the page and the
   photograph appears beside the form on wide screens while signup is open.
   Add meaningful alt text and credits. Keep files beside `index.md` and use
   `/media/programs/<slug>/<filename>` in Markdown. A draft is not private
   storage: never upload attendee lists or payment records as media.
4. If using AKSC registration, enter the deadline in **Pacific time** in the
   linked registration entry. The CMS
   saves it in UTC. This is independent of the event's calendar date and
   displayed time. Add only questions the organizers need, in display order.
5. Write the description and optional schedule in **Details**. A level-two
   heading containing the word `Schedule` or `Agenda` selects the agenda
   layout. Use one list item per time slot, with the time first and indented
   content below. Put a cover image in its own paragraph inside the list item
   to enable the in-page viewer. Keep two books in one slot if they share a
   discussion. Without that heading, the page uses ordinary editorial prose.

### Example: a free workshop with email verification

The CMS writes two entries. First, `cms/content/registrations/workshop-signup/index.md`:
This example is a draft; replace the sample details before publishing. The
deadline is **9:00 AM Pacific on April 10, 2027**, one hour before the event.

```markdown
---
title: "Community workshop signup"
draft: true
registrationNote: "Free admission. Please register in advance."
registrationClosesAt: "2027-04-10T16:00:00Z"
registrationQuestions:
  - label: Your email
    key: email
    type: text
    format: email
    required: true
  - label: Food preference
    key: food_preference
    type: select
    required: true
    options: [Vegetarian, Meat, No food]
  - label: Questions for the speakers
    key: speaker_questions
    type: textarea
    required: false
---
```

Then `cms/content/programs/2027-community-workshop/index.md`:

```markdown
---
title: "Community workshop"
date: "2027-04-10"
kind: event
status: scheduled
schedule: "10:00 AM to 1:00 PM Pacific"
location: "Community Center, Room 2"
organisers:
  - Ambedkar King Study Circle
summary: "Read and discuss the selected essays in small groups."
registration: workshop-signup
topics: []
featured: false
draft: true
---

Bring a copy of the reading. First-time participants are welcome.

## Schedule

- **10:00 AM – 10:15 AM**

  ### Introduction

- **10:15 AM – 1:00 PM**

  ### Small-group discussion

  **Facilitators:** AKSC volunteers
```

For a complete example with media, see the [2027 Winter Symposium entry](../cms/content/programs/jan-2027-symposium/index.md).
For a form **without email**, see the [membership ID example](../README.md#program-registration).

### Choose a unique identifier

No name or email is inserted automatically. A required **Verified email**
text box with ID `email` is automatically the primary key. Otherwise, even
when email is optional, mark exactly one other required text box **Primary
key**. Use an identifier unique to one person, not a shared organization,
meal choice or household phone. A non-email key prevents duplicates but does
not prove the visitor owns that identifier.

Give each question a unique label and permanent field ID. Use 1–48 lowercase
letters, digits or underscores, starting with a letter. The ID is both the
SQL column and CSV header. Keep the event slug, primary key and field IDs
stable. Rewording or reordering is safe. A new ID adds a column on the next
write; retiring a question preserves its history. Never repurpose an old ID.
Changing the primary key after table creation requires a deliberate database
migration, not just a CMS edit.

The editor supports up to 20 questions and 40 options per question. See the
[control and validation rules](../README.md#program-registration) for text
formats, checkbox groups, dropdowns and write-in answers.

## Preview, publish and close

1. **Check the content.** `npm run dev` shows drafts at
   `http://localhost:4321/programs/<slug>/`. Check the index link, headline,
   date, location, agenda and registration action. Astro dev alone does not
   run the Pages Function.
2. **Check a production-style build.** Clear the entry's Draft flag on the
   review branch first: `npm run build` omits drafts, including from the form
   manifest. Use synthetic data. From the project root:

   ```sh
   npx wrangler d1 migrations apply REGISTRATIONS_DB --local
   npm run build
   npx wrangler pages dev dist --ip 127.0.0.1 --port 8788
   ```

   Visit `http://127.0.0.1:8788/programs/<slug>/#register`. Rebuild after
   content changes. For email forms, configure a test sender using the
   [Gmail setup](../README.md#gmail-setup-for-registration) or use the
   simulated delivery tests below. Never put production secrets in a preview.

3. **Exercise the actual event.** At 320, 375, 768 and 1440 pixels, check the
   form with keyboard and touch, including enlarged text. Try an invalid
   answer, a valid registration and a duplicate. Check the correct event
   table and CSV. For an optional email try both paths. For an external form,
   follow the link and check the provider's own closing and payment rules.
4. **Submit for review.** Saving in Sveltia updates the workspace branch.
   Select **Submit for review**, inspect the Pages preview and follow the
   [review workflow](../README.md#review-workflow). Pages deploys from
   `akscsfba/akscusa.org-frontend` on `main`, not from a contributor's fork.
   For the first launch or a backend change, complete the
   [Turnstile setup](../README.md#turnstile-for-registration) and
   [D1 and Gmail setup](../README.md#gmail-setup-for-registration) in the
   target environment before announcing registration.
5. **Close and archive.** At the deadline the browser removes the form,
   signup links and note, and the server rejects new requests without a rebuild.
   The next build also omits the closed form from the manifest and HTML.
   To close early, clear **Registration** on the event and publish.
   Set `status: concluded` after the event and publish again. This keeps the
   page available but removes registration. External forms must also be
   closed at their provider. Export the list privately and follow the
   organization's retention policy.

## How registration works

Programs are recurring records that organizers publish without a
developer. They belong in Sveltia. Astro renders public content statically;
only registration requests need server-side code. A new event does not need a
custom route, new CMS collection, payment database or event-specific component.

```text
Program + linked registration → Astro build → /programs/<slug>/
                                            → /program-registration.json (public rules)

Visitor → POST /api/program-registration → check published rules and deadline
                                         ├─ email supplied → Gmail code → verify
                                         └─ no email → validate chosen key
                                      → D1 registrations_<event-id> → private CSV
```

| Responsibility                            | Source of truth                                                                                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Editor and build-time validation          | `cms/public/admin/config.yml`, `app/schemas/editorial.ts`, `app/schemas/registration.ts`, `app/schemas/registration-column.ts`         |
| Listing and event page                    | `app/features/programs/components/ProgramsOverview.astro`, `app/pages/programs/[slug].astro`, `app/features/programs/presenters.ts`    |
| Shared form                               | `app/features/registration/presenters.ts`, `app/features/registration/components/EventRegistration.astro`, `RegistrationField.astro`   |
| Published form definitions                | `app/features/editorial/queries/registrations.ts` → `app/features/registration/manifest.ts` → `app/pages/program-registration.json.ts` |
| Shared field parsing and browser behavior | `app/features/registration/registration-fields.ts`, `registration-validation.ts`, `registration.ts`                                    |
| Server endpoint and routing               | `functions/api/program-registration.ts`, `cms/public/_routes.json`                                                                     |
| Delivery, code checks and writes          | `functions/_lib/registration-mail.ts`, `registration-codes.ts`, `event-identifiers.ts`, `event-table.ts`                               |
| Bindings, migrations and exports          | `wrangler.jsonc`, `migrations/registrations/`, `scripts/registrations/`                                                                |

The published manifest contains questions, event paths and deadlines, **not answers or
secrets**. The endpoint checks the request origin, looks up the event ID in the
deployed manifest and validates answers against that definition, not rules
sent by the visitor. Field IDs rather than question positions connect answers
to columns. Only validated identifiers enter SQL; values are bound parameters.

Before sending or resending a code or submitting without email, the browser
obtains a new Turnstile token. The server verifies it against Cloudflare,
including the expected hostname and action. A failed check blocks the request
without clearing answers. See [Turnstile setup](../README.md#turnstile-for-registration).

With an email answer, `send` requests a code and `verify` submits the code
and answers. Gmail uses send-only OAuth. The shared `registration_codes`
table stores keyed digests and limits attempts and resends across events.
Consuming the code and writing the registration happen in one D1 batch.
After a new verified row is saved, Gmail sends a receipt with the event
details, a link to the public page, and any list under a Schedule or Agenda
heading. Both plain text and HTML come from the published entry. A mail
failure does not undo the registration.
Without an email answer, `register` submits directly. `request_id` prevents
duplicate retries; the event's primary key prevents a second entry for the
same identifier. **A duplicate can return success without changing the first
row.** The public form is not an edit or lookup tool.

### Storage and reporting

By default the event ID is the program slug or `conference~<conference-slug>`,
not the registration entry slug. The symposium keeps its original
`registrationTableSuffix` after the page moved to `/programs/jan-2027-symposium/`,
so its table and export remain
`registrations_aksc-2027-winter-symposium` and `aksc-2027-winter-symposium.csv`.

If the default name is taken, set **Registration table suffix** before
publishing. This changes the table and CSV names without changing the public
page or email links. Check archived lists too: the build
checks only forms in the current manifest. Changing the suffix does not rename
an existing table or copy attendee data. Keep the suffix fixed once in use.

`REGISTRATIONS_DB` selects the environment's database. Each event table
contains `request_id` (unique), `registered_at` (UTC), `email_verified_at`
(nullable) and one `TEXT` column per question. The table is created on a
direct registration or verification attempt, not by saving a CMS entry.
An optional email also has a unique index when supplied. No form-version
table is required. The old `program_registrations` table is not the live
attendee list.

For example, if the workshop above has registrations, run this in the
appropriate D1 console. Quote the table name because the slug has hyphens.

```sql
SELECT food_preference, COUNT(*) AS registrations
FROM "registrations_2027-community-workshop"
GROUP BY food_preference;
```

These are registrations, not attendance counts. Use the
[private CSV procedure](../README.md#export-registration-lists) for organizer
lists. Do not put responses in Git, Sveltia, `dist/`, public media or logs.

## Operate and troubleshoot

| Symptom                         | Check first                                                                                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing page or Register action | Check Draft, program status, registration mode, deployed build and deadline. A photo does not enable registration.                                                              |
| Submission fails on localhost   | Use Wrangler on port 8788, not Astro on 4321. Check local migrations and `.dev.vars`.                                                                                           |
| `400` or `410`                  | `400`: check required answers, choices and action. `410`: the event is absent from the manifest or its deadline has passed.                                                     |
| `422` or `429`                  | Use the latest code for the event and address. Codes expire after ten minutes or five attempts. Wait before resending; see [limits](../README.md#gmail-setup-for-registration). |
| `503`                           | Check the deployed manifest, D1 binding and migrations, unchanged primary key, Gmail credentials and sending quota. Never log form bodies, codes or tokens.                     |
| Missing row or file             | Confirm local vs. preview vs. production, successful verification, duplicate key and the event slug. Empty events produce no CSV.                                               |

For implementation changes, run focused checks first:

```sh
npm test -- app/features/registration scripts/registrations scripts/cms/editor-contracts.test.ts
npm run build
npm run test:browser -- programs.spec.ts
```

The mail tests simulate Google and the browser tests mock registration
responses. Neither proves delivery to a real inbox. The browser scenario
targets the 2027 Winter Symposium, including the flyer, schedule, form and
confirmation agenda. Update the scenario when archiving the event.
Run `npm run validate` before release.
