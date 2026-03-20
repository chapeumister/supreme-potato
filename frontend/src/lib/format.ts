export function formatDateTime(value: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString("pt-BR");
}

export function formatPhone(value: string) {
  const digits = value.replace(/\D+/g, "");
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return value;
}

export function transactionLabel(type: string) {
  const map: Record<string, string> = {
    coffee_purchase: "Café pago",
    coupon_redeem: "Cupom QR avulso",
    free_redeem: "Café grátis resgatado",
    admin_adjustment: "Ajuste manual"
  };
  return map[type] ?? type;
}

export function transactionOriginLabel(origin: string) {
  const map: Record<string, string> = {
    customer_coupon_scan: "Resgate pelo celular",
    attendant_phone_lookup: "Lançamento operacional",
    admin_adjustment: "Ajuste do admin",
    attendant_free_redeem: "Resgate no balcão"
  };
  return map[origin] ?? origin;
}
