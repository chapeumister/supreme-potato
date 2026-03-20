import dotenv from "dotenv";

dotenv.config();

const defaultCorsOrigins = ["http://localhost:5173", "http://127.0.0.1:5173", "http://[::1]:5173"];
const configuredCorsOrigins = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const nodeEnv = process.env.NODE_ENV ?? "development";

function parseBooleanEnv(name: string, value: string | undefined) {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  throw new Error(`${name} must be true/false`);
}

function parsePositiveIntEnv(name: string, value: string | undefined, fallback: number) {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

const cookieSecureOverride = parseBooleanEnv("COOKIE_SECURE", process.env.COOKIE_SECURE);
const loginRateLimitWindowMs = parsePositiveIntEnv("LOGIN_RATE_LIMIT_WINDOW_MS", process.env.LOGIN_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000);
const loginRateLimitMaxAttempts = parsePositiveIntEnv("LOGIN_RATE_LIMIT_MAX_ATTEMPTS", process.env.LOGIN_RATE_LIMIT_MAX_ATTEMPTS, 10);

export const config = {
  nodeEnv,
  port: Number(process.env.PORT ?? 8000),
  jwtSecret: process.env.JWT_SECRET ?? "change-this-in-production",
  dbPath: process.env.DB_PATH ?? "./cafe_cantina.sqlite",
  corsOrigins: configuredCorsOrigins.length > 0 ? configuredCorsOrigins : defaultCorsOrigins,
  cookieSecure: cookieSecureOverride ?? nodeEnv === "production",
  loginRateLimitWindowMs,
  loginRateLimitMaxAttempts
};

if (config.nodeEnv === "production" && config.jwtSecret === "change-this-in-production") {
  throw new Error("JWT_SECRET must be set in production");
}
