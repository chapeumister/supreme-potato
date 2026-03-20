const DIRECT_API_URL = import.meta.env.VITE_API_URL?.trim();
const APPWRITE_ENDPOINT = (import.meta.env.VITE_APPWRITE_ENDPOINT ?? "https://fra.cloud.appwrite.io/v1").trim();
const APPWRITE_PROJECT_ID = (import.meta.env.VITE_APPWRITE_PROJECT_ID ?? "69bc812600200b6d72b8").trim();
const APPWRITE_FUNCTION_ID = (import.meta.env.VITE_APPWRITE_FUNCTION_ID ?? "cantinaapifn").trim();
const ACCESS_TOKEN_KEY = "cantina_cafe_access_token";

type ExecutionHeader = {
  name: string;
  value: string;
};

type ExecutionResult = {
  responseStatusCode: number;
  responseBody: string;
  responseHeaders: ExecutionHeader[];
};

function translateApiMessage(message: string) {
  const normalizedMessage = message.trim().toLowerCase();

  const knownMessages: Record<string, string> = {
    "coupon not found": "Cupom não encontrado.",
    "coupon already redeemed": "Este cupom já foi usado.",
    "coupon already used or canceled": "Este cupom já foi usado ou cancelado.",
    "invalid coupon code": "Código de cupom inválido.",
    "invalid credentials": "Telefone ou data de nascimento inválidos.",
    unauthorized: "Faça login para continuar.",
    forbidden: "Você não tem permissão para continuar."
  };

  return knownMessages[normalizedMessage] ?? message;
}

function usingDirectApi() {
  return Boolean(DIRECT_API_URL);
}

function getStoredAccessToken() {
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

function setStoredAccessToken(token: string | null) {
  if (!token) {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    return;
  }
  window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
}

function extractHeader(headers: ExecutionHeader[], name: string) {
  return headers.find((header) => header.name.toLowerCase() === name.toLowerCase())?.value ?? null;
}

function extractAccessToken(setCookieHeader: string | null) {
  if (!setCookieHeader) return null;
  const match = /(?:^|,\s*)access_token=([^;,\s]+)/i.exec(setCookieHeader);
  return match?.[1] ?? null;
}

function currentApiLabel() {
  if (usingDirectApi()) return DIRECT_API_URL!;
  return `${APPWRITE_ENDPOINT}/functions/${APPWRITE_FUNCTION_ID}/executions`;
}

function networkErrorMessage() {
  return `Não foi possível conectar na API (${currentApiLabel()}). Verifique a configuração publicada.`;
}

async function requestDirect<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${DIRECT_API_URL}${path}`, {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {})
      },
      ...init
    });
  } catch {
    throw new Error(networkErrorMessage());
  }

  if (!response.ok) {
    let message = "Erro inesperado";
    try {
      const body = await response.json();
      message = body.detail ?? message;
    } catch {
      // no-op
    }
    throw new Error(translateApiMessage(message));
  }

  return response.json() as Promise<T>;
}

async function requestTextDirect(path: string, init?: RequestInit): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${DIRECT_API_URL}${path}`, {
      credentials: "include",
      headers: {
        ...(init?.headers ?? {})
      },
      ...init
    });
  } catch {
    throw new Error(networkErrorMessage());
  }

  if (!response.ok) {
    throw new Error("Erro ao baixar arquivo.");
  }

  return response.text();
}

async function executeViaAppwrite(path: string, init?: RequestInit): Promise<ExecutionResult> {
  const token = getStoredAccessToken();
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = new Headers(init?.headers ?? {});

  if (token) {
    headers.set("cookie", `access_token=${token}`);
  }
  if (init?.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const payload: Record<string, unknown> = {
    async: false,
    path: `/api${path}`,
    method,
    headers: Object.fromEntries(headers.entries())
  };

  if (typeof init?.body === "string") {
    payload.body = init.body;
  }

  let response: Response;
  try {
    response = await fetch(`${APPWRITE_ENDPOINT}/functions/${APPWRITE_FUNCTION_ID}/executions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Appwrite-Project": APPWRITE_PROJECT_ID
      },
      body: JSON.stringify(payload)
    });
  } catch {
    throw new Error(networkErrorMessage());
  }

  if (!response.ok) {
    throw new Error(networkErrorMessage());
  }

  const execution = (await response.json()) as ExecutionResult;
  const newToken = extractAccessToken(extractHeader(execution.responseHeaders, "set-cookie"));
  if (newToken) {
    setStoredAccessToken(newToken);
  }
  if (path === "/auth/logout") {
    setStoredAccessToken(null);
  }
  if (execution.responseStatusCode === 401 && path === "/auth/me") {
    setStoredAccessToken(null);
  }

  return execution;
}

async function requestThroughAppwrite<T>(path: string, init?: RequestInit): Promise<T> {
  if (path === "/auth/me" && !getStoredAccessToken()) {
    return null as T;
  }

  const execution = await executeViaAppwrite(path, init);
  if (execution.responseStatusCode < 200 || execution.responseStatusCode >= 300) {
    let message = "Erro inesperado";
    try {
      const body = JSON.parse(execution.responseBody) as { detail?: string };
      message = body.detail ?? message;
    } catch {
      // no-op
    }
    throw new Error(translateApiMessage(message));
  }

  return JSON.parse(execution.responseBody) as T;
}

async function requestTextThroughAppwrite(path: string, init?: RequestInit): Promise<string> {
  const execution = await executeViaAppwrite(path, init);
  if (execution.responseStatusCode < 200 || execution.responseStatusCode >= 300) {
    throw new Error("Erro ao baixar arquivo.");
  }
  return execution.responseBody;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (usingDirectApi()) {
    return requestDirect<T>(path, init);
  }
  return requestThroughAppwrite<T>(path, init);
}

async function requestText(path: string, init?: RequestInit): Promise<string> {
  if (usingDirectApi()) {
    return requestTextDirect(path, init);
  }
  return requestTextThroughAppwrite(path, init);
}

export const api = {
  baseUrl: currentApiLabel(),
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }),
  getText: (path: string) => requestText(path)
};
