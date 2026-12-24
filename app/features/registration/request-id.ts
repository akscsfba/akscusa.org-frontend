// Compare the submitted fields before adding the per-attempt Turnstile token.
// Keep only the last submission in memory, including repeated checkbox values.
export function registrationRequestId() {
  let previous: { snapshot: string; id: string } | undefined;
  return (data: FormData) => {
    const snapshot = JSON.stringify([...data]);
    if (previous?.snapshot !== snapshot)
      previous = { snapshot, id: crypto.randomUUID() };
    return previous.id;
  };
}
