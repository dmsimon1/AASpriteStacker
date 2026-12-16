/**
 * Anthropic Messages API codec (POST ${baseUrl}/v1/messages, anthropic-version: "2023-06-01").
 * Emits ephemeral prompt cache breakpoints (cache_control: { type: "ephemeral" }) on the
 * system prompt block and final tool definition, parses tool_use and text blocks, and
 * formats multimodal tool_result blocks (base64 image blocks or ASCII radar fallback).
 */

import {
  ENGINE_TOOL_DEFINITIONS,
  toAnthropicCachedTools,
} from "@aastack/bridge";
import type { VendorNeutralToolDef } from "@aastack/bridge";
import type {
  CanonicalMessage,
  CanonicalToolCall,
  CanonicalToolResult,
  CanonicalTurnResponse,
  CodecBuildRequestOptions,
  CodecHttpRequest,
  ProviderCodec,
} from "./types.js";
import { appendRadarText, isRecord, parseToolArgs, trimTrailingSlash } from "./utils.js";

export const ANTHROPIC_MODELS = {
  sonnet: "claude-sonnet-4-6",
  opus: "claude-opus-4-6",
  haiku: "claude-haiku-4-5",
} as const;

export type AnthropicModelId = (typeof ANTHROPIC_MODELS)[keyof typeof ANTHROPIC_MODELS] | (string & {});

export type AnthropicToolResultSubblock =
  | { type: "text"; text: string }
  | {
      type: "image";
      source: {
        type: "base64";
        media_type: string;
        data: string;
      };
    };

export interface AnthropicToolResultBlock {
  type: "tool_result";
  tool_use_id: string;
  is_error: boolean;
  content: AnthropicToolResultSubblock[];
}

export interface AnthropicCodecOptions {
  apiKey?: string;
  model?: AnthropicModelId;
  baseUrl?: string;
  anthropicVersion?: string;
  systemInstruction?: string;
  maxTokens?: number;
  vision?: boolean;
}

const DEFAULT_ANTHROPIC_BASE_URL = "https://api.anthropic.com";
const DEFAULT_ANTHROPIC_VERSION = "2023-06-01";
const DEFAULT_MAX_TOKENS = 4096;

function buildAnthropicMessages(
  messages: CanonicalMessage[],
  supportsVision: boolean,
  formatResults: (results: CanonicalToolResult[]) => AnthropicToolResultBlock[],
): Array<{ role: "user" | "assistant"; content: unknown }> {
  const out: Array<{ role: "user" | "assistant"; content: unknown }> = [];
  for (const msg of messages) {
    if (msg.role === "user") {
      if (supportsVision && msg.images && msg.images.length > 0) {
        out.push({
          role: "user",
          content: [
            { type: "text", text: msg.text },
            ...msg.images.map((img) => ({
              type: "image",
              source: {
                type: "base64",
                media_type: img.mimeType,
                data: img.base64,
              },
            })),
          ],
        });
      } else {
        out.push({ role: "user", content: msg.text });
      }
    } else if (msg.role === "assistant") {
      const blocks: unknown[] = [];
      if (msg.text) {
        blocks.push({ type: "text", text: msg.text });
      }
      if (msg.toolCalls) {
        for (const tc of msg.toolCalls) {
          blocks.push({
            type: "tool_use",
            id: tc.id,
            name: tc.name,
            input: tc.args,
          });
        }
      }
      out.push({
        role: "assistant",
        content: blocks.length > 0 ? blocks : [{ type: "text", text: "" }],
      });
    } else if (msg.role === "tool") {
      out.push({
        role: "user",
        content: formatResults(msg.results),
      });
    }
  }
  return out;
}

/**
 * Create a zero-dependency Anthropic Messages API ProviderCodec.
 * Defaults to model "claude-sonnet-4-6" with ephemeral prompt caching breakpoints.
 */
export function createAnthropicCodec(opts: AnthropicCodecOptions = {}): ProviderCodec {
  const defaultModel = opts.model ?? ANTHROPIC_MODELS.sonnet;
  const baseUrl = trimTrailingSlash(opts.baseUrl ?? DEFAULT_ANTHROPIC_BASE_URL);
  const anthropicVersion = opts.anthropicVersion ?? DEFAULT_ANTHROPIC_VERSION;
  const defaultMaxTokens = opts.maxTokens ?? DEFAULT_MAX_TOKENS;
  const supportsVision = opts.vision ?? true;

  const formatTools = (defs: VendorNeutralToolDef[] = ENGINE_TOOL_DEFINITIONS) =>
    toAnthropicCachedTools(defs);

  const formatToolResults = (results: CanonicalToolResult[]): AnthropicToolResultBlock[] =>
    results.map((r) => {
      const text = !supportsVision
        ? appendRadarText(r.text, r.asciiRadar)
        : r.asciiRadar && (!r.images || r.images.length === 0)
          ? appendRadarText(r.text, r.asciiRadar)
          : r.text;

      const blocks: AnthropicToolResultSubblock[] = [
        { type: "text", text: text || (r.ok ? "ok" : "error") },
      ];

      if (supportsVision && r.images && r.images.length > 0) {
        for (const img of r.images) {
          blocks.push({
            type: "image",
            source: {
              type: "base64",
              media_type: img.mimeType,
              data: img.base64,
            },
          });
        }
      }

      return {
        type: "tool_result",
        tool_use_id: r.callId,
        is_error: !r.ok,
        content: blocks,
      };
    });

  return {
    provider: "anthropic",
    defaultModel,
    supportsVision,
    formatTools,
    formatToolResults,

    buildRequest(reqOpts: CodecBuildRequestOptions): CodecHttpRequest {
      const model = reqOpts.model ?? defaultModel;
      const sysInstruction = reqOpts.systemInstruction ?? opts.systemInstruction;
      const maxTokens = reqOpts.maxOutputTokens ?? defaultMaxTokens;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "anthropic-version": anthropicVersion,
      };
      if (opts.apiKey) {
        headers["x-api-key"] = opts.apiKey;
      }

      let messages: Array<{ role: "user" | "assistant"; content: unknown }>;
      if (reqOpts.messages && reqOpts.messages.length > 0) {
        messages = buildAnthropicMessages(reqOpts.messages, supportsVision, formatToolResults);
      } else if (reqOpts.toolResults && reqOpts.toolResults.length > 0) {
        messages = [{ role: "user", content: formatToolResults(reqOpts.toolResults) }];
      } else if (supportsVision && reqOpts.images && reqOpts.images.length > 0) {
        messages = [
          {
            role: "user",
            content: [
              { type: "text", text: reqOpts.prompt ?? "" },
              ...reqOpts.images.map((img) => ({
                type: "image",
                source: {
                  type: "base64",
                  media_type: img.mimeType,
                  data: img.base64,
                },
              })),
            ],
          },
        ];
      } else {
        messages = [{ role: "user", content: reqOpts.prompt ?? "" }];
      }

      const body: Record<string, unknown> = {
        model,
        max_tokens: maxTokens,
        messages,
      };

      if (sysInstruction) {
        body.system = [
          {
            type: "text",
            text: sysInstruction,
            cache_control: { type: "ephemeral" },
          },
        ];
      }
      if (reqOpts.tools && reqOpts.tools.length > 0) {
        body.tools = formatTools(reqOpts.tools);
      }

      return {
        url: `${baseUrl}/v1/messages`,
        method: "POST",
        headers,
        body,
      };
    },

    parseResponse(json: unknown): CanonicalTurnResponse {
      const obj = isRecord(json) ? json : {};
      const responseId = typeof obj.id === "string" ? obj.id : undefined;
      const model = typeof obj.model === "string" ? obj.model : defaultModel;
      const textParts: string[] = [];
      const toolCalls: CanonicalToolCall[] = [];

      if (Array.isArray(obj.content)) {
        for (const block of obj.content) {
          if (!isRecord(block)) continue;
          if (block.type === "text" && typeof block.text === "string") {
            textParts.push(block.text);
          } else if (block.type === "tool_use") {
            const name = typeof block.name === "string" ? block.name : "";
            if (!name) continue;
            const id = typeof block.id === "string" ? block.id : `anthropic_call_${toolCalls.length}`;
            const args = parseToolArgs(block.input);
            toolCalls.push({ id, name, args });
          }
        }
      }

      return {
        provider: "anthropic",
        model,
        ...(responseId ? { responseId } : {}),
        text: textParts.join("\n"),
        toolCalls,
        raw: json,
      };
    },
  };
}
