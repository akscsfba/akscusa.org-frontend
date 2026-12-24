import { expect, it } from "vitest";
import { registrationRequestId } from "./request-id";

it("reuses a lost submission's ID only while the submitted answers match", () => {
  const requestId = registrationRequestId();
  const submission = (member: string) => {
    const data = new FormData();
    data.set("action", "register");
    data.set("question_member_id", member);
    data.append("question_sessions", "Morning");
    return data;
  };
  const first = requestId(submission("AKSC-24"));
  expect(requestId(submission("AKSC-24"))).toBe(first);
  const corrected = submission("AKSC-42");
  const second = requestId(corrected);
  expect(second).not.toBe(first);
  corrected.append("question_sessions", "Afternoon");
  expect(requestId(corrected)).not.toBe(second);
});
