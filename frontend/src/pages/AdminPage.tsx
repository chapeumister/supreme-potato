import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button, Card, MetricCard, Shell, TopBar } from "../components/ui";
import { api } from "../lib/api";
import { formatDateTime, formatPhone } from "../lib/format";
import type { AdminCouponRow, AdminCustomerRow, AuditRow, CouponBatchSummary, Dashboard, LocationRecord, SessionUser } from "../lib/types";

export function AdminPage({ user, onLogout }: { user: SessionUser; onLogout: () => Promise<void> }) {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [coupons, setCoupons] = useState<AdminCouponRow[]>([]);
  const [batches, setBatches] = useState<CouponBatchSummary[]>([]);

  const [couponQty, setCouponQty] = useState(100);
  const [couponLocationId, setCouponLocationId] = useState<number | "">(user.location_id ?? "");
  const [campaignName, setCampaignName] = useState("");
  const [activateCampaignId, setActivateCampaignId] = useState("");
  const [cancelCouponId, setCancelCouponId] = useState("");
  const [adjustCustomerId, setAdjustCustomerId] = useState("");
  const [adjustQty, setAdjustQty] = useState(1);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const recentBatches = batches.slice(0, 6);
  const recentCoupons = coupons.slice(0, 20);
  const recentAudit = audit.slice(0, 10);

  function couponStatusTone(status: AdminCouponRow["status"]) {
    if (status === "redeemed") return "badge-success";
    if (status === "canceled") return "badge-accent";
    return "badge-outline";
  }

  async function load() {
    const [dash, customerRows, auditRows, couponRows, locationRows, batchRows] = await Promise.all([
      api.get<Dashboard>("/admin/dashboard"),
      api.get<AdminCustomerRow[]>("/admin/customers"),
      api.get<AuditRow[]>("/admin/audit"),
      api.get<AdminCouponRow[]>("/admin/coupons"),
      api.get<LocationRecord[]>("/meta/locations"),
      api.get<CouponBatchSummary[]>("/admin/coupon-batches")
    ]);
    setDashboard(dash);
    setCustomers(customerRows);
    setAudit(auditRows);
    setCoupons(couponRows);
    setLocations(locationRows);
    setBatches(batchRows);
  }

  useEffect(() => {
    load();
  }, []);

  async function generateCoupons(event: FormEvent) {
    event.preventDefault();
    setError("");
    const res = await api.post<{ batch_id: number; batch_code: string; count: number; print_path: string }>("/admin/coupons/batch", {
      quantity: couponQty,
      source_location_id: couponLocationId || undefined
    });
    setMessage(`${res.count} cupons gerados no lote ${res.batch_code}.`);
    await load();
    window.open(res.print_path, "_blank", "noopener,noreferrer");
  }

  async function exportCoupons() {
    const csv = await api.getText("/admin/coupons/export");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cafe-cantina-cupons.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function exportBatch(batch: CouponBatchSummary) {
    const csv = await api.getText(`/admin/coupon-batches/${batch.id}/export`);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${batch.batch_code}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function createCampaign(event: FormEvent) {
    event.preventDefault();
    setError("");
    await api.post("/admin/campaigns", { name: campaignName, starts_at: new Date().toISOString() });
    setCampaignName("");
    setMessage("Campanha criada.");
    await load();
  }

  async function activateCampaign(event: FormEvent) {
    event.preventDefault();
    setError("");
    await api.post(`/admin/campaigns/${activateCampaignId}/activate`);
    setActivateCampaignId("");
    setMessage("Campanha ativada.");
    await load();
  }

  async function cancelCoupon(event: FormEvent) {
    event.preventDefault();
    setError("");
    await api.post(`/admin/coupons/${cancelCouponId}/cancel`);
    setCancelCouponId("");
    setMessage("Cupom cancelado.");
    await load();
  }

  async function manualAdjustment(event: FormEvent) {
    event.preventDefault();
    setError("");
    await api.post("/admin/adjustments", {
      customer_user_id: Number(adjustCustomerId),
      quantity: Number(adjustQty)
    });
    setAdjustCustomerId("");
    setAdjustQty(1);
    setMessage("Ajuste manual aplicado.");
    await load();
  }

  return (
    <Shell>
      <TopBar
        title="Painel admin"
        subtitle="Gerencie cupons, campanhas, ajustes e visibilidade operacional em uma leitura unica."
        meta={
          <div className="topbar-meta-grid">
            <div className="topbar-stat">
              <span>Campanha ativa</span>
              <strong>{dashboard?.active_campaign?.name ?? "Sem campanha ativa"}</strong>
            </div>
            <div className="topbar-stat">
              <span>Lotes gerados</span>
              <strong>{dashboard?.coupon_batches_total ?? 0}</strong>
            </div>
            <div className="topbar-stat">
              <span>Cupons emitidos</span>
              <strong>{dashboard?.coupons_total ?? 0}</strong>
            </div>
          </div>
        }
        actions={
          <>
            <button className="pill" onClick={() => navigate("/attendant")}>
              Balcao
            </button>
            <button className="pill" onClick={() => onLogout()}>
              Sair
            </button>
          </>
        }
      />

      {message ? (
        <Card className="inline-card admin-feedback success-surface">
          <p className="success">{message}</p>
        </Card>
      ) : null}

      {error ? (
        <Card className="inline-card admin-feedback error-surface">
          <p className="error">{error}</p>
        </Card>
      ) : null}

      <div className="grid-4">
        <MetricCard label="Clientes" value={dashboard?.customers_total ?? 0} />
        <MetricCard label="Cafes pagos" value={dashboard?.coffees_paid_total ?? 0} tone="warm" />
        <MetricCard label="Resgates" value={dashboard?.free_redeems_total ?? 0} tone="success" />
        <MetricCard label="Cupons usados" value={dashboard?.coupons_used_total ?? 0} tone="accent" />
      </div>

      <div className="grid-2">
        <Card className="control-card">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Cupons</p>
              <h3>Gerar lote</h3>
            </div>
            <span className="badge badge-outline">Saida para folha A4</span>
          </div>

          <form className="stack" onSubmit={generateCoupons}>
            <label htmlFor="coupon-qty">Quantidade</label>
            <select id="coupon-qty" value={couponQty} onChange={(e) => setCouponQty(Number(e.target.value))}>
              <option value={100}>100 cupons</option>
              <option value={500}>500 cupons</option>
              <option value={1000}>1000 cupons</option>
            </select>

            <label htmlFor="coupon-location">Unidade</label>
            <select
              id="coupon-location"
              value={couponLocationId}
              onChange={(e) => setCouponLocationId(e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">Selecionar unidade</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>

            <div className="hero-actions compact">
              <Button>Gerar e abrir impressao</Button>
              <Button className="btn-ghost" type="button" onClick={exportCoupons}>
                Exportar base
              </Button>
            </div>
          </form>

          <div className="batch-list" style={{ marginTop: 16 }}>
            {recentBatches.map((batch) => (
              <article key={batch.id} className="batch-card">
                <div className="batch-card-top">
                  <div>
                    <strong>{batch.batch_code}</strong>
                    <p className="muted">{batch.source_location_name ?? "Sem unidade"}</p>
                  </div>
                  <span className="badge badge-outline">{batch.quantity} cupons</span>
                </div>
                <div className="batch-card-stats">
                  <span>Disponiveis {batch.available_count}</span>
                  <span>Usados {batch.redeemed_count}</span>
                  <span>Cancelados {batch.canceled_count}</span>
                </div>
                <div className="timeline-meta">{formatDateTime(batch.created_at)}</div>
                <div className="hero-actions compact">
                  <Button className="btn-alt" onClick={() => window.open(`/admin/batches/${batch.id}/print`, "_blank", "noopener,noreferrer")}>
                    Abrir folha
                  </Button>
                  <Button className="btn-ghost" onClick={() => exportBatch(batch)}>
                    CSV
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </Card>

        <Card className="data-surface">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Acoes rapidas</p>
              <h3>Campanha e ajustes</h3>
            </div>
            <span className="badge badge-outline">Manutencao da operacao</span>
          </div>

          <div className="admin-quick-grid">
            <form className="stack" onSubmit={createCampaign}>
              <label htmlFor="campaign-name">Nova campanha</label>
              <input id="campaign-name" value={campaignName} onChange={(e) => setCampaignName(e.target.value)} placeholder="Nome da campanha" required />
              <Button className="btn-alt">Criar</Button>
            </form>

            <form className="stack" onSubmit={activateCampaign}>
              <label htmlFor="activate-campaign">ID para ativar</label>
              <input
                id="activate-campaign"
                value={activateCampaignId}
                onChange={(e) => setActivateCampaignId(e.target.value)}
                placeholder="ID da campanha"
                required
              />
              <Button>Ativar</Button>
            </form>

            <form className="stack" onSubmit={cancelCoupon}>
              <label htmlFor="cancel-coupon">Cupom para cancelar</label>
              <input id="cancel-coupon" value={cancelCouponId} onChange={(e) => setCancelCouponId(e.target.value)} placeholder="ID do cupom" required />
              <Button className="btn-alt">Cancelar</Button>
            </form>

            <form className="stack" onSubmit={manualAdjustment}>
              <label htmlFor="adjust-customer">Cliente para ajuste</label>
              <input
                id="adjust-customer"
                value={adjustCustomerId}
                onChange={(e) => setAdjustCustomerId(e.target.value)}
                placeholder="ID do cliente"
                required
              />
              <label htmlFor="adjust-qty">Quantidade</label>
              <input id="adjust-qty" type="number" min={1} value={adjustQty} onChange={(e) => setAdjustQty(Number(e.target.value || 1))} />
              <Button>Ajustar</Button>
            </form>
          </div>
        </Card>
      </div>

      <div className="grid-2">
        <Card className="data-surface">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Clientes</p>
              <h3>Tabela de clientes</h3>
            </div>
            <span className="badge badge-outline">{customers.length} registros</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nome</th>
                  <th>Telefone</th>
                  <th>Cafes pagos</th>
                </tr>
              </thead>
              <tbody>
                {customers.slice(0, 12).map((row) => (
                  <tr key={row.id}>
                    <td>{row.id}</td>
                    <td>{row.name}</td>
                    <td>{formatPhone(row.phone)}</td>
                    <td>{row.coffees_paid_total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="data-surface">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Auditoria</p>
              <h3>Ultimas acoes</h3>
            </div>
            <span className="badge badge-outline">{recentAudit.length} eventos recentes</span>
          </div>
          <ul className="timeline">
            {recentAudit.map((row) => (
              <li key={row.id}>
                <div className="timeline-title">{row.action}</div>
                <div className="timeline-meta">
                  entidade {row.entity_type} #{row.entity_id ?? "-"} · {formatDateTime(row.created_at)}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="data-surface">
        <div className="section-head">
          <div>
            <p className="eyebrow dark">Cupons recentes</p>
            <h3>Status da base</h3>
          </div>
          <span className="badge badge-outline">{recentCoupons.length} itens na grade</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Codigo</th>
                <th>Lote</th>
                <th>Status</th>
                <th>Unidade</th>
                <th>Resgatado por</th>
              </tr>
            </thead>
            <tbody>
              {recentCoupons.map((coupon) => (
                <tr key={coupon.id}>
                  <td>{coupon.id}</td>
                  <td>{coupon.public_code}</td>
                  <td>{coupon.batch_code ?? "-"}</td>
                  <td>
                    <span className={`badge ${couponStatusTone(coupon.status)}`}>{coupon.status}</span>
                  </td>
                  <td>{coupon.source_location_name ?? "-"}</td>
                  <td>{coupon.redeemed_by_name ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </Shell>
  );
}
