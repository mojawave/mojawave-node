/** A tiny fetch mock for driving the SDK in tests without network access. */

/**
 * Build a fetch that returns the queued responses in order.
 * @param {Array<{status?: number, json?: unknown, headers?: Record<string,string>}>} queue
 */
export function mockFetch(queue) {
  const calls = [];
  let i = 0;

  const fetchImpl = async (input, init = {}) => {
    const spec = queue[Math.min(i, queue.length - 1)];
    i += 1;
    const headers = {};
    for (const [k, v] of Object.entries(init.headers ?? {})) headers[k] = v;
    calls.push({
      url: input.toString(),
      method: init.method ?? "GET",
      headers,
      body: init.body ? JSON.parse(init.body) : undefined,
    });
    const body = spec.json === undefined ? "" : JSON.stringify(spec.json);
    return new Response(body, {
      status: spec.status ?? 200,
      headers: { "Content-Type": "application/json", ...spec.headers },
    });
  };

  return { fetch: fetchImpl, calls };
}
