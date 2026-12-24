import { registrationForms } from "~/features/editorial/queries/registrations";

export async function GET() {
  return Response.json(await registrationForms());
}
