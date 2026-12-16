/**
 * Unified zero-dependency multi-turn agent driver for @aastack/ai.
 * Works offline in unit tests (injectable fetchImpl), Node.js CLI runners, and browser BYOK UIs.
 * Automatically injects renderAsciiRadar(world) when codec.supportsVision === false and a tool returns images.
 */

import { ENGINE_TOOL_DEFINITIONS } from "@aastack/bridge";
import type { VendorNeutralToolDef } from "@aastack/bridge";
import type { SceneWorld } from "@aastack/core";
import { renderAsciiRadar } from "./radar.js";
import type { AsciiRadarOptions } from "./radar.js";
import type {
  CanonicalImage,
  CanonicalMessage,
  CanonicalToolCall,
  CanonicalToolResult,
  CanonicalTurnResponse,
  CodecHttpRequest,
  ProviderCodec,
  ProviderName,
} from "./types.js";

export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{
  ok: boolean;
  status: number;
  statusText?: string;
  json(): Promise<unknown>;
  text?(): Promise<string>;
}>;

export interface AgentToolExecutionOutput {
  ok: boolean;
  summary?: string;
  data?: Record<string, unknown>;
  diagnostics?: unknown[];
  images?: Array<{ base64: string; mimeType: string }>;
  error?: string;
  text?: string;
  asciiRadar?: string;
}

export interface AgentTurnRecord {
  turn: number;
  request: CodecHttpRequest;
  response: CanonicalTurnResponse;
  toolResults: CanonicalToolResult[];
}

export interface AgentDriverOptions {
  codec: ProviderCodec;
  tools?: VendorNeutralToolDef[];
  executeTool: (
    name: string,
    args: Record<string, unknown>,
    call: CanonicalToolCall,
  ) => Promise<AgentToolExecutionOutput> | AgentToolExecutionOutput;
  fetchImpl?: FetchLike;
  maxTurns?: number;
  world?: SceneWorld;
  radarOptions?: AsciiRadarOptions;
  systemInstruction?: string;
  responseSchema?: Record<string, unknown>;
  responseSchemaName?: string;
  onTurn?: (record: AgentTurnRecord) => void;
}

export interface AgentRunOptions {
  images?: CanonicalImage[];
  systemInstruction?: string;
  responseSchema?: Record<string, unknown>;
  responseSchemaName?: string;
  maxTurns?: number;
  signal?: AbortSignal;
}

export interface AgentRunResult {
  provider: ProviderName;
  model: string;
  finalText: string;
  turns: AgentTurnRecord[];
  toolCallCount: number;
  completed: boolean;
  stopReason: "completed" | "max_turns";
  lastResponseId?: string;
}

export interface AgentDriver {
  readonly codec: ProviderCodec;
  run(prompt: string, runOpts?: AgentRunOptions): Promise<AgentRunResult>;
}

function serializeToolOutput(out: AgentToolExecutionOutput): string {
  if (typeof out.text === "string") return out.text;
  const payload: Record<string, unknown> = { ok: out.ok };
  if (out.summary !== undefined) payload.summary = out.summary;
  if (out.error !== undefined) payload.error = out.error;
  if (out.data !== undefined) payload.data = out.data;
  if (out.diagnostics && out.diagnostics.length > 0) payload.diagnostics = out.diagnostics;
  return JSON.stringify(payload);
}

/**
 * Create a provider-agnostic multi-turn agent driver backed by any ProviderCodec.
 * Automatically injects an ASCII spatial radar snapshot whenever codec.supportsVision is false
 * and a tool returns captured images while a SceneWorld is attached.
 */
export function createAgentDriver(opts: AgentDriverOptions): AgentDriver {
  const { codec, executeTool, world, radarOptions, onTurn } = opts;
  const tools = opts.tools ?? ENGINE_TOOL_DEFINITIONS;
  const defaultMaxTurns = Math.max(1, opts.maxTurns ?? 8);

  return {
    codec,

    async run(prompt: string, runOpts: AgentRunOptions = {}): Promise<AgentRunResult> {
      const fetchFn = opts.fetchImpl ?? (globalThis.fetch as unknown as FetchLike | undefined);
      if (!fetchFn) {
        throw new Error("No fetch implementation available for AgentDriver.");
      }

      const maxTurns = Math.max(1, runOpts.maxTurns ?? defaultMaxTurns);
      const systemInstruction = runOpts.systemInstruction ?? opts.systemInstruction;
      const responseSchema = runOpts.responseSchema ?? opts.responseSchema;
      const responseSchemaName = runOpts.responseSchemaName ?? opts.responseSchemaName;

      const messages: CanonicalMessage[] = [
        {
          role: "user",
          text: prompt,
          ...(runOpts.images && runOpts.images.length > 0 ? { images: runOpts.images } : {}),
        },
      ];

      const turns: AgentTurnRecord[] = [];
      let previousResponseId: string | undefined;
      let pendingToolResults: CanonicalToolResult[] | undefined;
      let toolCallCount = 0;
      let finalText = "";
      let lastModel = codec.defaultModel;

      for (let turn = 1; turn <= maxTurns; turn++) {
        const request = codec.buildRequest({
          ...(turn === 1 ? { prompt, images: runOpts.images } : {}),
          messages,
          ...(pendingToolResults ? { toolResults: pendingToolResults } : {}),
          ...(previousResponseId ? { previousResponseId } : {}),
          tools,
          ...(systemInstruction ? { systemInstruction } : {}),
          ...(responseSchema ? { responseSchema } : {}),
          ...(responseSchemaName ? { responseSchemaName } : {}),
        });

        const httpRes = await fetchFn(request.url, {
          method: request.method,
          headers: request.headers,
          body: JSON.stringify(request.body),
          ...(runOpts.signal ? { signal: runOpts.signal } : {}),
        });

        if (!httpRes.ok) {
          let detail = httpRes.statusText ?? "";
          if (typeof httpRes.text === "function") {
            try {
              const bodyText = await httpRes.text();
              if (bodyText) detail = bodyText;
            } catch {
              // Ignore body read error and surface HTTP status
            }
          }
          throw new Error(`${codec.provider} request failed with HTTP ${httpRes.status}${detail ? `: ${detail}` : ""}`);
        }

        const json = await httpRes.json();
        const response = codec.parseResponse(json);
        lastModel = response.model;
        if (response.responseId) {
          previousResponseId = response.responseId;
        }
        finalText = response.text;

        messages.push({
          role: "assistant",
          text: response.text,
          ...(response.toolCalls.length > 0 ? { toolCalls: response.toolCalls } : {}),
        });

        if (response.toolCalls.length === 0) {
          const record: AgentTurnRecord = {
            turn,
            request,
            response,
            toolResults: [],
          };
          turns.push(record);
          onTurn?.(record);
          return {
            provider: codec.provider,
            model: lastModel,
            finalText,
            turns,
            toolCallCount,
            completed: true,
            stopReason: "completed",
            ...(previousResponseId ? { lastResponseId: previousResponseId } : {}),
          };
        }

        const toolResults: CanonicalToolResult[] = [];
        for (const call of response.toolCalls) {
          toolCallCount += 1;
          let out: AgentToolExecutionOutput;
          try {
            out = await executeTool(call.name, call.args, call);
          } catch (err) {
            out = {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            };
          }

          const hasImages = Boolean(out.images && out.images.length > 0);
          let asciiRadar = out.asciiRadar;
          if (!codec.supportsVision && hasImages && world && !asciiRadar) {
            asciiRadar = renderAsciiRadar(world, radarOptions);
          }

          toolResults.push({
            callId: call.id,
            name: call.name,
            ok: out.ok,
            text: serializeToolOutput(out),
            ...(codec.supportsVision && hasImages ? { images: out.images } : {}),
            ...(asciiRadar ? { asciiRadar } : {}),
          });
        }

        messages.push({ role: "tool", results: toolResults });
        pendingToolResults = toolResults;

        const record: AgentTurnRecord = {
          turn,
          request,
          response,
          toolResults,
        };
        turns.push(record);
        onTurn?.(record);
      }

      return {
        provider: codec.provider,
        model: lastModel,
        finalText,
        turns,
        toolCallCount,
        completed: false,
        stopReason: "max_turns",
        ...(previousResponseId ? { lastResponseId: previousResponseId } : {}),
      };
    },
  };
}
