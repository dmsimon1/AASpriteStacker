/**
 * Shared provider-agnostic protocol types for @aastack/ai codecs and agent drivers.
 * Zero runtime dependencies; works identically in browsers, workers, and Node.js >= 20.
 */

import type { VendorNeutralToolDef } from "@aastack/bridge";

export type ProviderName = "gemini" | "openai" | "anthropic" | "ollama";

export interface CanonicalImage {
  base64: string;
  mimeType: string;
}

export interface CanonicalToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface CanonicalToolResult {
  callId: string;
  name: string;
  ok: boolean;
  text: string;
  images?: Array<{ base64: string; mimeType: string }>;
  asciiRadar?: string;
}

export interface CanonicalTurnResponse {
  provider: ProviderName;
  model: string;
  responseId?: string;
  text: string;
  toolCalls: CanonicalToolCall[];
  raw: unknown;
}

export type CanonicalMessage =
  | { role: "user"; text: string; images?: CanonicalImage[] }
  | { role: "assistant"; text: string; toolCalls?: CanonicalToolCall[] }
  | { role: "tool"; results: CanonicalToolResult[] };

export interface CodecHttpRequest {
  url: string;
  method: "POST";
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export interface CodecBuildRequestOptions {
  /** Initial or follow-up user prompt text. */
  prompt?: string;
  /** Optional images attached to the user prompt. */
  images?: CanonicalImage[];
  /** Full canonical conversation history for stateless APIs (Anthropic, Ollama, or Gemini with store=false). */
  messages?: CanonicalMessage[];
  /** Tool execution results for the current continuation turn. */
  toolResults?: CanonicalToolResult[];
  /** Server-side conversation state handle (Gemini previous_interaction_id or OpenAI previous_response_id). */
  previousResponseId?: string;
  /** Vendor-neutral engine tool declarations for this turn. */
  tools?: VendorNeutralToolDef[];
  /** Optional per-request model override (defaults to codec.defaultModel). */
  model?: string;
  /** Optional per-request system prompt override. */
  systemInstruction?: string;
  /** Optional Draft 2020-12 JSON Schema for constrained structured output. */
  responseSchema?: Record<string, unknown>;
  /** Optional schema identifier used by providers that require named JSON schemas (OpenAI). */
  responseSchemaName?: string;
  /** Optional max output tokens limit. */
  maxOutputTokens?: number;
}

export interface ProviderCodec {
  readonly provider: ProviderName;
  readonly defaultModel: string;
  readonly supportsVision: boolean;
  formatTools(defs?: VendorNeutralToolDef[]): unknown[];
  buildRequest(opts: CodecBuildRequestOptions): CodecHttpRequest;
  parseResponse(json: unknown): CanonicalTurnResponse;
  formatToolResults(results: CanonicalToolResult[]): unknown;
}
