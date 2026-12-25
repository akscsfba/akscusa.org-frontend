import {
  registrationFor,
  type Registrations,
} from "~/features/registration/presenters";
import { byId, loadPublished } from "~/lib/collections";
import { registrationManifest } from "~/features/registration/manifest";
import { agendaLines } from "~/features/editorial/agenda";
import { loadEditorialEntries } from "./entries";

export async function loadRegistrations(): Promise<Registrations> {
  const entries = await loadPublished("registrations", byId);
  return new Map(entries.map(({ id, data }) => [id, data]));
}

export async function registrationForms() {
  const [programs, conferences, registrations] = await Promise.all([
    loadEditorialEntries("programs"),
    loadEditorialEntries("conferences"),
    loadRegistrations(),
  ]);
  return registrationManifest(
    [...programs, ...conferences].map((entry) => {
      const form = registrationFor(entry, registrations)?.form;
      return form && entry.rendered
        ? { ...form, agenda: agendaLines(entry.rendered.html) }
        : form;
    }),
  );
}
