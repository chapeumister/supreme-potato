import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";

import { config } from "./config.js";
import { normalizePhone, signToken, verifyToken, type Role } from "./auth.js";
import { db } from "./db.js";
import { bootstrapData } from "./bootstrap.js";
import {
  computeCustomerSummary,
  createCouponBatchCode,
  createCouponCode,
  redeemFreeCoffee,
  registerPaidCoffee
} from "./loyalty.js";

type UserRow = {
  id: number;
  name: string;
  phone: string;
  birth_date: string;
  role: Role;
  location_id: number | null;
  is_active: number;
};

type AuthRequest = Request & { user?: UserRow };
type CouponBatchRow = {
  id: number;
  batch_code: string;
  quantity: number;
  source_location_id: number | null;
  source_location_name?: string | null;
  created_at: string;
};

type LoginAttemptRecord = {
  count: number;
  windowStart: number;
};

export const app = express();
app.disable("x-powered-by");
app.use(express.json());
app.use(cookieParser());
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  if (config.nodeEnv === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  next();
});
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || config.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS origin not allowed: ${origin}`));
    },
    credentials: true
  })
);

bootstrapData();

const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: config.cookieSecure
};

const loginAttempts = new Map<string, LoginAttemptRecord>();

function clientIp(req: Request) {
  return req.socket.remoteAddress ?? req.ip ?? "unknown";
}

function pruneLoginAttempts(now: number) {
  for (const [ip, attempt] of loginAttempts.entries()) {
    if (now - attempt.windowStart > config.loginRateLimitWindowMs) {
      loginAttempts.delete(ip);
    }
  }
}

function isLoginRateLimited(ip: string) {
  const now = Date.now();
  pruneLoginAttempts(now);
  const attempt = loginAttempts.get(ip);
  if (!attempt) return false;
  return attempt.count >= config.loginRateLimitMaxAttempts && now - attempt.windowStart <= config.loginRateLimitWindowMs;
}

function registerLoginFailure(ip: string) {
  const now = Date.now();
  const current = loginAttempts.get(ip);
  if (!current || now - current.windowStart > config.loginRateLimitWindowMs) {
    loginAttempts.set(ip, { count: 1, windowStart: now });
  } else {
    loginAttempts.set(ip, { count: current.count + 1, windowStart: current.windowStart });
  }
}

function clearLoginFailures(ip: string) {
  loginAttempts.delete(ip);
}

const registerSchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(8),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});

const loginSchema = z.object({
  phone: z.string().min(8),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});

function auth(requiredRoles?: Role[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = resolveSessionUser(req);
    if (!user) return res.status(401).json({ detail: "Not authenticated" });
    if (requiredRoles && !requiredRoles.includes(user.role)) return res.status(403).json({ detail: "Forbidden" });
    req.user = user;
    next();
  };
}

function resolveSessionUser(req: Request) {
  try {
    const token = req.cookies?.access_token as string | undefined;
    if (!token) return null;
    const payload = verifyToken(token);
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(payload.sub) as UserRow | undefined;
    if (!user || user.is_active !== 1) return null;
    return user;
  } catch {
    return null;
  }
}

function logAudit(args: {
  actorUserId?: number | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  locationId?: number | null;
  payload?: unknown;
}) {
  db.prepare(
    "INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, location_id, payload_json) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(
    args.actorUserId ?? null,
    args.action,
    args.entityType,
    args.entityId ?? null,
    args.locationId ?? null,
    args.payload ? JSON.stringify(args.payload) : null
  );
}

function locationExists(locationId: number | null | undefined) {
  if (!locationId) return false;
  return Boolean(db.prepare("SELECT id FROM locations WHERE id = ?").get(locationId));
}

function customerExists(customerUserId: number) {
  return db.prepare("SELECT * FROM users WHERE id = ? AND role = 'customer'").get(customerUserId) as UserRow | undefined;
}

app.get("/", (_req, res) => {
  res.type("text/html");
  return res.send("<!doctype html><html><body><h1>Cafe Cantina API</h1><p>Status: ok</p></body></html>");
});

app.get("/health", (_req, res) => res.json({ status: "ok" }));

app.get("/api/meta/locations", (_req, res) => {
  const rows = db.prepare("SELECT id, name, code FROM locations ORDER BY id").all();
  return res.json(rows);
});

app.post("/api/auth/register", (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ detail: "Invalid payload" });
  const phone = normalizePhone(parsed.data.phone);
  const exists = db.prepare("SELECT id FROM users WHERE phone = ?").get(phone);
  if (exists) return res.status(409).json({ detail: "Phone already registered" });

  const tx = db.transaction(() => {
    const insert = db
      .prepare("INSERT INTO users (name, phone, birth_date, role) VALUES (?, ?, ?, 'customer')")
      .run(parsed.data.name.trim(), phone, parsed.data.birth_date);
    const userId = insert.lastInsertRowid as number;
    db.prepare("INSERT INTO customer_profiles (user_id) VALUES (?)").run(userId);
    return userId;
  });
  const userId = tx();
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow;
  const token = signToken({ sub: user.id, role: user.role });
  res.cookie("access_token", token, sessionCookieOptions);
  return res.json({ id: user.id, name: user.name, phone: user.phone, role: user.role, location_id: user.location_id });
});

app.post("/api/auth/login", (req, res) => {
  const ip = clientIp(req);
  if (isLoginRateLimited(ip)) {
    return res.status(429).json({ detail: "Too many login attempts. Try again in a few minutes." });
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    registerLoginFailure(ip);
    return res.status(400).json({ detail: "Invalid payload" });
  }
  const phone = normalizePhone(parsed.data.phone);
  const user = db.prepare("SELECT * FROM users WHERE phone = ?").get(phone) as UserRow | undefined;
  if (!user || user.birth_date !== parsed.data.birth_date) {
    registerLoginFailure(ip);
    return res.status(401).json({ detail: "Invalid credentials" });
  }
  clearLoginFailures(ip);
  const token = signToken({ sub: user.id, role: user.role });
  res.cookie("access_token", token, sessionCookieOptions);
  return res.json({ id: user.id, name: user.name, phone: user.phone, role: user.role, location_id: user.location_id });
});

app.get("/api/auth/me", (req, res) => {
  const user = resolveSessionUser(req);
  if (!user) return res.json(null);
  return res.json({
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    location_id: user.location_id
  });
});

app.post("/api/auth/logout", (_req, res) => {
  res.clearCookie("access_token");
  return res.json({ ok: true });
});

app.get("/api/customer/summary", auth(["customer"]), (req: AuthRequest, res) => {
  return res.json(computeCustomerSummary(req.user!.id));
});

app.post("/api/customer/redeem-coupon", auth(["customer"]), (req: AuthRequest, res) => {
  const code = String(req.body?.code ?? "").trim().toUpperCase();
  if (!code) return res.status(400).json({ detail: "Code required" });
  const coupon = db.prepare("SELECT * FROM qr_coupons WHERE public_code = ?").get(code) as
    | { id: number; status: "available" | "redeemed" | "canceled"; source_location_id: number | null }
    | undefined;
  if (!coupon) return res.status(404).json({ detail: "Coupon not found" });
  if (coupon.status !== "available") return res.status(400).json({ detail: "Coupon already used or canceled" });

  db.transaction(() => {
    db.prepare(
      "UPDATE qr_coupons SET status='redeemed', redeemed_by_user_id=?, redeemed_at=datetime('now') WHERE id=?"
    ).run(req.user!.id, coupon.id);
    registerPaidCoffee({
      customerUserId: req.user!.id,
      locationId: coupon.source_location_id,
      origin: "customer_coupon_scan",
      transactionType: "coupon_redeem",
      qrCouponId: coupon.id
    });
  })();
  return res.json({ ok: true, message: "+1 cafe registrado" });
});

app.get("/api/customer/history", auth(["customer"]), (req: AuthRequest, res) => {
  const transactions = db
    .prepare("SELECT * FROM coffee_transactions WHERE customer_user_id = ? ORDER BY created_at DESC LIMIT 120")
    .all(req.user!.id);
  const coupons = db
    .prepare("SELECT * FROM qr_coupons WHERE redeemed_by_user_id = ? ORDER BY redeemed_at DESC LIMIT 120")
    .all(req.user!.id);
  return res.json({ transactions, coupons });
});

function resolveCustomer(reqBody: any): UserRow | null {
  const byId = Number(reqBody?.customer_user_id);
  if (Number.isFinite(byId) && byId > 0) {
    return db.prepare("SELECT * FROM users WHERE id = ? AND role = 'customer'").get(byId) as UserRow | null;
  }
  const phone = normalizePhone(String(reqBody?.phone ?? ""));
  if (phone) {
    return db.prepare("SELECT * FROM users WHERE phone = ? AND role = 'customer'").get(phone) as UserRow | null;
  }
  return null;
}

app.get("/api/attendant/customer/:phone", auth(["attendant", "admin"]), (req, res) => {
  const phone = normalizePhone(String(req.params.phone ?? ""));
  const customer = db.prepare("SELECT * FROM users WHERE phone = ? AND role = 'customer'").get(phone) as
    | UserRow
    | undefined;
  if (!customer) return res.status(404).json({ detail: "Customer not found" });
  return res.json(computeCustomerSummary(customer.id));
});

app.post("/api/attendant/redeem-free", auth(["attendant", "admin"]), (req: AuthRequest, res) => {
  const customer = resolveCustomer(req.body);
  if (!customer) return res.status(404).json({ detail: "Customer not found" });
  const qty = Math.max(1, Number(req.body?.quantity ?? 1));
  if (req.body?.phone && !req.body?.birth_date) {
    return res.status(400).json({ detail: "Birth date is required for phone lookup redemptions" });
  }
  if (req.body?.birth_date && customer.birth_date !== String(req.body.birth_date)) {
    return res.status(401).json({ detail: "Birth date mismatch" });
  }
  try {
    const summary = redeemFreeCoffee({
      customerUserId: customer.id,
      quantity: qty,
      locationId: Number(req.body?.location_id ?? req.user!.location_id ?? 1),
      performedByUserId: req.user!.id,
      origin: "attendant_phone_lookup"
    });
    return res.json(summary);
  } catch (err) {
    return res.status(400).json({ detail: (err as Error).message });
  }
});

app.get("/api/admin/dashboard", auth(["admin"]), (_req, res) => {
  const customersTotal = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role='customer'").get() as { c: number }).c;
  const coffeesPaidTotal = (db
    .prepare(
      "SELECT COALESCE(SUM(quantity), 0) as c FROM coffee_transactions WHERE transaction_type IN ('coffee_purchase','coupon_redeem','admin_adjustment')"
    )
    .get() as { c: number }).c;
  const freeRedeemsTotal = (db
    .prepare("SELECT COALESCE(SUM(quantity), 0) as c FROM coffee_transactions WHERE transaction_type='free_redeem'")
    .get() as { c: number }).c;
  const couponsTotal = (db.prepare("SELECT COUNT(*) as c FROM qr_coupons").get() as { c: number }).c;
  const couponsUsedTotal = (db
    .prepare("SELECT COUNT(*) as c FROM qr_coupons WHERE status='redeemed'")
    .get() as { c: number }).c;
  const couponBatchesTotal = (db.prepare("SELECT COUNT(*) as c FROM coupon_batches").get() as { c: number }).c;
  const activeCampaign = db
    .prepare("SELECT id, name FROM campaigns WHERE is_active = 1 ORDER BY id DESC LIMIT 1")
    .get();
  return res.json({
    customers_total: customersTotal,
    coffees_paid_total: coffeesPaidTotal,
    free_redeems_total: freeRedeemsTotal,
    coupons_total: couponsTotal,
    coupons_used_total: couponsUsedTotal,
    coupon_batches_total: couponBatchesTotal,
    active_campaign: activeCampaign ?? null
  });
});

app.post("/api/admin/campaigns", auth(["admin"]), (req: AuthRequest, res) => {
  const name = String(req.body?.name ?? "").trim();
  const startsAt = String(req.body?.starts_at ?? "");
  if (!name || !startsAt) return res.status(400).json({ detail: "Invalid payload" });
  const insert = db
    .prepare("INSERT INTO campaigns (name, starts_at, ends_at, created_by_user_id, is_active) VALUES (?, ?, ?, ?, 0)")
    .run(name, startsAt, req.body?.ends_at ?? null, req.user!.id);
  logAudit({ actorUserId: req.user!.id, action: "create_campaign", entityType: "campaign", entityId: insert.lastInsertRowid as number });
  return res.json({ id: insert.lastInsertRowid, name });
});

app.post("/api/admin/campaigns/:id/activate", auth(["admin"]), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const exists = db.prepare("SELECT id FROM campaigns WHERE id = ?").get(id) as { id: number } | undefined;
  if (!exists) return res.status(404).json({ detail: "Campaign not found" });
  db.transaction(() => {
    db.prepare("UPDATE campaigns SET is_active = 0").run();
    db.prepare("UPDATE campaigns SET is_active = 1 WHERE id = ?").run(id);
    logAudit({ actorUserId: req.user!.id, action: "activate_campaign", entityType: "campaign", entityId: id });
  })();
  return res.json({ ok: true });
});

app.post("/api/admin/campaigns/:id/deactivate", auth(["admin"]), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare("UPDATE campaigns SET is_active = 0 WHERE id = ?").run(id);
  logAudit({ actorUserId: req.user!.id, action: "deactivate_campaign", entityType: "campaign", entityId: id });
  return res.json({ ok: true });
});

app.post("/api/admin/coupons/batch", auth(["admin"]), (req: AuthRequest, res) => {
  const qty = Number(req.body?.quantity);
  if (![100, 500, 1000].includes(qty)) return res.status(400).json({ detail: "Quantity must be 100, 500, or 1000" });
  const sourceLocationId = Number(req.body?.source_location_id ?? req.user!.location_id ?? 1);
  if (!locationExists(sourceLocationId)) return res.status(400).json({ detail: "Invalid source location" });
  const batchCode = createCouponBatchCode();
  let batchId = 0;
  db.transaction(() => {
    const batchInsert = db
      .prepare(
        "INSERT INTO coupon_batches (batch_code, quantity, source_location_id, generated_by_user_id) VALUES (?, ?, ?, ?)"
      )
      .run(batchCode, qty, sourceLocationId, req.user!.id);
    batchId = batchInsert.lastInsertRowid as number;
    for (let i = 0; i < qty; i += 1) {
      const code = createCouponCode();
      db.prepare(
        "INSERT INTO qr_coupons (public_code, status, source_location_id, generated_by_user_id, batch_id) VALUES (?, 'available', ?, ?, ?)"
      ).run(code, sourceLocationId, req.user!.id, batchId);
    }
    logAudit({
      actorUserId: req.user!.id,
      action: "create_coupon_batch",
      entityType: "coupon_batch",
      entityId: batchId,
      payload: { quantity: qty, source_location_id: sourceLocationId, batch_code: batchCode }
    });
  })();
  return res.json({
    batch_id: batchId,
    batch_code: batchCode,
    count: qty,
    print_path: `/admin/batches/${batchId}/print`
  });
});

app.get("/api/admin/coupons/export", auth(["admin"]), (_req, res) => {
  const rows = db
    .prepare("SELECT public_code, status, created_at, source_location_id, batch_id FROM qr_coupons ORDER BY created_at DESC")
    .all() as Array<Record<string, string>>;
  const csv = ["public_code,status,created_at,source_location_id,batch_id"]
    .concat(rows.map((r) => `${r.public_code},${r.status},${r.created_at},${r.source_location_id ?? ""},${r.batch_id ?? ""}`))
    .join("\n");
  res.setHeader("Content-Type", "text/csv");
  return res.send(csv);
});

app.get("/api/admin/coupon-batches", auth(["admin"]), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT cb.id, cb.batch_code, cb.quantity, cb.created_at, cb.source_location_id,
              l.name as source_location_name,
              COALESCE(SUM(CASE WHEN qc.status = 'available' THEN 1 ELSE 0 END), 0) as available_count,
              COALESCE(SUM(CASE WHEN qc.status = 'redeemed' THEN 1 ELSE 0 END), 0) as redeemed_count,
              COALESCE(SUM(CASE WHEN qc.status = 'canceled' THEN 1 ELSE 0 END), 0) as canceled_count
       FROM coupon_batches cb
       LEFT JOIN locations l ON l.id = cb.source_location_id
       LEFT JOIN qr_coupons qc ON qc.batch_id = cb.id
       GROUP BY cb.id
       ORDER BY cb.created_at DESC
       LIMIT 30`
    )
    .all();
  return res.json(rows);
});

app.get("/api/admin/coupon-batches/:id", auth(["admin"]), (req, res) => {
  const id = Number(req.params.id);
  const batch = db
    .prepare(
      `SELECT cb.id, cb.batch_code, cb.quantity, cb.created_at, cb.source_location_id, l.name as source_location_name
       FROM coupon_batches cb
       LEFT JOIN locations l ON l.id = cb.source_location_id
       WHERE cb.id = ?`
    )
    .get(id) as CouponBatchRow | undefined;
  if (!batch) return res.status(404).json({ detail: "Coupon batch not found" });
  const coupons = db
    .prepare(
      `SELECT id, public_code, status, created_at, redeemed_at
       FROM qr_coupons
       WHERE batch_id = ?
       ORDER BY id ASC`
    )
    .all(id);
  return res.json({ ...batch, coupons });
});

app.get("/api/admin/coupon-batches/:id/export", auth(["admin"]), (req, res) => {
  const id = Number(req.params.id);
  const batch = db.prepare("SELECT batch_code FROM coupon_batches WHERE id = ?").get(id) as { batch_code: string } | undefined;
  if (!batch) return res.status(404).json({ detail: "Coupon batch not found" });
  const rows = db
    .prepare("SELECT public_code, status, created_at, redeemed_at FROM qr_coupons WHERE batch_id = ? ORDER BY id ASC")
    .all(id) as Array<Record<string, string>>;
  const csv = ["public_code,status,created_at,redeemed_at"]
    .concat(rows.map((row) => `${row.public_code},${row.status},${row.created_at},${row.redeemed_at ?? ""}`))
    .join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename=\"${batch.batch_code}.csv\"`);
  return res.send(csv);
});

app.post("/api/admin/coupons/:id/cancel", auth(["admin"]), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const coupon = db.prepare("SELECT * FROM qr_coupons WHERE id = ?").get(id) as { status: string } | undefined;
  if (!coupon) return res.status(404).json({ detail: "Coupon not found" });
  if (coupon.status !== "available") return res.status(400).json({ detail: "Coupon cannot be canceled" });
  db.prepare(
    "UPDATE qr_coupons SET status='canceled', canceled_by_user_id=?, canceled_at=datetime('now') WHERE id=?"
  ).run(req.user!.id, id);
  logAudit({ actorUserId: req.user!.id, action: "cancel_coupon", entityType: "qrcoupon", entityId: id });
  return res.json({ ok: true });
});

app.post("/api/admin/adjustments", auth(["admin"]), (req: AuthRequest, res) => {
  const customerUserId = Number(req.body?.customer_user_id);
  const qty = Number(req.body?.quantity ?? 1);
  if (!Number.isFinite(customerUserId) || customerUserId <= 0 || qty <= 0) {
    return res.status(400).json({ detail: "Invalid payload" });
  }
  if (!customerExists(customerUserId)) {
    return res.status(404).json({ detail: "Customer not found" });
  }
  const summary = registerPaidCoffee({
    customerUserId,
    locationId: Number(req.body?.location_id ?? req.user!.location_id ?? 1),
    performedByUserId: req.user!.id,
    origin: "admin_manual",
    transactionType: "admin_adjustment",
    quantity: qty
  });
  logAudit({
    actorUserId: req.user!.id,
    action: "manual_adjustment",
    entityType: "customer_profile",
    entityId: customerUserId,
    locationId: Number(req.body?.location_id ?? req.user!.location_id ?? 1),
    payload: req.body
  });
  return res.json(summary);
});

app.get("/api/admin/reports/by-location", auth(["admin"]), (_req, res) => {
  const locations = db.prepare("SELECT id, name FROM locations ORDER BY id").all() as Array<{ id: number; name: string }>;
  const rows = locations.map((location) => {
    const coffeesPaid = (db
      .prepare(
        "SELECT COALESCE(SUM(quantity), 0) as c FROM coffee_transactions WHERE location_id = ? AND transaction_type IN ('coffee_purchase','coupon_redeem','admin_adjustment')"
      )
      .get(location.id) as { c: number }).c;
    const freeRedeems = (db
      .prepare(
        "SELECT COALESCE(SUM(quantity), 0) as c FROM coffee_transactions WHERE location_id = ? AND transaction_type='free_redeem'"
      )
      .get(location.id) as { c: number }).c;
    return {
      location_id: location.id,
      location_name: location.name,
      coffees_paid_total: coffeesPaid,
      free_redeems_total: freeRedeems
    };
  });
  return res.json(rows);
});

app.get("/api/admin/reports/campaigns", auth(["admin"]), (_req, res) => {
  const campaigns = db.prepare("SELECT id, name, is_active FROM campaigns ORDER BY id DESC").all() as Array<{
    id: number;
    name: string;
    is_active: number;
  }>;
  return res.json(
    campaigns.map((c) => ({
      campaign_id: c.id,
      name: c.name,
      is_active: c.is_active === 1,
      tickets_total: (db.prepare("SELECT COUNT(*) as c FROM campaign_tickets WHERE campaign_id = ?").get(c.id) as { c: number }).c
    }))
  );
});

app.get("/api/admin/coupons", auth(["admin"]), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT qc.id, qc.public_code, qc.status, qc.created_at, qc.redeemed_at, qc.source_location_id,
              l.name as source_location_name, u.name as redeemed_by_name, cb.batch_code
       FROM qr_coupons qc
       LEFT JOIN locations l ON l.id = qc.source_location_id
       LEFT JOIN users u ON u.id = qc.redeemed_by_user_id
       LEFT JOIN coupon_batches cb ON cb.id = qc.batch_id
       ORDER BY qc.created_at DESC
       LIMIT 150`
    )
    .all();
  return res.json(rows);
});

app.get("/api/admin/customers", auth(["admin"]), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.phone, u.created_at, COALESCE(cp.coffees_paid_total,0) as coffees_paid_total
       FROM users u
       LEFT JOIN customer_profiles cp ON cp.user_id = u.id
       WHERE u.role = 'customer'
       ORDER BY u.created_at DESC`
    )
    .all();
  return res.json(rows);
});

app.get("/api/admin/audit", auth(["admin"]), (_req, res) => {
  const rows = db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 250").all();
  return res.json(rows);
});

if (!process.env.APPWRITE_FUNCTION_ID) {
  app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`Cafe Cantina API (TS) on http://localhost:${config.port}`);
  });
}
