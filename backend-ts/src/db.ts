import Database from "better-sqlite3";
import { config } from "./config.js";

export const db = new Database(config.dbPath);
db.pragma("journal_mode = WAL");

function hasColumn(table: string, column: string) {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((row) => row.name === column);
}

export function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      birth_date TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer','attendant','admin')),
      location_id INTEGER,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS customer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      coffees_paid_total INTEGER NOT NULL DEFAULT 0,
      free_coffees_redeemed_total INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      starts_at TEXT NOT NULL,
      ends_at TEXT,
      created_by_user_id INTEGER
    );

    CREATE TABLE IF NOT EXISTS coupon_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_code TEXT NOT NULL UNIQUE,
      quantity INTEGER NOT NULL,
      source_location_id INTEGER,
      generated_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS qr_coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('available','redeemed','canceled')) DEFAULT 'available',
      source_location_id INTEGER,
      generated_by_user_id INTEGER,
      redeemed_by_user_id INTEGER,
      redeemed_at TEXT,
      canceled_by_user_id INTEGER,
      canceled_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS coffee_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_user_id INTEGER NOT NULL,
      location_id INTEGER,
      performed_by_user_id INTEGER,
      transaction_type TEXT NOT NULL CHECK(transaction_type IN ('coffee_purchase','coupon_redeem','free_redeem','admin_adjustment')),
      origin TEXT NOT NULL CHECK(origin IN ('attendant_scan_qr','attendant_phone_lookup','customer_coupon_scan','admin_manual')),
      quantity INTEGER NOT NULL,
      qr_coupon_id INTEGER,
      campaign_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reward_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_user_id INTEGER NOT NULL,
      location_id INTEGER,
      performed_by_user_id INTEGER,
      quantity INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS campaign_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL,
      customer_user_id INTEGER NOT NULL,
      source_transaction_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      location_id INTEGER,
      payload_json TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  if (!hasColumn("qr_coupons", "batch_id")) {
    db.exec("ALTER TABLE qr_coupons ADD COLUMN batch_id INTEGER");
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
    CREATE INDEX IF NOT EXISTS idx_qr_coupons_public_code ON qr_coupons(public_code);
    CREATE INDEX IF NOT EXISTS idx_qr_coupons_status ON qr_coupons(status);
    CREATE INDEX IF NOT EXISTS idx_qr_coupons_batch_id ON qr_coupons(batch_id);
    CREATE INDEX IF NOT EXISTS idx_coupon_batches_created_at ON coupon_batches(created_at);
    CREATE INDEX IF NOT EXISTS idx_coffee_transactions_customer ON coffee_transactions(customer_user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
  `);
}
