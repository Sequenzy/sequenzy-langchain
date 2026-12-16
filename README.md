# @sequenzy/langchain

Official [LangChain.js](https://js.langchain.com/) and [LangGraph](https://langchain-ai.github.io/langgraphjs/) toolset for [Sequenzy](https://www.sequenzy.com) email marketing automation and transactional email.

## Install

```bash
npm install @sequenzy/langchain @langchain/core zod
```

## Usage

```ts
import { createSequenzyLangChainTools } from "@sequenzy/langchain";

const tools = createSequenzyLangChainTools({
  apiKey: process.env.SEQUENZY_API_KEY!,
  // allowSend: true, // opt-in to expose sequenzy_send_email
});
```

## Development

```bash
bun install
bun run typecheck
bun run build
bun test
```

See the [Sequenzy API documentation](https://docs.sequenzy.com).
