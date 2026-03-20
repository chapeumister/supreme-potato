import { customAlphabet } from "nanoid";
import { db } from "./db.js";

const nano = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 10);
const batchNano = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 8);

export function freeGenerated(coffeesPaidTotal: number) {
  return Math.floor(coffeesPaidTotal / 10);
}

export function pointsToNext(coffeesPaidTotal: number) {
  return coffeesPaidTotal % 10;
}

export function freeAvailable(coffeesPaidTotal: number, freeRedeemedTotal: number) {
  return Math.max(0, freeGenerated(coffeesPaidTotal) - freeRedeemedTotal);
}

export function getActiveCampaign() {
  return db
    .prepare(
      `SELECT * FROM campaigns
       WHERE is_active = 1
       AND starts_at <= datetime('now')
       AND (ends_at IS NULL OR ends_at >= datetime('now'))
       LIMIT 1`
    )
    .get() as { id: number } | undefined;
}

export function ensureCustomerProfile(userId: number) {
  const row = db.prepare("SELECT * FROM customer_profiles WHERE user_id = ?").get(userId) as
    | { user_id: number; coffees_paid_total: number; free_coffees_redeemed_total: number }
    | undefined;
  if (row) return row;
  db.prepare("INSERT INTO customer_profiles (user_id) VALUES (?)").run(userId);
  return db
    .prepare("SELECT * FROM customer_profiles WHERE user_id = ?")
    .get(userId) as { user_id: number; coffees_paid_total: number; free_coffees_redeemed_total: number };
}

export function computeCustomerSummary(customerUserId: number) {
  const user = db.prepare("SELECT id, name, phone FROM users WHERE id = ?").get(customerUserId) as
    | { id: number; name: string; phone: string }
    | undefined;
  if (!user) throw new Error("Customer not found");
  const profile = ensureCustomerProfile(customerUserId);
  const activeCampaign = getActiveCampaign();
  const tickets =
    activeCampaign?.id != null
      ? ((db
          .prepare("SELECT COUNT(*) as c FROM campaign_tickets WHERE campaign_id = ? AND customer_user_id = ?")
          .get(activeCampaign.id, customerUserId) as { c: number }).c ?? 0)
      : 0;
  return {
    customer_user_id: user.id,
    name: user.name,
    phone: user.phone,
    coffees_paid_total: profile.coffees_paid_total,
    points_towards_next: pointsToNext(profile.coffees_paid_total),
    free_coffees_generated_total: freeGenerated(profile.coffees_paid_total),
    free_coffees_redeemed_total: profile.free_coffees_redeemed_total,
    free_coffees_available: freeAvailable(profile.coffees_paid_total, profile.free_coffees_redeemed_total),
    active_campaign_tickets: tickets
  };
}

export function createCouponCode() {
  return `CCP-${nano()}`;
}

export function createCouponBatchCode() {
  return `LOTE-${batchNano()}`;
}

export function registerPaidCoffee(args: {
  customerUserId: number;
  locationId?: number | null;
  performedByUserId?: number | null;
  origin: "attendant_scan_qr" | "attendant_phone_lookup" | "customer_coupon_scan" | "admin_manual";
  transactionType?: "coffee_purchase" | "coupon_redeem" | "admin_adjustment";
  quantity?: number;
  qrCouponId?: number | null;
}) {
  const quantity = args.quantity ?? 1;
  const profile = ensureCustomerProfile(args.customerUserId);
  const activeCampaign = getActiveCampaign();
  const campaignId = activeCampaign?.id ?? null;

  let coffeesBeforeCampaign = 0;
  if (campaignId) {
    const row = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) as c FROM coffee_transactions
         WHERE customer_user_id = ? AND campaign_id = ? AND transaction_type IN ('coffee_purchase','coupon_redeem','admin_adjustment')`
      )
      .get(args.customerUserId, campaignId) as { c: number };
    coffeesBeforeCampaign = row.c;
  }

  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE customer_profiles SET coffees_paid_total = coffees_paid_total + ?, updated_at = datetime('now') WHERE user_id = ?"
    ).run(quantity, args.customerUserId);

    const insertTx = db
      .prepare(
        `INSERT INTO coffee_transactions
          (customer_user_id, location_id, performed_by_user_id, transaction_type, origin, quantity, qr_coupon_id, campaign_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        args.customerUserId,
        args.locationId ?? null,
        args.performedByUserId ?? null,
        args.transactionType ?? "coffee_purchase",
        args.origin,
        quantity,
        args.qrCouponId ?? null,
        campaignId
      );

    if (campaignId) {
      const ticketsToCreate =
        Math.floor((coffeesBeforeCampaign + quantity) / 10) - Math.floor(coffeesBeforeCampaign / 10);
      for (let i = 0; i < ticketsToCreate; i += 1) {
        db.prepare(
          "INSERT INTO campaign_tickets (campaign_id, customer_user_id, source_transaction_id) VALUES (?, ?, ?)"
        ).run(campaignId, args.customerUserId, insertTx.lastInsertRowid as number);
      }
    }
  });
  tx();
  return computeCustomerSummary(args.customerUserId);
}

export function redeemFreeCoffee(args: {
  customerUserId: number;
  quantity: number;
  locationId?: number | null;
  performedByUserId?: number | null;
  origin: "attendant_scan_qr" | "attendant_phone_lookup" | "admin_manual";
}) {
  const profile = ensureCustomerProfile(args.customerUserId);
  const available = freeAvailable(profile.coffees_paid_total, profile.free_coffees_redeemed_total);
  if (available < args.quantity) throw new Error("Not enough free coffees");

  db.transaction(() => {
    db.prepare(
      "UPDATE customer_profiles SET free_coffees_redeemed_total = free_coffees_redeemed_total + ?, updated_at = datetime('now') WHERE user_id = ?"
    ).run(args.quantity, args.customerUserId);
    db.prepare(
      "INSERT INTO reward_redemptions (customer_user_id, location_id, performed_by_user_id, quantity) VALUES (?, ?, ?, ?)"
    ).run(args.customerUserId, args.locationId ?? null, args.performedByUserId ?? null, args.quantity);
    db.prepare(
      "INSERT INTO coffee_transactions (customer_user_id, location_id, performed_by_user_id, transaction_type, origin, quantity) VALUES (?, ?, ?, 'free_redeem', ?, ?)"
    ).run(args.customerUserId, args.locationId ?? null, args.performedByUserId ?? null, args.origin, args.quantity);
  })();
  return computeCustomerSummary(args.customerUserId);
}
