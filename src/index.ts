import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import { SequenzyApiError, SequenzyClient, type SequenzyClientOptions } from "./client.js";

export { DEFAULT_BASE_URL, DEFAULT_TIMEOUT_MS, SequenzyApiError, SequenzyClient } from "./client.js";
export type { SequenzyClientOptions } from "./client.js";

export interface SequenzyLangChainOptions extends SequenzyClientOptions {
  /**
   * Enable live transactional email delivery (`sequenzy_send_email`).
   * Defaults to `false` so agents cannot fire live emails unless explicitly opted in.
   */
  allowSend?: boolean;
}

export function createSequenzyLangChainTools(options: SequenzyLangChainOptions) {
  const client = new SequenzyClient(options);

  const getSubscriber = tool(
    async ({ email }) => JSON.stringify(await client.request("GET", `/subscribers/${encodeURIComponent(email)}`)),
    {
      name: "sequenzy_get_subscriber",
      description: "Look up a Sequenzy subscriber profile, tags, lists, and custom attributes by email address.",
      schema: z.object({ email: z.string().email() }),
    }
  );

  const addSubscriber = tool(
    async (input) => JSON.stringify(await client.request("POST", "/subscribers", input)),
    {
      name: "sequenzy_add_subscriber",
      description: "Create or update a Sequenzy subscriber. Use firstName/lastName for names and lists: [] to skip default lists.",
      schema: z.object({
        email: z.string().email(),
        externalId: z.string().min(1).optional(),
        firstName: z.string().optional(),
        lastName: z.string().optional(),
        tags: z.array(z.string().min(1)).optional(),
        lists: z.array(z.string().min(1)).optional(),
        customAttributes: z.record(z.string(), z.unknown()).optional(),
      }),
    }
  );

  const triggerEvent = tool(
    async (input) => {
      if (!input.email && !input.externalId) {
        throw new Error("sequenzy_trigger_event requires email or externalId");
      }
      return JSON.stringify(await client.request("POST", "/subscribers/events", input));
    },
    {
      name: "sequenzy_trigger_event",
      description: "Trigger a lifecycle event for a Sequenzy subscriber to start matching sequences.",
      schema: z.object({
        email: z.string().email().optional(),
        externalId: z.string().min(1).optional(),
        event: z.string().min(1),
        eventId: z.string().min(1).optional(),
        properties: z.record(z.string(), z.unknown()).optional(),
      }),
    }
  );

  const addTag = tool(
    async ({ email, tag }) => JSON.stringify(await client.request("POST", "/subscribers/tags", { email, tag })),
    {
      name: "sequenzy_add_tag",
      description: "Add a tag to a Sequenzy subscriber.",
      schema: z.object({ email: z.string().email(), tag: z.string().min(1) }),
    }
  );

  const removeTag = tool(
    async ({ email, tag }) => JSON.stringify(await client.request("POST", "/subscribers/tags/remove", { email, tag })),
    {
      name: "sequenzy_remove_tag",
      description: "Remove a tag from an existing Sequenzy subscriber.",
      schema: z.object({ email: z.string().email(), tag: z.string().min(1) }),
    }
  );

  const listLists = tool(
    async () => JSON.stringify(await client.request("GET", "/lists")),
    {
      name: "sequenzy_list_lists",
      description: "List subscriber lists in the Sequenzy workspace.",
      schema: z.object({}),
    }
  );

  const tools: StructuredToolInterface[] = [getSubscriber, addSubscriber, triggerEvent, addTag, removeTag, listLists];

  if (options.allowSend) {
    const sendEmail = tool(
      async (input) => {
        if (!input.slug && (!input.subject || !input.body)) {
          throw new Error("sequenzy_send_email requires either slug or both subject and body");
        }
        const res = await client.request<Record<string, unknown>>("POST", "/transactional/send", input);
        if (res.success !== true || typeof res.emailSendId !== "string" || res.emailSendId.length === 0) {
          throw new SequenzyApiError("Sequenzy transactional send response missing delivery receipt", 502, res);
        }
        return JSON.stringify(res);
      },
      {
        name: "sequenzy_send_email",
        description: "Send a transactional email through Sequenzy using a saved template slug or direct HTML subject/body.",
        schema: z.object({
          to: z.string().email(),
          slug: z.string().min(1).optional(),
          subject: z.string().min(1).optional(),
          body: z.string().min(1).optional(),
          variables: z.record(z.string(), z.unknown()).optional(),
          replyTo: z.string().email().optional(),
          idempotencyKey: z.string().min(1).optional(),
          deliver: z.boolean().optional(),
        }),
      }
    );
    tools.push(sendEmail);
  }

  return tools;
}
