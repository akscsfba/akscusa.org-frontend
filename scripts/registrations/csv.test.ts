import { expect, it } from "vitest";

import { registrationFiles } from "./csv";

const entry = {
  program: "public-talk",
  email: "reader@example.org",
  answers_json: JSON.stringify([
    ["Name", 'Reader, "A"'],
    ["Phone", "+1 408 555 0100"],
  ]),
  registered_at: "2027-01-02 12:34:56",
  email_verified_at: "2027-01-02 12:34:56",
};
const input = [
  {
    success: true,
    results: [
      entry,
      { ...entry, email_verified_at: null },
      {
        ...entry,
        program: "workshop",
        email: null,
        email_verified_at: null,
        answers_json: '[["Route","Short"]]',
      },
      {
        ...entry,
        answers_json: '[["City","Oakland"],["Name","=1+1"]]',
      },
    ],
  },
];

it("separates events, aligns past questions by label and escapes spreadsheet cells", () => {
  const files = registrationFiles(input);
  expect(files.size).toBe(2);
  expect(files.get("public-talk.csv")).toBe(
    `"Name","Phone","City","Registered at (UTC)","Email verified at (UTC)"\r\n` +
      `"Reader, ""A""","'+1 408 555 0100","","2027-01-02 12:34:56","2027-01-02 12:34:56"\r\n` +
      `"'=1+1","","Oakland","2027-01-02 12:34:56","2027-01-02 12:34:56"\r\n`,
  );
  expect(files.get("workshop.csv")).toBe(
    '"Route","Registered at (UTC)","Email verified at (UTC)"\r\n"Short","2027-01-02 12:34:56",""\r\n',
  );
  expect([...registrationFiles(input, "workshop").keys()]).toEqual([
    "workshop.csv",
  ]);
});

it("rejects invalid export paths without logging attendee details", () => {
  expect(() =>
    registrationFiles([
      { success: true, results: [{ ...entry, program: "../private" }] },
    ]),
  ).toThrow(
    /^Expected one successful Wrangler registration query in JSON format\.$/,
  );
});
