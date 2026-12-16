export const DEFAULT_BASE_URL = "https://api.sequenzy.com/api/v1";
export const DEFAULT_TIMEOUT_MS = 15_000;

export class SequenzyApiError extends Error {
  readonly status: number;
  readonly responseBody: unknown;

  constructor(message: string, status: number, responseBody: unknown) {
    super(message);
    this.name = "SequenzyApiError";
    this.status = status;
    this.responseBody = responseBody;
  }
}

export interface SequenzyClientOptions {
  apiKey: string;
  baseUrl?: string;
  companyId?: string;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}

export class SequenzyClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly companyId?: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(options: SequenzyClientOptions) {
    const trimmedKey = options.apiKey?.trim();
    if (!trimmedKey) {
      throw new Error("SequenzyClient requires a non-empty apiKey");
    }
    this.apiKey = trimmedKey;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.companyId = options.companyId?.trim() || undefined;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
  }

  async request<T = Record<string, unknown>>(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    body?: unknown
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: "application/json",
      };
      if (this.companyId) {
        headers["X-Sequenzy-Company-Id"] = this.companyId;
      }
      const init: RequestInit = {
        method,
        headers,
        redirect: "error",
        signal: controller.signal,
      };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      const res = await this.fetchImpl(`${this.baseUrl}${path}`, init);
      const raw = await res.text();
      let parsed: unknown = {};
      if (raw.length > 0) {
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = { raw };
        }
      }
      if (!res.ok) {
        const msg =
          parsed && typeof parsed === "object" && "error" in parsed && typeof (parsed as { error?: unknown }).error === "string"
            ? (parsed as { error: string }).error
            : `HTTP ${res.status}`;
        throw new SequenzyApiError(`Sequenzy API error (${res.status}): ${msg}`, res.status, parsed);
      }
      return parsed as T;
    } finally {
      clearTimeout(timer);
    }
  }
}
