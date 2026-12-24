import type {
  RegistrationQuestion,
  RegistrationSettings,
} from "~/schemas/registration";

export interface RegistrationForm {
  id: string;
  path: string;
  eventTitle: string;
  date: string;
  schedule?: string;
  location?: string;
  summary?: string;
  organisers?: string[];
  agenda?: string[][];
  closesAt: number;
  questions: RegistrationQuestion[];
}

export interface Registration {
  href: string;
  form?: RegistrationForm;
}

export function registrationFor(
  {
    registrationUrl,
    registrationClosesAt,
    registrationQuestions,
  }: RegistrationSettings,
  event: Omit<RegistrationForm, "closesAt" | "questions">,
): Registration | undefined {
  if (registrationUrl) return { href: registrationUrl };
  if (!registrationClosesAt) return;
  return {
    href: "#register",
    form: {
      ...event,
      closesAt: registrationClosesAt.getTime(),
      questions: registrationQuestions ?? [],
    },
  };
}
