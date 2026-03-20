import jwt from "jsonwebtoken";
import { config } from "./config.js";

export type Role = "customer" | "attendant" | "admin";

export interface SessionPayload {
  sub: number;
  role: Role;
}

export function signToken(payload: SessionPayload) {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: "30d" });
}

export function verifyToken(token: string) {
  const decoded = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload | string;
  if (typeof decoded === "string") throw new Error("Invalid token payload");
  if (typeof decoded.sub !== "number" || !decoded.role) throw new Error("Invalid token payload");
  return { sub: decoded.sub, role: decoded.role as Role };
}

export function normalizePhone(phone: string) {
  return phone.replace(/\D+/g, "");
}
