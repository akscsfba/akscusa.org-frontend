import type { RegistrationForm } from "./presenters";

export type PublishedForm = Omit<RegistrationForm, "id">;

export function registrationManifest(
  registrations: (RegistrationForm | undefined)[],
) {
  const forms: Record<string, PublishedForm> = Object.create(null);
  for (const form of registrations) {
    if (!form) continue;
    const { id, ...details } = form;
    if (Object.hasOwn(forms, id))
      throw new Error(
        `Duplicate registration ID: ${id} for ${forms[id].path} and ${details.path}. Choose a unique registration table suffix.`,
      );
    forms[id] = details;
  }
  return forms;
}
