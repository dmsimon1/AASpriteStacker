/**
 * Modern OpenAI Responses API codec (POST ${baseUrl}/v1/responses).
 * Emits strict: true tool definitions, chains state via previous_response_id,
 * supports structured json_schema output, and formats multimodal function_call_output
 * (input_image blocks when vision is enabled, or ASCII spatial radar when vision: false).
 */

import {
  ENGINE_TOOL_DEFINITIONS,
  compileStrictSchema,
  toOpenAIResponsesTools,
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

export const OPENAI_MODELS = {
  gpt52: "gpt-5.2",
  gpt5Mini: "gpt-5-mini",
  o4Mini: "o4-mini",
} as const;

export type OpenAIModelId = (typeof OPENAI_MODELS)[keyof typeof OPENAI_MODELS] | (string & {});

export type OpenAIFunctionOutputContent =
  | string
  | Array<
      | { type: "input_text"; text: string }
      | { type: "input_image"; image_url: string }
    >;

export interface OpenAIFunctionCallOutput {
  type: "function_call_output";
  call_id: string;
  output: OpenAIFunctionOutputContent;
}

export interface OpenAICodecOptions {
  apiKey?: string;
  model?: OpenAIModelId;
  baseUrl?: string;
  systemInstruction?: string;
  vision?: boolean;
  maxOutputTokens?: number;
  organization?: string;
}

const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com";

function buildStatelessItems(
  messages: CanonicalMessage[],
  supportsVision: boolean,
  formatResults: (results: CanonicalToolResult[]) => OpenAIFunctionCallOutput[],
): unknown[] {
  const items: unknown[] = [];
  for (const msg of messages) {
    if (msg.role === "user") {
      if (supportsVision && msg.images && msg.images.length > 0) {
        items.push({
          role: "user",
          content: [
            { type: "input_text", text: msg.text },
            ...msg.images.map((img) => ({
              type: "input_image",
              image_url: `data:${img.mimeType};base64,${img.base64}`,
            })),
          ],
        });
      } else {
        items.push({ role: "user", content: msg.text });
      }
    } else if (msg.role === "assistant") {
      if (msg.text) {
        items.push({ role: "assistant", content: msg.text });
      }
      if (msg.toolCalls) {
        for (const tc of msg.toolCalls) {
          items.push({
            type: "function_call",
            call_id: tc.id,
            name: tc.name,
            arguments: JSON.stringify(tc.args),
          });
        }
      }
    } else if (msg.role === "tool") {
      items.push(...formatResults(msg.results));
    }
  }
  return items;
}

/**
 * Create a zero-dependency OpenAI Responses API ProviderCodec.
 * Defaults to model "gpt-5.2", strict: true tools, and POST /v1/responses.
 */
export function createOpenAICodec(opts: OpenAICodecOptions = {}): ProviderCodec {
  const defaultModel = opts.model ?? OPENAI_MODELS.gpt52;
  const baseUrl = trimTrailingSlash(opts.baseUrl ?? DEFAULT_OPENAI_BASE_URL);
  const supportsVision = opts.vision ?? true;

  const formatTools = (defs: VendorNeutralToolDef[] = ENGINE_TOOL_DEFINITIONS) =>
    toOpenAIResponsesTools(defs);

  const formatToolResults = (results: CanonicalToolResult[]): OpenAIFunctionCallOutput[] =>
    results.map((r) => {
      if (supportsVision && r.images && r.images.length > 0) {
        const blocks: Array<
          { type: "input_text"; text: string } | { type: "input_image"; image_url: string }
        > = [{ type: "input_text", text: r.text || (r.ok ? "ok" : "error") }];
        for (const img of r.images) {
          blocks.push({
            type: "input_image",
            image_url: `data:${img.mimeType};base64,${img.base64}`,
          });
        }
        return {
          type: "function_call_output",
          call_id: r.callId,
          output: blocks,
        };
      }

      const textOut = !supportsVision
        ? appendRadarText(r.text, r.asciiRadar)
        : r.asciiRadar
          ? appendRadarText(r.text, r.asciiRadar)
          : r.text;

      return {
        type: "function_call_output",
        call_id: r.callId,
        output: textOut || (r.ok ? "ok" : "error"),
      };
    });

  return {
    provider: "openai",
    defaultModel,
    supportsVision,
    formatTools,
    formatToolResults,

    buildRequest(reqOpts: CodecBuildRequestOptions): CodecHttpRequest {
      const model = reqOpts.model ?? defaultModel;
      const instructions = reqOpts.systemInstruction ?? opts.systemInstruction;
      const maxOutputTokens = reqOpts.maxOutputTokens ?? opts.maxOutputTokens;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (opts.apiKey) {
        headers.Authorization = `Bearer ${opts.apiKey}`;
      }
      if (opts.organization) {
        headers["OpenAI-Organization"] = opts.organization;
      }

      let input: unknown;
      if (reqOpts.toolResults && reqOpts.toolResults.length > 0 && (reqOpts.previousResponseId || !reqOpts.messages)) {
        input = formatToolResults(reqOpts.toolResults);
      } else if (reqOpts.messages && reqOpts.messages.length > 0 && !reqOpts.previousResponseId) {
        if (reqOpts.messages.length === 1 && reqOpts.messages[0].role === "user" && !reqOpts.messages[0].images?.length) {
          input = reqOpts.messages[0].text;
        } else {
          input = buildStatelessItems(reqOpts.messages, supportsVision, formatToolResults);
        }
      } else if (supportsVision && reqOpts.images && reqOpts.images.length > 0) {
        input = [
          {
            role: "user",
            content: [
              { type: "input_text", text: reqOpts.prompt ?? "" },
              ...reqOpts.images.map((img) => ({
                type: "input_image",
                image_url: `data:${img.mimeType};base64,${img.base64}`,
              })),
            ],
          },
        ];
      } else {
        input = reqOpts.prompt ?? "";
      }

      const body: Record<string, unknown> = {
        model,
        input,
      };

      if (instructions) {
        body.instructions = instructions;
      }
      if (reqOpts.previousResponseId) {
        body.previous_response_id = reqOpts.previousResponseId;
      }
      if (reqOpts.tools && reqOpts.tools.length > 0) {
        body.tools = formatTools(reqOpts.tools);
      }
      if (reqOpts.responseSchema) {
        body.text = {
          format: {
            type: "json_schema",
            name: reqOpts.responseSchemaName ?? "aastack_response",
            strict: true,
            schema: compileStrictSchema(reqOpts.responseSchema, "openai-strict"),
          },
        };
      }
      if (maxOutputTokens !== undefined) {
        body.max_output_tokens = maxOutputTokens;
      }

      return {
        url: `${baseUrl}/v1/responses`,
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

      if (Array.isArray(obj.output)) {
        for (const item of obj.output) {
          if (!isRecord(item)) continue;
          if (item.type === "message" && Array.isArray(item.content)) {
            for (const block of item.content) {
              if (!isRecord(block)) continue;
              if ((block.type === "output_text" || block.type === "text") && typeof block.text === "string") {
                textParts.push(block.text);
              }
            }
          } else if (item.type === "output_text" && typeof item.text === "string") {
            textParts.push(item.text);
          } else if (item.type === "function_call") {
            const name = typeof item.name === "string" ? item.name : "";
            if (!name) continue;
            const callId =
              typeof item.call_id === "string"
                ? item.call_id
                : typeof item.id === "string"
                  ? item.id
                  : `openai_call_${toolCalls.length}`;
            const args = parseToolArgs(item.arguments);
            toolCalls.push({ id: callId, name, args });
          }
        }
      }

      const text =
        textParts.length > 0
          ? textParts.join("\n")
          : typeof obj.output_text === "string"
            ? obj.output_text
            : "";

      return {
        provider: "openai",
        model,
        ...(responseId ? { responseId } : {}),
        text,
        toolCalls,
        raw: json,
      };
    },
  };
}
