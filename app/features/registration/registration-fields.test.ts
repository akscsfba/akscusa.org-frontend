import { expect, it } from "vitest";

import {
  registrationFields,
  registrationPrimaryKey,
} from "./registration-fields";
import { registrationAnswer } from "./registration-answer";
import { registrationQuestions } from "~/schemas/registration";

const fields = registrationFields(
  registrationQuestions.parse([
    { key: "name", label: "name", type: "text", format: "name" },
    { key: "email", label: "email", type: "text", format: "email" },
    { key: "phone", label: "phone", type: "text", format: "tel" },
    {
      label: "food_preference",
      key: "food_preference",
      type: "select",
      options: ["Vegetarian", "Meat", "No food"],
    },
    {
      label: "heard_about",
      key: "heard_about",
      type: "select",
      options: ["Email"],
      otherLabel: "Please specify",
    },
  ]),
);

function answer(name: string, value: string, other?: string) {
  const field = fields.find((item) => item.label === name);
  if (!field) throw new Error(`Unknown field: ${name}`);
  const data = new FormData();
  data.set(field.name, value);
  if (other !== undefined) data.set(`other_${field.name}`, other);
  return registrationAnswer(field, data);
}

it("requires one organizer-selected key unless verified email is mandatory", () => {
  const email = { key: "email", label: "Email", type: "text", format: "email" };
  const phone = {
    key: "phone",
    label: "Phone",
    type: "text",
    format: "tel",
    primaryKey: true,
  };
  const optional = { ...email, required: false };
  expect(registrationPrimaryKey(registrationQuestions.parse([email]))).toBe(
    "email",
  );
  expect(
    registrationPrimaryKey(registrationQuestions.parse([optional])),
  ).toBeUndefined();
  expect(
    registrationPrimaryKey(registrationQuestions.parse([email, phone])),
  ).toBeUndefined();
  expect(
    registrationPrimaryKey(registrationQuestions.parse([optional, phone])),
  ).toBe("phone");
  expect(
    registrationQuestions.safeParse([{ ...phone, required: false }]).success,
  ).toBe(false);
  const [field] = registrationFields(registrationQuestions.parse([phone]));
  const data = new FormData();
  data.set(field.name, "+1 (408) 555-0100");
  expect(registrationAnswer(field, data)).toBe("14085550100");
  data.set(field.name, "408-555-0100");
  expect(registrationAnswer(field, data)).toBe("14085550100");
});

it("keeps submitted answers attached to their field IDs when questions move", () => {
  const data = new FormData();
  data.set("question_city", "San Jose");
  data.set("question_state", "California");
  const reordered = registrationFields(
    registrationQuestions.parse([
      { key: "state", label: "State", type: "text" },
      { key: "city", label: "Home city", type: "text" },
    ]),
  );
  expect(reordered.map((field) => registrationAnswer(field, data))).toEqual([
    "California",
    "San Jose",
  ]);
});

it("includes only questions selected for the event and permits optional blanks", () => {
  const custom = registrationFields(
    registrationQuestions.parse([
      { key: "city", label: "City", type: "text", required: false },
    ]),
  );
  expect(custom.map((field) => field.label)).toEqual(["City"]);
  expect(registrationAnswer(custom[0], new FormData())).toBe("");
});

it("stores a standalone checkbox as Yes or No and requires explicit agreement when required", () => {
  const [optional, required] = registrationFields(
    registrationQuestions.parse([
      {
        key: "volunteer",
        label: "Volunteer",
        type: "checkbox",
        required: false,
      },
      { key: "consent", label: "I agree", type: "checkbox" },
    ]),
  );
  const data = new FormData();
  expect(registrationAnswer(optional, data)).toBe("No");
  expect(registrationAnswer(required, data)).toBeUndefined();
  data.set(required.name, "Yes");
  expect(registrationAnswer(required, data)).toBe("Yes");
});

it("validates multiple checkbox answers and preserves multiline answers", () => {
  const [group, notes] = registrationFields(
    registrationQuestions.parse([
      {
        key: "sessions",
        label: "Sessions",
        type: "checkbox",
        options: ["Morning", "Evening"],
      },
      { key: "questions", label: "Questions", type: "textarea" },
    ]),
  );
  const data = new FormData();
  expect(registrationAnswer(group, data)).toBeUndefined();
  data.append(group.name, "Morning");
  data.append(group.name, "Evening");
  expect(registrationAnswer(group, data)).toBe("Morning\nEvening");
  data.append(group.name, "Unknown");
  expect(registrationAnswer(group, data)).toBeUndefined();
  data.set(notes.name, "First line\nSecond line");
  expect(registrationAnswer(notes, data)).toBe("First line\nSecond line");
});

it("rejects ambiguous questions and dropdowns without choices", () => {
  expect(
    registrationQuestions.safeParse([
      { key: "meal", label: "Meal", type: "select" },
    ]).success,
  ).toBe(false);
  expect(
    registrationQuestions.safeParse([
      { key: "city", label: "City", type: "text" },
      { key: "other_city", label: "city", type: "text" },
    ]).success,
  ).toBe(false);
});

it("refuses duplicate or reserved field IDs", () => {
  const city = { key: "city", label: "City", type: "text" };
  for (const key of ["city", "registered_at", "email", "Bad ID"]) {
    expect(
      registrationQuestions.safeParse([city, { ...city, key, label: "Other" }])
        .success,
    ).toBe(false);
  }
});

it("accepts international names and phones and normalizes email", () => {
  expect(answer("name", "  குமார்  ")).toBe("குமார்");
  expect(answer("phone", "+91 98765 43210")).toBe("+919876543210");
  expect(answer("email", "A+B@Example.org")).toBe("a+b@example.org");
});

it.each([
  "4085550100",
  "(408) 555-0100",
  "408.555.0100",
  "1-408-555-0100",
  "+1 408 555 0100",
])("normalizes US phone %s", (input) => {
  expect(answer("phone", input)).toBe("+14085550100");
});

it.each([
  ["name", "1234"],
  ["email", "a..b@example.org"],
  ["email", "reader@example..org"],
  ["phone", "+1234567890123456"],
  ["phone", "123-45"],
  ["phone", "555-0100"],
  ["phone", "123-555-0100"],
  ["phone", "408-012-3456"],
  ["phone", "+1 408 555 010"],
  ["phone", "408-555-0100 ext 9"],
  ["food_preference", "Unlisted option"],
  ["heard_about", "Other"],
])("rejects an invalid %s answer", (name, value) => {
  expect(answer(name, value)).toBeUndefined();
});

it("stores only the selected answer or the required Other details", () => {
  expect(answer("heard_about", "Other", "   ")).toBeUndefined();
  expect(answer("heard_about", "Other", " Library group ")).toBe(
    "Library group",
  );
  expect(answer("heard_about", "Email", "Previous choice")).toBe("Email");
});

it("accepts only the three offered meal choices, even with custom details", () => {
  for (const choice of ["Vegetarian", "Meat", "No food"]) {
    expect(answer("food_preference", choice)).toBe(choice);
  }
  expect(answer("food_preference", "Other", "Custom meal")).toBeUndefined();
  expect(answer("food_preference", "Vegan")).toBeUndefined();
});
