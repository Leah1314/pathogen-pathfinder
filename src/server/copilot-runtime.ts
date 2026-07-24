// CopilotKit runtime — the model-facing half of the copilot.
//
// SERVER ONLY. This module reads FIREWORKS_API_KEY through ./fireworks and must
// never be imported from a component. src/server.ts mounts it, and src/server.ts
// is the custom server entry, so it is never part of the client bundle. The
// browser reaches this over HTTP at COPILOT_RUNTIME_PATH.

import OpenAI from "openai";
import {
  CopilotRuntime,
  OpenAIAdapter,
  copilotRuntimeNextJSAppRouterEndpoint,
} from "@copilotkit/runtime";

import { COPILOT_RUNTIME_PATH } from "../lib/copilot-endpoint";
import {
  FIREWORKS_BASE_URL,
  fireworksApiKey,
  fireworksConfigured,
  fireworksModel,
} from "./fireworks";

type RuntimeEndpoint = ReturnType<typeof copilotRuntimeNextJSAppRouterEndpoint>;

// Built once per process. The adapter holds an OpenAI client with a keep-alive
// pool, so rebuilding it per request would open a fresh socket every time.
let endpoint: RuntimeEndpoint | undefined;

function getEndpoint(): RuntimeEndpoint {
  if (!endpoint) {
    const openai = new OpenAI({
      apiKey: fireworksApiKey(),
      baseURL: FIREWORKS_BASE_URL,
    });

    endpoint = copilotRuntimeNextJSAppRouterEndpoint({
      runtime: new CopilotRuntime(),
      serviceAdapter: new OpenAIAdapter({
        openai,
        model: fireworksModel(),
        // The adapter rewrites the "system" role to "developer" for newer OpenAI
        // models. Fireworks rejects that role outright, so keep the original.
        keepSystemRole: true,
      }),
      endpoint: COPILOT_RUNTIME_PATH,
    });
  }
  return endpoint;
}

export async function handleCopilotRequest(request: Request): Promise<Response> {
  if (!fireworksConfigured()) {
    // A clear 503 beats a stack trace from the OpenAI client on an empty key.
    return Response.json(
      {
        error:
          "FIREWORKS_API_KEY is not set. Add it to .env and restart the dev server to enable the copilot.",
      },
      { status: 503 },
    );
  }

  return getEndpoint().handleRequest(request);
}
