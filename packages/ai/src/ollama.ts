/**
 * Local OSS LLM codec supporting Ollama (/api/chat) and OpenAI-compatible servers
 * (/v1/chat/completions for vLLM, llama.cpp, and LM Studio).
 * Defaults to vision: false (auto-substituting ASCII spatial radar instead of base64 PNGs),
 * compact low-token tool schemas, and constrained JSON format schema support.
 */

import {
  ENGINE_TOOL_DEFINITIONS,
  compileStrictSchema,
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
import {
  appendRadarText,
  compactDescription,
  isRecord,
  parseToolArgs,
  trimTrailingSlash,
} from "./utils.js";

export const OLLAMA_MODELS = {
  qwen25Coder14b: "qwen2.5-coder:14b",
  gemma4_31b: "gemma-4-31b-it",
  llama33: "llama3.3",
  deepseekR1: "deepseek-r1",
} as const;

export type OllamaModelId = (typeof OLLAMA_MODELS)[keyof typeof OLLAMA_MODELS] | (string & {});

export type OllamaApiMode = "ollama" | "openai-compat";

export interface OllamaToolMessage {
  role: "tool";
  content:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
  tool_name?: string;
  tool_call_id?: string;
  name?: string;
  images?: string[];
}

export interface OllamaCodecOptions {
  model?: OllamaModelId;
  baseUrl?: string;
  /** "ollama" targets /api/chat (default); "openai-compat" targets /v1/chat/completions (vLLM / llama.cpp / LM Studio). */
  apiMode?: OllamaApiMode;
  apiKey?: string;
  /** Defaults to false so text-only local models receive ASCII radar instead of base64 PNGs. */
  vision?: boolean;
  systemInstruction?: string;
  numCtx?: number;
  temperature?: number;
}

const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434";

function buildChatMessages(
  messages: CanonicalMessage[],
  systemInstruction: string | undefined,
  apiMode: OllamaApiMode,
  supportsVision: boolean,
  formatResults: (results: CanonicalToolResult[]) => OllamaToolMessage[],
): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  if (systemInstruction) {
    out.push({ role: "system", content: systemInstruction });
  }

  for (const msg of messages) {
    if (msg.role === "user") {
      if (supportsVision && msg.images && msg.images.length > 0) {
        if (apiMode === "ollama") {
          out.push({
            role: "user",
            content: msg.text,
            images: msg.images.map((i) => i.base64),
          });
        } else {
          out.push({
            role: "user",
            content: [
              { type: "text", text: msg.text },
              ...msg.images.map((img) => ({
                type: "image_url",
                image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
              })),
            ],
          });
        }
      } else {
        out.push({ role: "user", content: msg.text });
      }
    } else if (msg.role === "assistant") {
      const assistantMsg: Record<string, unknown> = {
        role: "assistant",
        content: msg.text,
      };
      if (msg.toolCalls && msg.toolCalls.length > 0) {
        assistantMsg.tool_calls = msg.toolCalls.map((tc, idx) =>
          apiMode === "ollama"
            ? {
                function: {
                  name: tc.name,
                  arguments: tc.args,
                },
              }
            : {
                id: tc.id || `call_${idx}`,
                type: "function",
                function: {
                  name: tc.name,
                  arguments: JSON.stringify(tc.args),
                },
              },
        );
      }
      out.push(assistantMsg);
    } else if (msg.role === "tool") {
      for (const toolMsg of formatResults(msg.results)) {
        out.push(toolMsg as unknown as Record<string, unknown>);
      }
    }
  }

  return out;
}

/**
 * Create a zero-dependency local OSS ProviderCodec for Ollama, vLLM, llama.cpp, and LM Studio.
 * Defaults to http://127.0.0.1:11434, model "qwen2.5-coder:14b", vision: false, and compact schemas.
 */
export function createOllamaCodec(opts: OllamaCodecOptions = {}): ProviderCodec {
  const defaultModel = opts.model ?? OLLAMA_MODELS.qwen25Coder14b;
  const baseUrl = trimTrailingSlash(opts.baseUrl ?? DEFAULT_OLLAMA_BASE_URL);
  const apiMode: OllamaApiMode = opts.apiMode ?? "ollama";
  const supportsVision = opts.vision ?? false;

  const formatTools = (defs: VendorNeutralToolDef[] = ENGINE_TOOL_DEFINITIONS) =>
    defs.map((d) => ({
      type: "function" as const,
      function: {
        name: d.name,
        description: compactDescription(d.description, 96),
        parameters: compileStrictSchema(d.inputSchema, "ollama-compact"),
      },
    }));

  const formatToolResults = (results: CanonicalToolResult[]): OllamaToolMessage[] =>
    results.map((r) => {
      if (!supportsVision) {
        let contentText = appendRadarText(r.text, r.asciiRadar);
        if (!r.asciiRadar && r.images && r.images.length > 0) {
          const note = `[vision disabled: ${r.images.length} image(s) omitted; inspect ASCII radar or scene state]`;
          contentText = contentText ? `${contentText}\n${note}` : note;
        }
        if (apiMode === "ollama") {
          return {
            role: "tool",
            tool_name: r.name,
            content: contentText || (r.ok ? "ok" : "error"),
          };
        }
        return {
          role: "tool",
          tool_call_id: r.callId,
          name: r.name,
          content: contentText || (r.ok ? "ok" : "error"),
        };
      }

      const baseText = r.asciiRadar && (!r.images || r.images.length === 0)
        ? appendRadarText(r.text, r.asciiRadar)
        : r.text || (r.ok ? "ok" : "error");

      if (apiMode === "ollama") {
        return {
          role: "tool",
          tool_name: r.name,
          content: baseText,
          ...(r.images && r.images.length > 0 ? { images: r.images.map((i) => i.base64) } : {}),
        };
      }

      if (r.images && r.images.length > 0) {
        return {
          role: "tool",
          tool_call_id: r.callId,
          name: r.name,
          content: [
            { type: "text", text: baseText },
            ...r.images.map((img) => ({
              type: "image_url" as const,
              image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
            })),
          ],
        };
      }

      return {
        role: "tool",
        tool_call_id: r.callId,
        name: r.name,
        content: baseText,
      };
    });

  return {
    provider: "ollama",
    defaultModel,
    supportsVision,
    formatTools,
    formatToolResults,

    buildRequest(reqOpts: CodecBuildRequestOptions): CodecHttpRequest {
      const model = reqOpts.model ?? defaultModel;
      const sysInstruction = reqOpts.systemInstruction ?? opts.systemInstruction;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (opts.apiKey) {
        headers.Authorization = `Bearer ${opts.apiKey}`;
      }

      let canonicalMessages: CanonicalMessage[];
      if (reqOpts.messages && reqOpts.messages.length > 0) {
        canonicalMessages = reqOpts.messages;
      } else if (reqOpts.toolResults && reqOpts.toolResults.length > 0) {
        canonicalMessages = [{ role: "tool", results: reqOpts.toolResults }];
      } else {
        canonicalMessages = [
          {
            role: "user",
            text: reqOpts.prompt ?? "",
            ...(reqOpts.images ? { images: reqOpts.images } : {}),
          },
        ];
      }

      const messages = buildChatMessages(
        canonicalMessages,
        sysInstruction,
        apiMode,
        supportsVision,
        formatToolResults,
      );

      if (apiMode === "ollama") {
        const body: Record<string, unknown> = {
          model,
          messages,
          stream: false,
        };
        if (reqOpts.tools && reqOpts.tools.length > 0) {
          body.tools = formatTools(reqOpts.tools);
        }
        if (reqOpts.responseSchema) {
          body.format = compileStrictSchema(reqOpts.responseSchema, "ollama-compact");
        }
        const ollamaOpts: Record<string, unknown> = {};
        if (opts.numCtx !== undefined) ollamaOpts.num_ctx = opts.numCtx;
        if (opts.temperature !== undefined) ollamaOpts.temperature = opts.temperature;
        if (reqOpts.maxOutputTokens !== undefined) ollamaOpts.num_predict = reqOpts.maxOutputTokens;
        if (Object.keys(ollamaOpts).length > 0) {
          body.options = ollamaOpts;
        }
        return {
          url: `${baseUrl}/api/chat`,
          method: "POST",
          headers,
          body,
        };
      }

      // OpenAI-compatible /v1/chat/completions for vLLM / llama.cpp / LM Studio
      const body: Record<string, unknown> = {
        model,
        messages,
        stream: false,
      };
      if (reqOpts.tools && reqOpts.tools.length > 0) {
        body.tools = formatTools(reqOpts.tools);
      }
      if (reqOpts.responseSchema) {
        body.response_format = {
          type: "json_schema",
          json_schema: {
            name: reqOpts.responseSchemaName ?? "aastack_response",
            strict: true,
            schema: compileStrictSchema(reqOpts.responseSchema, "ollama-compact"),
          },
        };
      }
      if (opts.temperature !== undefined) {
        body.temperature = opts.temperature;
      }
      if (reqOpts.maxOutputTokens !== undefined) {
        body.max_tokens = reqOpts.maxOutputTokens;
      }

      return {
        url: `${baseUrl}/v1/chat/completions`,
        method: "POST",
        headers,
        body,
      };
    },

    parseResponse(json: unknown): CanonicalTurnResponse {
      const obj = isRecord(json) ? json : {};
      const responseId = typeof obj.id === "string" ? obj.id : undefined;
      const model = typeof obj.model === "string" ? obj.model : defaultModel;

      let msg: Record<string, unknown> | undefined;
      if (isRecord(obj.message)) {
        msg = obj.message;
      } else if (Array.isArray(obj.choices) && obj.choices.length > 0 && isRecord(obj.choices[0])) {
        const firstChoice = obj.choices[0];
        if (isRecord(firstChoice.message)) {
          msg = firstChoice.message;
        }
      }

      const text = msg && typeof msg.content === "string" ? msg.content : "";
      const toolCalls: CanonicalToolCall[] = [];

      if (msg && Array.isArray(msg.tool_calls)) {
        for (const rawCall of msg.tool_calls) {
          if (!isRecord(rawCall)) continue;
          const fn = isRecord(rawCall.function) ? rawCall.function : rawCall;
          const name = typeof fn.name === "string" ? fn.name : "";
          if (!name) continue;
          const id =
            typeof rawCall.id === "string"
              ? rawCall.id
              : `ollama_call_${toolCalls.length}`;
          const args = parseToolArgs(fn.arguments);
          toolCalls.push({ id, name, args });
        }
      }

      return {
        provider: "ollama",
        model,
        ...(responseId ? { responseId } : {}),
        text,
        toolCalls,
        raw: json,
      };
    },
  };
}
