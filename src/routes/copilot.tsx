import { createFileRoute } from "@tanstack/react-router";
import {
  useCopilotAction,
  useCopilotChatInternal,
  useCopilotReadable,
} from "@copilotkit/react-core";
import type { Message } from "@copilotkit/shared";
import { useMemo, useState } from "react";
import { Bot, Send, Sparkles, User, Link2, UploadCloud, Database } from "lucide-react";
import { useWorkspace } from "@/lib/workspace-store";
import { deriveChartData } from "@/lib/data-sources";

export const Route = createFileRoute("/copilot")({
  head: () => ({
    meta: [
      { title: "AI Copilot — Pathogen AI" },
      {
        name: "description",
        content: "Chat with your dataset. Ask about clusters, resistance, and genes.",
      },
      { property: "og:title", content: "AI Copilot — Pathogen AI" },
      {
        property: "og:description",
        content: "Chat with your dataset. Ask about clusters, resistance, and genes.",
      },
    ],
  }),
  component: Copilot,
});

const quickActions = [
  "Which cluster has highest resistance?",
  "Compare top two species",
  "Explain top-scoring insight",
  "Show top gene classes",
];

/** Charts the assistant may point at. Mirrored in the highlightChart enum below. */
const CHART_IDS = ["cluster-resistance", "insights", "gene-classes", "resistance-trend"] as const;

const INTRO =
  "Ask me about clusters, resistance patterns, or gene classes. Responses are grounded in the currently loaded dataset.";

/**
 * Model output is a plain string, but a user message can carry multimodal parts.
 * Only the text is rendered — attachments aren't wired up here.
 */
function messageText(message: Message): string {
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) =>
      part && typeof part === "object" && "text" in part ? String(part.text ?? "") : "",
    )
    .join("");
}

function Copilot() {
  const { dashboardData, dataSource, connectionName, lastSyncedAt } = useWorkspace();
  const derived = useMemo(
    () => (dashboardData ? deriveChartData(dashboardData) : null),
    [dashboardData],
  );
  const [input, setInput] = useState("");
  const [highlight, setHighlight] = useState<string | null>(null);

  // Both public chat hooks are dead ends on 1.63.2 without a CopilotKit license:
  // useCopilotChatHeadless_c returns a non-functional stub unless a public API key
  // is set, and useCopilotChat is a legacy shim still handing back `visibleMessages`,
  // which the SSE runtime no longer populates. useCopilotChatInternal is what both
  // wrap, is exported from the package index, and is ungated. Revisit if a license
  // key is ever added — useCopilotChatHeadless_c is the intended API.
  const { messages, sendMessage, isLoading } = useCopilotChatInternal();

  // Delivered as a readable rather than through useCopilotAdditionalInstructions:
  // that hook only stores its text in context on 1.63.2 and nothing in the SSE path
  // ever reads it back, so the model never sees it. Readables do reach the model.
  // The bubbles print text verbatim, hence the ban on markdown.
  useCopilotReadable({
    description: "Response style rules. These govern how you must write every reply.",
    value:
      "Answer in plain prose of two or three sentences. The chat UI renders text verbatim, so never use markdown — no headings, no asterisks for emphasis, no bullet lists, no tables. Quote percentages to one decimal place. Name the cluster id alongside the species whenever you mention one.",
  });

  // The whole grounding contract: whatever is in here is what the model can cite.
  // Sent on every turn, so it stays a summary rather than the raw dataset.
  useCopilotReadable({
    description:
      "The pathogen genomics dataset currently loaded in the workspace. Ground every answer in these numbers and say so plainly when the answer is not in here. Resistance and virulence are fractions between 0 and 1.",
    value: derived
      ? {
          source: connectionName ?? dataSource ?? "unknown",
          lastSyncedAt,
          totals: {
            genomes: derived.totalGenomes,
            species: derived.speciesCount,
            amrPrevalence: derived.amrPrevalence,
            medianVirulence: derived.medianVirulence,
            averageEvalScore: derived.averageEvalScore,
          },
          clusters: derived.clusters,
          geneClasses: derived.geneClasses,
          insights: derived.insights,
          resistanceTrend: derived.resistanceTrend,
        }
      : "No dataset is loaded. Tell the user to choose a data source on the Upload page before asking about the data.",
  });

  useCopilotAction({
    name: "highlightChart",
    description:
      "Highlight the dashboard chart that best supports your answer. Call this whenever a chart on the Dashboard backs up what you just said.",
    parameters: [
      {
        name: "chart",
        type: "string",
        enum: [...CHART_IDS],
        description: "Which chart supports the answer.",
        required: true,
      },
    ],
    // Without this the runtime runs another completion after the tool returns and
    // the model answers a second time, so the same reply lands in the thread twice.
    followUp: false,
    handler: async ({ chart }) => {
      setHighlight(chart);
      return `Highlighted ${chart} on the dashboard.`;
    },
  });

  const send = (q: string) => {
    const text = q.trim();
    if (!text || isLoading) return;
    setInput("");
    void sendMessage({ id: crypto.randomUUID(), role: "user", content: text });
  };

  const sourceMeta =
    dataSource === "api"
      ? { icon: Link2, label: "Live API" }
      : dataSource === "upload"
        ? { icon: UploadCloud, label: "Uploaded Files" }
        : dataSource === "sample"
          ? { icon: Database, label: "Sample Dataset" }
          : null;

  // Tool-call and tool-result turns carry no prose — rendering them would show
  // empty bubbles, so keep only the text turns.
  const visible = messages.filter(
    (m) => (m.role === "user" || m.role === "assistant") && messageText(m).trim().length > 0,
  );

  return (
    <div className="p-6 lg:p-10 max-w-4xl mx-auto">
      <div className="text-xs uppercase tracking-wider text-teal font-semibold">AI Copilot</div>
      <h1 className="mt-1 text-2xl lg:text-3xl font-bold tracking-tight text-foreground">
        Chat with your dataset
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Grounded responses reflect the currently loaded data source.
      </p>

      {sourceMeta && (
        <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs">
          <sourceMeta.icon className="h-3.5 w-3.5 text-teal" />
          <span className="text-foreground font-medium">{sourceMeta.label}</span>
          {connectionName && <span className="text-muted-foreground">· {connectionName}</span>}
          {lastSyncedAt && (
            <span className="text-muted-foreground">
              · synced {new Date(lastSyncedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {quickActions.map((q) => (
          <button
            key={q}
            onClick={() => send(q)}
            disabled={isLoading}
            className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-foreground hover:border-teal hover:text-teal transition-colors disabled:opacity-50"
          >
            <Sparkles className="inline h-3 w-3 mr-1 text-teal" />
            {q}
          </button>
        ))}
      </div>

      {highlight && (
        <div className="mt-4 rounded-lg border border-teal/40 bg-teal/5 px-3 py-2 text-xs text-navy animate-fade-in">
          Chart highlighted: <span className="font-mono">{highlight}</span> — open the Dashboard to
          view.
        </div>
      )}

      <div className="mt-4 card-elevated rounded-2xl p-4 min-h-[380px] space-y-4">
        {visible.length === 0 && (
          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy text-navy-foreground">
              <Bot className="h-4 w-4" />
            </div>
            <div className="max-w-[80%] rounded-2xl bg-muted px-4 py-2.5 text-sm leading-relaxed text-foreground">
              {INTRO}
            </div>
          </div>
        )}

        {visible.map((m) => (
          <div key={m.id} className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
            {m.role === "assistant" && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy text-navy-foreground">
                <Bot className="h-4 w-4" />
              </div>
            )}
            <div
              className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                m.role === "user" ? "bg-navy text-navy-foreground" : "bg-muted text-foreground"
              }`}
            >
              {messageText(m)}
            </div>
            {m.role === "user" && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy text-navy-foreground">
              <Bot className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-1 rounded-2xl bg-muted px-4 py-3.5">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground [animation-delay:300ms]" />
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="mt-4 flex items-center gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a cluster, gene, or resistance pattern…"
          className="flex-1 rounded-lg border border-input bg-card px-4 py-3 text-sm outline-none focus:border-teal focus:ring-2 focus:ring-teal/20"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-3 text-sm font-semibold text-navy-foreground hover:bg-navy/90 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          Send
        </button>
      </form>
    </div>
  );
}
