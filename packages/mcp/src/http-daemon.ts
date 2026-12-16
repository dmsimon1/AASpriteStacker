#!/usr/bin/env node
/**
 * aastackd - Zero-dependency loopback Streamable HTTP MCP daemon + local Ollama CORS proxy
 * for @aastack/mcp v0.3.
 *
 * Security model:
 *  - Strictly binds to loopback (127.0.0.1 default; localhost / ::1 allowed).
 *  - Rejects any non-loopback Origin header with HTTP 403 Forbidden.
 *  - Exposes:
 *      GET  /health          -> daemon health & endpoint discovery JSON
 *      POST /mcp             -> Streamable HTTP MCP JSON-RPC 2.0 (shared with stdio server.ts)
 *      ALL  /proxy/ollama/*  -> streaming CORS proxy to local Ollama (default http://127.0.0.1:11434)
 */

import { realpathSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from "node:http";
import { request as httpsRequest } from "node:https";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { getWorkspaceRoot, handleMcpJsonRpc, MCP_SERVER_VERSION } from "./server.js";
import { isAllowedLocalOrigin } from "./ws-relay.js";

const MAX_BODY_BYTES = 16 * 1024 * 1024; // 16 MB JSON-RPC cap
const ALLOWED_BIND_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

const STRIP_REQUEST_HEADERS = new Set([
  "host",
  "origin",
  "referer",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "upgrade",
]);

const STRIP_RESPONSE_HEADERS = new Set([
  "connection",
  "keep-alive",
  "transfer-encoding",
  "access-control-allow-origin",
  "access-control-allow-methods",
  "access-control-allow-headers",
  "access-control-expose-headers",
  "access-control-allow-credentials",
  "access-control-max-age",
]);

export interface AastackDaemonOptions {
  /** Loopback bind address (default "127.0.0.1"; non-loopback hosts are rejected). */
  host?: string;
  /** Port to listen on (default 8787; pass 0 for an OS-assigned ephemeral port). */
  port?: number;
  /** Workspace root passed into handleMcpJsonRpc (default getWorkspaceRoot()). */
  workspaceRoot?: string;
  /** Local Ollama upstream base URL (default "http://127.0.0.1:11434"). */
  ollamaBaseUrl?: string;
}

export interface AastackDaemonHandle {
  readonly host: string;
  readonly port: number;
  readonly url: string;
  readonly workspaceRoot: string;
  readonly ollamaBaseUrl: string;
  readonly server: Server;
  close(): Promise<void>;
}

export function isAllowedDaemonOrigin(origin: string | undefined): boolean {
  if (isAllowedLocalOrigin(origin)) return true;
  if (!origin) return true;
  return /^https?:\/\/\[::1\](:\d+)?$/i.test(origin);
}

function normalizeOllamaBaseUrl(raw?: string): string {
  const value = (raw ?? process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434").trim();
  const withScheme = /^https?:\/\//i.test(value) ? value : `http://${value}`;
  const parsed = new URL(withScheme);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported ollamaBaseUrl protocol: ${parsed.protocol}`);
  }
  return parsed.toString().replace(/\/+$/, "");
}

function buildCorsHeaders(origin: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, Accept, Mcp-Session-Id, MCP-Protocol-Version",
    "Access-Control-Expose-Headers": "Mcp-Session-Id",
    "Access-Control-Max-Age": "600",
  };
  if (origin && origin !== "null") {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Vary"] = "Origin";
  } else {
    headers["Access-Control-Allow-Origin"] = "*";
  }
  return headers;
}

function sendJson(
  res: ServerResponse,
  status: number,
  payload: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(Buffer.byteLength(body)),
    ...extraHeaders,
  });
  res.end(body);
}

function readRequestBody(req: IncomingMessage, maxBytes = MAX_BODY_BYTES): Promise<Buffer> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on("data", (chunk: Buffer | string) => {
      if (settled) return;
      const buf = typeof chunk === "string" ? Buffer.from(chunk, "utf-8") : chunk;
      total += buf.length;
      if (total > maxBytes) {
        settled = true;
        rejectBody(Object.assign(new Error(`Request body exceeded ${maxBytes} bytes`), { statusCode: 413 }));
        req.resume();
        return;
      }
      chunks.push(buf);
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolveBody(Buffer.concat(chunks));
    });

    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      rejectBody(err);
    });
  });
}

function proxyToOllama(
  req: IncomingMessage,
  res: ServerResponse,
  reqUrl: URL,
  ollamaBaseUrl: string,
  corsHeaders: Record<string, string>,
): void {
  const target = new URL(ollamaBaseUrl);
  const rawSuffix = reqUrl.pathname.slice("/proxy/ollama".length);
  const suffix = rawSuffix.length === 0 ? "/" : rawSuffix.startsWith("/") ? rawSuffix : `/${rawSuffix}`;
  const basePath = target.pathname.replace(/\/+$/, "");
  const upstreamPath = `${basePath}${suffix}${reqUrl.search}`;

  const forwardHeaders: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    const lower = k.toLowerCase();
    if (STRIP_REQUEST_HEADERS.has(lower)) continue;
    forwardHeaders[k] = v;
  }
  forwardHeaders["host"] = target.host;

  const requester = target.protocol === "https:" ? httpsRequest : httpRequest;
  const upstreamReq = requester(
    {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (target.protocol === "https:" ? 443 : 80),
      method: req.method ?? "GET",
      path: upstreamPath,
      headers: forwardHeaders,
    },
    (upstreamRes) => {
      const outHeaders: Record<string, string | string[]> = {};
      const incoming: IncomingHttpHeaders = upstreamRes.headers;
      for (const [k, v] of Object.entries(incoming)) {
        if (v === undefined) continue;
        const lower = k.toLowerCase();
        if (STRIP_RESPONSE_HEADERS.has(lower)) continue;
        outHeaders[k] = v;
      }
      Object.assign(outHeaders, corsHeaders);
      res.writeHead(upstreamRes.statusCode ?? 502, outHeaders);
      upstreamRes.pipe(res);
    },
  );

  upstreamReq.on("error", (err) => {
    if (!res.headersSent) {
      sendJson(
        res,
        502,
        {
          ok: false,
          error: `Ollama upstream unreachable at ${ollamaBaseUrl}: ${err.message}`,
          upstream: ollamaBaseUrl,
        },
        corsHeaders,
      );
    } else if (!res.writableEnded) {
      res.end();
    }
  });

  req.on("aborted", () => {
    upstreamReq.destroy();
  });

  if (req.method === "GET" || req.method === "HEAD") {
    upstreamReq.end();
  } else {
    req.pipe(upstreamReq);
  }
}

export async function startAastackDaemon(opts: AastackDaemonOptions = {}): Promise<AastackDaemonHandle> {
  const host = (opts.host ?? "127.0.0.1").trim();
  if (!ALLOWED_BIND_HOSTS.has(host)) {
    throw new Error(
      `Refusing to bind aastackd to non-loopback host "${host}". Only 127.0.0.1, localhost, or ::1 are allowed.`,
    );
  }

  const port =
    opts.port !== undefined
      ? opts.port
      : process.env.AASTACK_DAEMON_PORT
        ? Number(process.env.AASTACK_DAEMON_PORT)
        : 8787;

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port "${String(port)}". Expected integer in 0..65535.`);
  }

  const workspaceRoot = getWorkspaceRoot(opts.workspaceRoot);
  const ollamaBaseUrl = normalizeOllamaBaseUrl(opts.ollamaBaseUrl);

  const server = createServer((req, res) => {
    void (async () => {
      const origin = req.headers.origin;
      if (origin && !isAllowedDaemonOrigin(origin)) {
        sendJson(res, 403, {
          ok: false,
          error: `Forbidden Origin "${origin}". aastackd strictly allows loopback origins only.`,
        });
        return;
      }

      const corsHeaders = buildCorsHeaders(origin);

      if (req.method === "OPTIONS") {
        res.writeHead(204, corsHeaders);
        res.end();
        return;
      }

      const reqUrl = new URL(req.url ?? "/", `http://${host === "::1" ? "[::1]" : host}`);
      const pathname = reqUrl.pathname;

      // 1. Health endpoint
      if (pathname === "/health" && (req.method === "GET" || req.method === "HEAD")) {
        const payload = {
          ok: true,
          service: "aastackd",
          version: MCP_SERVER_VERSION,
          workspaceRoot,
          mcpEndpoint: "/mcp",
          ollamaProxy: "/proxy/ollama",
        };
        if (req.method === "HEAD") {
          res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", ...corsHeaders });
          res.end();
          return;
        }
        sendJson(res, 200, payload, corsHeaders);
        return;
      }

      // 2. Streamable HTTP MCP JSON-RPC 2.0 endpoint
      if (pathname === "/mcp") {
        if (req.method === "DELETE") {
          res.writeHead(204, corsHeaders);
          res.end();
          return;
        }
        if (req.method !== "POST") {
          sendJson(
            res,
            405,
            { ok: false, error: `Method ${req.method ?? "UNKNOWN"} not allowed on /mcp. Use POST.` },
            { Allow: "POST, DELETE, OPTIONS", ...corsHeaders },
          );
          return;
        }

        let bodyBuf: Buffer;
        try {
          bodyBuf = await readRequestBody(req);
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode === 413 ? 413 : 400;
          sendJson(
            res,
            status,
            {
              jsonrpc: "2.0",
              id: null,
              error: { code: -32700, message: err instanceof Error ? err.message : String(err) },
            },
            corsHeaders,
          );
          return;
        }

        let parsed: unknown;
        try {
          parsed = JSON.parse(bodyBuf.toString("utf-8"));
        } catch {
          sendJson(
            res,
            400,
            {
              jsonrpc: "2.0",
              id: null,
              error: { code: -32700, message: "Parse error: invalid JSON payload." },
            },
            corsHeaders,
          );
          return;
        }

        if (Array.isArray(parsed)) {
          const responses: Record<string, unknown>[] = [];
          for (const item of parsed) {
            if (item && typeof item === "object" && !Array.isArray(item)) {
              const out = await handleMcpJsonRpc(item as Record<string, unknown>, { workspaceRoot });
              if (out !== null) responses.push(out);
            }
          }
          if (responses.length === 0) {
            res.writeHead(202, corsHeaders);
            res.end();
            return;
          }
          sendJson(res, 200, responses, corsHeaders);
          return;
        }

        if (!parsed || typeof parsed !== "object") {
          sendJson(
            res,
            400,
            {
              jsonrpc: "2.0",
              id: null,
              error: { code: -32600, message: "Invalid Request: expected JSON-RPC object." },
            },
            corsHeaders,
          );
          return;
        }

        const response = await handleMcpJsonRpc(parsed as Record<string, unknown>, { workspaceRoot });
        if (response === null) {
          res.writeHead(202, corsHeaders);
          res.end();
          return;
        }
        sendJson(res, 200, response, corsHeaders);
        return;
      }

      // 3. Local Ollama CORS proxy
      if (pathname === "/proxy/ollama" || pathname.startsWith("/proxy/ollama/")) {
        proxyToOllama(req, res, reqUrl, ollamaBaseUrl, corsHeaders);
        return;
      }

      sendJson(res, 404, { ok: false, error: `Not found: ${pathname}` }, corsHeaders);
    })().catch((err) => {
      if (!res.headersSent) {
        sendJson(res, 500, {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    });
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    const onError = (err: Error) => {
      rejectListen(err);
    };
    server.once("error", onError);
    server.listen(port, host, () => {
      server.off("error", onError);
      resolveListen();
    });
  });

  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  const hostForUrl = host === "::1" ? "[::1]" : host;
  const url = `http://${hostForUrl}:${actualPort}`;

  return {
    host,
    port: actualPort,
    url,
    workspaceRoot,
    ollamaBaseUrl,
    server,
    async close() {
      if (typeof server.closeAllConnections === "function") {
        server.closeAllConnections();
      }
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    },
  };
}

export interface ParsedDaemonCli {
  host: string;
  port: number;
  ollamaBaseUrl?: string;
  workspaceRoot?: string;
  help: boolean;
}

export function parseDaemonCliArgs(argv: string[]): ParsedDaemonCli {
  const out: ParsedDaemonCli = {
    host: "127.0.0.1",
    port: 8787,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      out.help = true;
      continue;
    }
    const eqIdx = arg.indexOf("=");
    const flag = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const inlineVal = eqIdx >= 0 ? arg.slice(eqIdx + 1) : undefined;
    const nextVal = () => (inlineVal !== undefined ? inlineVal : argv[++i]);

    if (flag === "--port" || flag === "-p") {
      const raw = nextVal();
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error(`Invalid --port value: "${raw ?? ""}"`);
      }
      out.port = parsed;
    } else if (flag === "--host") {
      const raw = nextVal();
      if (!raw) throw new Error("Missing value for --host");
      out.host = raw;
    } else if (flag === "--ollama") {
      const raw = nextVal();
      if (!raw) throw new Error("Missing value for --ollama");
      out.ollamaBaseUrl = raw;
    } else if (flag === "--cwd") {
      const raw = nextVal();
      if (!raw) throw new Error("Missing value for --cwd");
      out.workspaceRoot = resolve(raw);
    }
  }

  return out;
}

function isExecutedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  if (import.meta.url === pathToFileURL(entry).href) return true;
  if (import.meta.url === pathToFileURL(resolve(entry)).href) return true;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return false;
  }
}

async function runCli(): Promise<void> {
  const parsed = parseDaemonCliArgs(process.argv.slice(2));
  if (parsed.help) {
    process.stdout.write(
      [
        "aastackd - AASpriteStacker Streamable HTTP MCP daemon + local Ollama CORS proxy",
        "",
        "Usage:",
        "  aastackd [--port 8787] [--host 127.0.0.1] [--ollama http://127.0.0.1:11434] [--cwd <dir>]",
        "",
        "Endpoints:",
        "  GET  /health          Health & workspace info",
        "  POST /mcp             Streamable HTTP MCP JSON-RPC 2.0",
        "  ALL  /proxy/ollama/*  Loopback CORS proxy to local Ollama",
        "",
      ].join("\n"),
    );
    return;
  }

  const daemon = await startAastackDaemon({
    host: parsed.host,
    port: parsed.port,
    ollamaBaseUrl: parsed.ollamaBaseUrl,
    workspaceRoot: parsed.workspaceRoot,
  });

  process.stderr.write(
    `aastackd v${MCP_SERVER_VERSION} listening on ${daemon.url} (mcp: ${daemon.url}/mcp, ollama: ${daemon.url}/proxy/ollama -> ${daemon.ollamaBaseUrl}, cwd: ${daemon.workspaceRoot})\n`,
  );

  const shutdown = async () => {
    await daemon.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

if (isExecutedDirectly()) {
  void runCli().catch((err) => {
    process.stderr.write(`aastackd fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
