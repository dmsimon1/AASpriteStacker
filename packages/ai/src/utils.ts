/**
 * Internal zero-dependency parsing and formatting utilities shared by provider codecs.
 */

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export function parseToolArgs(raw: unknown): Record<string, unknown> {
  if (isRecord(raw)) return raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      if (isRecord(parsed)) return parsed;
      return { value: parsed };
    } catch {
      return { raw: trimmed };
    }
  }
  return {};
}

export function appendRadarText(text: string, asciiRadar?: string): string {
  if (!asciiRadar) return text;
  if (!text) return asciiRadar;
  if (text.includes(asciiRadar)) return text;
  return `${text}\n\n${asciiRadar}`;
}

export function compactDescription(text: string, maxLen = 96): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 3).trimEnd()}...`;
}
