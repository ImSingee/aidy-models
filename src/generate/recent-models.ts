import type { AnthropicCompat, ModelReasoningEffort, ReasoningEffort } from "../types.ts";

// Reviewed against the linked official docs on 2026-09-30. Keep this an explicit
// release list: an unknown future model must not inherit guessed capabilities.
// https://developers.openai.com/api/docs/guides/latest-model
export const GPT6_MODEL_IDS = [
  "gpt-6-astra",
  "gpt-6-sol",
  "gpt-6-luna",
  "gpt-6.1-sol",
] as const;

// https://developers.openai.com/api/docs/pricing
export const OPENAI_272K_MODEL_IDS = [
  "gpt-5.4", "gpt-5.4-pro", "gpt-5.5", "gpt-5.5-pro",
  "gpt-5.6", "gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna",
  ...GPT6_MODEL_IDS,
] as const;

export const CLAUDE_ADAPTIVE_MODEL_IDS = [
  "claude-opus-4-6", "claude-sonnet-4-6", "claude-opus-4-7",
  "claude-opus-4-8", "claude-fable-5", "claude-opus-5", "claude-sonnet-5",
  "claude-fable-5-1", "claude-opus-5-5", "claude-sonnet-5-5",
  "claude-haiku-5-5", "claude-fable-5-2", "claude-opus-5-6", "claude-sonnet-5-6",
] as const;

// Only normalize established provider ID formats, not arbitrary substring hits.
export function canonicalClaudeId(modelId: string): string {
  return modelId.toLowerCase()
    .replace(/^(?:(?:global|us|eu|apac|au|jp|ca|in)\.)?anthropic[./]/, "")
    .replace(/@(?:default|\d{8})$/, "")
    .replace(/-v\d+(?::\d+)?$/, "")
    .replace(/(\d)\.(\d)/g, "$1-$2");
}

export function supportsClaudeAdaptiveThinking(modelId: string): boolean {
  return (CLAUDE_ADAPTIVE_MODEL_IDS as readonly string[]).includes(canonicalClaudeId(modelId));
}

// Claude entries reviewed on 2026-12-25.
// https://platform.claude.com/docs/en/build-with-claude/effort#default-effort-level
// https://platform.claude.com/docs/en/build-with-claude/thinking/reference/configuration
// https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools#forcing-tool-use
const CLAUDE_DEFAULT_EFFORT: Record<string, ReasoningEffort> = {
  "claude-fable-5-1": "high",
  "claude-opus-5-5": "medium",
  "claude-sonnet-5-5": "high",
  "claude-haiku-5-5": "medium",
  "claude-fable-5-2": "high",
  "claude-opus-5-6": "medium",
  "claude-sonnet-5-6": "medium",
};

export function recentClaudeProfile(modelId: string): {
  reasoningEffort: ModelReasoningEffort;
  compat: AnthropicCompat;
} | undefined {
  const id = canonicalClaudeId(modelId);
  const defaultEffort = CLAUDE_DEFAULT_EFFORT[id];
  if (!defaultEffort) return;
  return {
    reasoningEffort: {
      enum: ["low", "medium", "high", "xhigh", "max"],
      default: defaultEffort,
    },
    compat: {
      supportsAdaptiveThinking: true,
      // Haiku 5.5 accepts disabled thinking only up to `high` effort, which a
      // boolean cannot express, so supportsThinkingDisabled stays absent there.
      ...(id === "claude-haiku-5-5"
        ? { supportsForcedToolChoice: true }
        : { supportsThinkingDisabled: false, supportsForcedToolChoice: false }),
      ...(id === "claude-sonnet-5-5"
        ? { betweenToolsEffort: ["low", "medium", "high"] as const }
        : {}),
    },
  };
}
