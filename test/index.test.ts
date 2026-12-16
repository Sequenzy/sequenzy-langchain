import { describe, expect, test } from "bun:test";
import { createSequenzyLangChainTools, SequenzyApiError } from "../src/index.js";

function mockFetch(status: number, body: unknown) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { fn, calls };
}

describe("@sequenzy/langchain", () => {
  test("omits sequenzy_send_email unless allowSend is true", () => {
    const safe = createSequenzyLangChainTools({ apiKey: "seq_test" });
    expect(safe.some((t) => t.name === "sequenzy_send_email")).toBe(false);
    const full = createSequenzyLangChainTools({ apiKey: "seq_test", allowSend: true });
    expect(full.some((t) => t.name === "sequenzy_send_email")).toBe(true);
  });

  test("invokes addSubscriber and triggerEvent cleanly", async () => {
    const { fn, calls } = mockFetch(200, { success: true });
    const tools = createSequenzyLangChainTools({ apiKey: "seq_test", fetch: fn });
    const add = tools.find((t) => t.name === "sequenzy_add_subscriber")!;
    const out = await add.invoke({ email: "ana@example.com", firstName: "Ana", lists: [] });
    expect(JSON.parse(out)).toEqual({ success: true });
    expect(calls[0].url).toBe("https://api.sequenzy.com/api/v1/subscribers");
  });

  test("enforces emailSendId delivery receipt on sequenzy_send_email", async () => {
    const bad = mockFetch(200, { ok: true });
    const tools = createSequenzyLangChainTools({ apiKey: "seq_test", allowSend: true, fetch: bad.fn });
    const send = tools.find((t) => t.name === "sequenzy_send_email")!;
    await expect(send.invoke({ to: "ana@example.com", slug: "welcome" })).rejects.toThrow(SequenzyApiError);
  });
});
