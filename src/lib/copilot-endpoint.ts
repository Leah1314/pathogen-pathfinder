// Shared by the client (<CopilotKit runtimeUrl>) and the server entry that mounts
// the runtime. Kept in its own module so importing the path never drags the
// server-only runtime — and FIREWORKS_API_KEY with it — into the client bundle.
export const COPILOT_RUNTIME_PATH = "/api/copilotkit";
