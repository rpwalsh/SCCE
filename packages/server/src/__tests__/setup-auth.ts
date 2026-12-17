// Mutating routes require a bearer <redacted> with no opt-out. Tests authenticate
// like real clients: a fixed test token, added to fetch calls that don't
// already carry Authorization or an Origin (Pages-origin tests manage their
// own credentials and must see real 401s).
process.env.SCCE_API_BEARER_TOKEN ??= "scce-test-token";
const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init: Parameters<typeof fetch>[1] = {}) => {
  const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
  if (!headers.has("authorization") && !headers.has("origin")) {
    headers.set("authorization", `Bearer ${process.env.SCCE_API_BEARER_TOKEN}`);
  }
  return originalFetch(input, { ...init, headers });
}) as typeof fetch;
