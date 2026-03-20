import { db, migrate } from "./db.js";
import { registerPaidCoffee } from "./loyalty.js";

function ensureBaseData() {
  db.transaction(() => {
    const locations = [
      { name: "Cantina URI Centro", code: "URI-CENTRO" },
      { name: "Cantina URI Campus", code: "URI-CAMPUS" },
      { name: "Cantina URI Escola", code: "URI-ESCOLA" }
    ];

    for (const location of locations) {
      db.prepare("INSERT OR IGNORE INTO locations (name, code) VALUES (?, ?)").run(location.name, location.code);
    }

    const primaryLocation = db.prepare("SELECT id FROM locations WHERE code = 'URI-CENTRO'").get() as { id: number };

    db.prepare(
      "INSERT OR IGNORE INTO users (name, phone, birth_date, role, location_id) VALUES ('Admin Cafe Cantina','55999999901','1990-01-01','admin',?)"
    ).run(primaryLocation.id);
    db.prepare(
      "INSERT OR IGNORE INTO users (name, phone, birth_date, role, location_id) VALUES ('Atendente Principal','55999999902','1998-05-10','attendant',?)"
    ).run(primaryLocation.id);
    db.prepare(
      "INSERT OR IGNORE INTO users (name, phone, birth_date, role) VALUES ('Cliente Demo','55999999903','2006-08-22','customer')"
    ).run();

    const customer = db.prepare("SELECT id FROM users WHERE phone = '55999999903'").get() as { id: number };
    db.prepare("INSERT OR IGNORE INTO customer_profiles (user_id) VALUES (?)").run(customer.id);

    const transactionCount = (db
      .prepare("SELECT COUNT(*) as c FROM coffee_transactions WHERE customer_user_id = ?")
      .get(customer.id) as { c: number }).c;

    if (transactionCount === 0) {
      for (let i = 0; i < 7; i += 1) {
        registerPaidCoffee({
          customerUserId: customer.id,
          locationId: primaryLocation.id,
          origin: "attendant_phone_lookup"
        });
      }
    }

    db.prepare(
      "INSERT OR IGNORE INTO campaigns (name, is_active, starts_at, ends_at, created_by_user_id) VALUES ('Volta as Aulas 2026',1,datetime('now','-1 day'),datetime('now','+30 day'),(SELECT id FROM users WHERE phone='55999999901'))"
    ).run();
  })();
}

export function bootstrapData() {
  migrate();
  ensureBaseData();
}
