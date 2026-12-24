import { programRegistration } from "~/features/programs/presenters";
import { registrationManifest } from "~/features/registration/manifest";
import { agendaLines } from "~/features/editorial/agenda";
import { loadEditorialEntries } from "./entries";

export async function registrationForms() {
  const programs = await loadEditorialEntries("programs");
  return registrationManifest(
    programs.map((entry) => {
      const form = programRegistration(entry)?.form;
      return form && entry.rendered
        ? { ...form, agenda: agendaLines(entry.rendered.html) }
        : form;
    }),
  );
}
