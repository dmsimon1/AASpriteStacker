/**
 * Modern Google Gemini Interactions API codec (@google/genai >= 3.8.0 wire protocol).
 * Targets POST ${baseUrl}/v1/interactions with server-side previous_interaction_id,
 * interaction-scoped tool declarations, structured JSON response_format, and multimodal
 * function_result subcontent (text + inline base64 images or ASCII radar fallback).
 */

import {
  ENGINE_TOOL_DEFINITIONS,
  compileStrictSchema,
  toGeminiInteractionsTools,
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

export const GEMINI_MODELS = {
  carbon: "gemini-4-carbon",
  neon: "gemini-4-neon",
  hydrogen: "gemini-4-hydrogen",
  flashLite: "gemini-3.5-flash-lite",
} as const;

export type GeminiModelId = (typeof GEMINI_MODELS)[keyof typeof GEMINI_MODELS] | (string & {});

export interface GeminiStructuredResponseFormat {
  type: "text";
  mime_type: "application/json";
  schema: Record<string, unknown>;
}

export type GeminiFunctionResultSubcontent =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mime_type: string };

export interface GeminiFunctionResultStep {
  type: "function_result";
  call_id: string;
  name: string;
  is_error: boolean;
  result: GeminiFunctionResultSubcontent[];
}

export interface GeminiCodecOptions {
  apiKey?: string;
  model?: GeminiModelId;
  baseUrl?: string;
  apiVersion?: "v1" | "v1beta";
  store?: boolean;
  systemInstruction?: string;
  thinkingLevel?: "low" | "medium" | "high" | "xhigh";
  maxOutputTokens?: number;
  vision?: boolean;
}

const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com";
const GEMINI_API_REVISION = "2026-05-20";

/**
 * Build a Gemini Interactions API structured JSON response_format descriptor
 * using the Gemini JSON Schema subset compiler.
 */
export function buildGeminiStructuredFormat(
  schema: Record<string, unknown>,
): GeminiStructuredResponseFormat {
  return {
    type: "text",
    mime_type: "application/json",
    schema: compileStrictSchema(schema, "gemini"),
  };
}

function buildStatelessInput(
  messages: CanonicalMessage[],
  supportsVision: boolean,
  formatResults: (results: CanonicalToolResult[]) => GeminiFunctionResultStep[],
): unknown {
  if (messages.length === 1 && messages[0].role === "user") {
    const first = messages[0];
    if (supportsVision && first.images && first.images.length > 0) {
      return [
        { type: "text", text: first.text },
        ...first.images.map((img) => ({
          type: "image",
          data: img.base64,
          mime_type: img.mimeType,
        })),
      ];
    }
    return first.text;
  }

  const turns: unknown[] = [];
  for (const msg of messages) {
    if (msg.role === "user") {
      const content: unknown[] = [{ type: "text", text: msg.text }];
      if (supportsVision && msg.images) {
        for (const img of msg.images) {
          content.push({ type: "image", data: img.base64, mime_type: img.mimeType });
        }
      }
      turns.push({ role: "user", content });
    } else if (msg.role === "assistant") {
      const content: unknown[] = [];
      if (msg.text) content.push({ type: "text", text: msg.text });
      if (msg.toolCalls) {
        for (const tc of msg.toolCalls) {
          content.push({
            type: "function_call",
            id: tc.id,
            name: tc.name,
            arguments: tc.args,
          });
        }
      }
      turns.push({ role: "model", content });
    } else if (msg.role === "tool") {
      turns.push({ role: "user", content: formatResults(msg.results) });
    }
  }
  return turns;
}

function extractGeminiItems(
  items: unknown[],
  textParts: string[],
  toolCalls: CanonicalToolCall[],
): void {
  for (const rawItem of items) {
    if (!isRecord(rawItem)) continue;
    const kind = rawItem.type;

    if (kind === "text" && typeof rawItem.text === "string") {
      textParts.push(rawItem.text);
      continue;
    }

    if (kind === "function_call") {
      const name = typeof rawItem.name === "string" ? rawItem.name : "";
      if (!name) continue;
      const callId =
        typeof rawItem.id === "string"
          ? rawItem.id
          : typeof rawItem.call_id === "string"
            ? rawItem.call_id
            : `gemini_call_${toolCalls.length}`;
      const args = parseToolArgs(rawItem.arguments ?? rawItem.args);
      toolCalls.push({ id: callId, name, args });
      continue;
    }

    if (kind === "model_output" && Array.isArray(rawItem.content)) {
      extractGeminiItems(rawItem.content, textParts, toolCalls);
    }
  }
}

/**
 * Create a zero-dependency Google Gemini Interactions API ProviderCodec.
 * Defaults to model "gemini-4-hydrogen", store: true, and POST /v1/interactions.
 */
export function createGeminiCodec(opts: GeminiCodecOptions = {}): ProviderCodec {
  const defaultModel = opts.model ?? GEMINI_MODELS.hydrogen;
  const baseUrl = trimTrailingSlash(opts.baseUrl ?? DEFAULT_GEMINI_BASE_URL);
  const apiVersion = opts.apiVersion ?? "v1";
  const store = opts.store ?? true;
  const supportsVision = opts.vision ?? true;

  const formatTools = (defs: VendorNeutralToolDef[] = ENGINE_TOOL_DEFINITIONS) =>
    toGeminiInteractionsTools(defs);

  const formatToolResults = (results: CanonicalToolResult[]): GeminiFunctionResultStep[] =>
    results.map((r) => {
      const text = !supportsVision
        ? appendRadarText(r.text, r.asciiRadar)
        : r.asciiRadar && (!r.images || r.images.length === 0)
          ? appendRadarText(r.text, r.asciiRadar)
          : r.text;

      const subcontents: GeminiFunctionResultSubcontent[] = [{ type: "text", text }];
      if (supportsVision && r.images && r.images.length > 0) {
        for (const img of r.images) {
          subcontents.push({
            type: "image",
            data: img.base64,
            mime_type: img.mimeType,
          });
        }
      }

      return {
        type: "function_result",
        call_id: r.callId,
        name: r.name,
        is_error: !r.ok,
        result: subcontents,
      };
    });

  return {
    provider: "gemini",
    defaultModel,
    supportsVision,
    formatTools,
    formatToolResults,

    buildRequest(reqOpts: CodecBuildRequestOptions): CodecHttpRequest {
      const model = reqOpts.model ?? defaultModel;
      const sysInstruction = reqOpts.systemInstruction ?? opts.systemInstruction;
      const maxTokens = reqOpts.maxOutputTokens ?? opts.maxOutputTokens;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "Api-Revision": GEMINI_API_REVISION,
      };
      if (opts.apiKey) {
        headers["x-goog-api-key"] = opts.apiKey;
      }

      let input: unknown;
      const useStatefulChain = store && Boolean(reqOpts.previousResponseId);

      if (reqOpts.toolResults && reqOpts.toolResults.length > 0 && (useStatefulChain || !reqOpts.messages)) {
        input = formatToolResults(reqOpts.toolResults);
      } else if (reqOpts.messages && reqOpts.messages.length > 0 && !useStatefulChain) {
        input = buildStatelessInput(reqOpts.messages, supportsVision, formatToolResults);
      } else if (supportsVision && reqOpts.images && reqOpts.images.length > 0) {
        input = [
          { type: "text", text: reqOpts.prompt ?? "" },
          ...reqOpts.images.map((img) => ({
            type: "image",
            data: img.base64,
            mime_type: img.mimeType,
          })),
        ];
      } else {
        input = reqOpts.prompt ?? "";
      }

      const body: Record<string, unknown> = {
        model,
        input,
        store,
      };

      if (useStatefulChain && reqOpts.previousResponseId) {
        body.previous_interaction_id = reqOpts.previousResponseId;
      }
      if (sysInstruction) {
        body.system_instruction = sysInstruction;
      }
      if (reqOpts.tools && reqOpts.tools.length > 0) {
        body.tools = formatTools(reqOpts.tools);
      }
      if (reqOpts.responseSchema) {
        body.response_format = buildGeminiStructuredFormat(reqOpts.responseSchema);
      }
      if (opts.thinkingLevel || maxTokens !== undefined) {
        const genConfig: Record<string, unknown> = {};
        if (opts.thinkingLevel) genConfig.thinking_level = opts.thinkingLevel;
        if (maxTokens !== undefined) genConfig.max_output_tokens = maxTokens;
        body.generation_config = genConfig;
      }

      return {
        url: `${baseUrl}/${apiVersion}/interactions`,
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

      if (Array.isArray(obj.steps)) {
        extractGeminiItems(obj.steps, textParts, toolCalls);
      }
      if (Array.isArray(obj.outputs) && textParts.length === 0 && toolCalls.length === 0) {
        extractGeminiItems(obj.outputs, textParts, toolCalls);
      }

      const text =
        textParts.length > 0
          ? textParts.join("\n")
          : typeof obj.output_text === "string"
            ? obj.output_text
            : "";

      return {
        provider: "gemini",
        model,
        ...(responseId ? { responseId } : {}),
        text,
        toolCalls,
        raw: json,
      };
    },
  };
}
