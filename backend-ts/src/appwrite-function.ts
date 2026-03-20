import http from "node:http";
import type { AddressInfo } from "node:net";

import { app } from "./server.js";

type FunctionRequestHeaders = Record<string, string | string[] | undefined>;

type FunctionRequest = {
  method?: string;
  path?: string;
  headers?: FunctionRequestHeaders;
  bodyText?: string;
  bodyJson?: unknown;
};

type FunctionResponse = {
  text: (body: string, statusCode?: number, headers?: Record<string, string>) => unknown;
  json?: (body: unknown, statusCode?: number, headers?: Record<string, string>) => unknown;
};

type FunctionContext = {
  req: FunctionRequest;
  res: FunctionResponse;
  log: (message: string) => void;
  error: (message: string) => void;
};

let serverPortPromise: Promise<number> | undefined;

function getServerPort() {
  if (serverPortPromise) return serverPortPromise;

  const server = http.createServer(app);
  serverPortPromise = new Promise<number>((resolve, reject) => {
    const onError = (error: Error) => reject(error);
    server.once("error", onError);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", onError);
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Function proxy server did not expose a TCP port"));
        return;
      }
      resolve((address as AddressInfo).port);
    });
  });

  return serverPortPromise;
}

function toNormalizedPath(path: string | undefined) {
  if (!path || path.trim() === "") return "/";
  return path.startsWith("/") ? path : `/${path}`;
}

function toRequestHeaders(input: FunctionRequestHeaders | undefined) {
  const headers: Record<string, string> = {};
  if (!input) return headers;

  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    headers[key] = Array.isArray(value) ? value.join(", ") : value;
  }

  delete headers.host;
  return headers;
}

function toRequestBody(req: FunctionRequest) {
  if (typeof req.bodyText === "string") return req.bodyText;
  if (req.bodyJson === undefined) return undefined;
  return JSON.stringify(req.bodyJson);
}

export default async function main(context: FunctionContext) {
  try {
    const port = await getServerPort();
    const method = (context.req.method ?? "GET").toUpperCase();
    const path = toNormalizedPath(context.req.path);
    const headers = toRequestHeaders(context.req.headers);
    const body = toRequestBody(context.req);

    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers,
      body: method === "GET" || method === "HEAD" ? undefined : body
    });

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    const setCookie = (response.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.();
    if (setCookie && setCookie.length > 0) {
      responseHeaders["set-cookie"] = setCookie.join(", ");
    }

    return context.res.text(await response.text(), response.status, responseHeaders);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    context.error(`Function proxy failed: ${message}`);
    if (context.res.json) {
      return context.res.json({ detail: "Internal server error" }, 500, {
        "content-type": "application/json; charset=utf-8"
      });
    }
    return context.res.text(JSON.stringify({ detail: "Internal server error" }), 500, {
      "content-type": "application/json; charset=utf-8"
    });
  }
}
