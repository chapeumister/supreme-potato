export type Role = "customer" | "attendant" | "admin";

export interface SessionUser {
  id: number;
  name: string;
  phone: string;
  role: Role;
  location_id: number | null;
}

export interface CustomerSummary {
  customer_user_id: number;
  name: string;
  phone: string;
  coffees_paid_total: number;
  points_towards_next: number;
  free_coffees_generated_total: number;
  free_coffees_redeemed_total: number;
  free_coffees_available: number;
  active_campaign_tickets: number;
}

export interface CustomerTransaction {
  id: number;
  transaction_type: string;
  origin: string;
  quantity: number;
  created_at: string;
}

export interface RedeemedCoupon {
  id: number;
  public_code: string;
  redeemed_at: string | null;
}

export interface CustomerHistoryResponse {
  transactions: CustomerTransaction[];
  coupons: RedeemedCoupon[];
}

export interface Dashboard {
  customers_total: number;
  coffees_paid_total: number;
  free_redeems_total: number;
  coupons_total: number;
  coupons_used_total: number;
  coupon_batches_total: number;
  active_campaign: { id: number; name: string } | null;
}

export interface LocationRecord {
  id: number;
  name: string;
  code: string;
}

export interface LocationReport {
  location_id: number;
  location_name: string;
  coffees_paid_total: number;
  free_redeems_total: number;
}

export interface CampaignReport {
  campaign_id: number;
  name: string;
  is_active: boolean;
  tickets_total: number;
}

export interface AdminCustomerRow {
  id: number;
  name: string;
  phone: string;
  created_at: string;
  coffees_paid_total: number;
}

export interface AuditRow {
  id: number;
  actor_user_id: number | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  location_id: number | null;
  payload_json: string | null;
  created_at: string;
}

export interface AdminCouponRow {
  id: number;
  public_code: string;
  status: "available" | "redeemed" | "canceled";
  created_at: string;
  redeemed_at: string | null;
  source_location_id: number | null;
  source_location_name: string | null;
  redeemed_by_name: string | null;
  batch_code: string | null;
}

export interface CouponBatchSummary {
  id: number;
  batch_code: string;
  quantity: number;
  created_at: string;
  source_location_id: number | null;
  source_location_name: string | null;
  available_count: number;
  redeemed_count: number;
  canceled_count: number;
}

export interface CouponBatchDetail {
  id: number;
  batch_code: string;
  quantity: number;
  created_at: string;
  source_location_id: number | null;
  source_location_name: string | null;
  coupons: Array<{
    id: number;
    public_code: string;
    status: "available" | "redeemed" | "canceled";
    created_at: string;
    redeemed_at: string | null;
  }>;
}
