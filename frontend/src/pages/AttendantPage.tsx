import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button, Card, EmptyState, MetricCard, Shell, TopBar } from "../components/ui";
import { api } from "../lib/api";
import { formatPhone } from "../lib/format";
import type { CustomerSummary, LocationRecord, SessionUser } from "../lib/types";

export function AttendantPage({ user, onLogout }: { user: SessionUser; onLogout: () => Promise<void> }) {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [locationId, setLocationId] = useState<number | "">(user.location_id ?? "");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    api.get<LocationRecord[]>("/meta/locations").then(setLocations);
  }, []);

  async function lookup(event: FormEvent) {
    event.preventDefault();
    setError("");
    setFeedback("");
    try {
      const res = await api.get<CustomerSummary>(`/attendant/customer/${phone}`);
      setSummary(res);
    } catch (err) {
      setSummary(null);
      setError((err as Error).message);
    }
  }

  async function redeemFree() {
    if (!summary) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await api.post<CustomerSummary>("/attendant/redeem-free", {
        phone,
        birth_date: birthDate,
        quantity: qty,
        location_id: locationId || undefined
      });
      setSummary(res);
      setFeedback(`Resgate de ${qty} cafe(s) gratis concluido.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <TopBar
        title="Balcao"
        subtitle="Fluxo principal: vender cafe e entregar cupom impresso. Esta tela fica focada em resgate de cafe gratis."
        meta={
          <div className="topbar-meta-grid">
            <div className="topbar-stat">
              <span>Perfil</span>
              <strong>{user.role === "admin" ? "Admin em modo balcao" : "Atendente em operacao"}</strong>
            </div>
            <div className="topbar-stat">
              <span>Unidade</span>
              <strong>{locations.find((location) => location.id === locationId)?.name ?? "Selecionar unidade"}</strong>
            </div>
          </div>
        }
        actions={
          <>
            {user.role === "admin" ? (
              <button className="pill" onClick={() => navigate("/admin")}>
                Admin
              </button>
            ) : null}
            <button className="pill" onClick={() => onLogout()}>
              Sair
            </button>
          </>
        }
      />

      <Card className="board-hero attendant-hero">
        <div className="board-hero-grid board-hero-grid-strong">
          <div className="board-copy">
            <p className="eyebrow dark">Operacao recomendada</p>
            <h2>Fila rapida, resgate sob demanda.</h2>
            <p className="muted">
              A regra continua simples: vender cafe no ritmo da cantina e deixar a pontuacao acontecer depois, no QR entregue ao
              cliente.
            </p>
            <div className="landing-meta">
              <span className="badge badge-outline">Consulta pontual</span>
              <span className="badge badge-outline">Cafe gratis no balcao</span>
            </div>
            <ol className="step-list">
              <li>Cliente compra o cafe.</li>
              <li>A cantina entrega 1 cupom QR impresso e unico.</li>
              <li>O cliente resgata depois pelo celular.</li>
            </ol>
          </div>
          <div className="badge-panel command-panel">
            <span className="badge badge-outline">Sem registrar ponto no balcao como regra</span>
            <div className="insight-list">
              <div className="insight-item">
                <span>Quando usar esta tela</span>
                <strong>Consulta pontual e cafe gratis</strong>
                <p>Ela existe para localizar a conta certa, validar elegibilidade e concluir o resgate sem desviar a operacao.</p>
              </div>
              <div className="insight-item">
                <span>Quando nao usar</span>
                <strong>Pontuacao normal de compra</strong>
                <p>O ponto oficial entra no celular do cliente com o cupom impresso entregue junto do pedido.</p>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className="admin-layout">
        <Card className="control-card">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Resgate de gratis</p>
              <h3>Localizar cliente</h3>
            </div>
          </div>
          <form className="stack" onSubmit={lookup}>
            <label htmlFor="location">Unidade</label>
            <select
              id="location"
              value={locationId}
              onChange={(e) => setLocationId(e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">Selecionar</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>

            <label htmlFor="phone">Telefone</label>
            <input id="phone" placeholder="Telefone do cliente" value={phone} onChange={(e) => setPhone(e.target.value)} required />

            <label htmlFor="birth-date">Data de nascimento</label>
            <input id="birth-date" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} required />

            <Button>Buscar conta</Button>
          </form>
        </Card>

        <Card className="action-card action-card-accent data-surface">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Regra operacional</p>
              <h3>Pontuacao nao e feita no balcao</h3>
            </div>
            <span className="badge badge-outline">Fluxo recomendado</span>
          </div>
          <p className="muted">
            O ponto entra pelo cupom impresso entregue junto do cafe. Esta tela existe para resgates de cafe gratis e consulta
            pontual da conta.
          </p>
          <div className="ops-grid compact-grid">
            <article className="ops-lane">
              <span>01</span>
              <strong>Venda continua</strong>
              <p>O caixa nao para para procurar conta ou ler QR de cada aluno.</p>
            </article>
            <article className="ops-lane">
              <span>02</span>
              <strong>Resgate quando preciso</strong>
              <p>Use telefone e nascimento apenas em casos de consulta ou cafe gratis.</p>
            </article>
          </div>
          <div className="hero-actions compact">
            <Button className="btn-ghost" onClick={() => navigate("/admin")}>
              Gerar mais folhas A4
            </Button>
          </div>
        </Card>
      </div>

      {feedback ? (
        <Card>
          <p className="success">{feedback}</p>
        </Card>
      ) : null}

      {error ? (
        <Card>
          <p className="error">{error}</p>
        </Card>
      ) : null}

      {summary ? (
        <Card className="data-surface">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Conta localizada</p>
              <h3>{summary.name}</h3>
              <p className="muted">{formatPhone(summary.phone)}</p>
            </div>
            <span className="badge badge-success">{summary.free_coffees_available} gratis disponiveis</span>
          </div>

          <div className="metric-grid" style={{ marginTop: 16 }}>
            <MetricCard label="Cafes pagos" value={summary.coffees_paid_total} />
            <MetricCard label="Pontos do ciclo" value={`${summary.points_towards_next}/10`} tone="warm" />
            <MetricCard label="Fichas ativas" value={summary.active_campaign_tickets} tone="accent" />
          </div>

          <div className="stack">
            <label htmlFor="qty">Quantidade para resgate</label>
            <input id="qty" type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value || 1))} />
            <Button className="btn-alt" onClick={redeemFree} disabled={busy}>
              Resgatar cafe gratis
            </Button>
          </div>
        </Card>
      ) : (
        <EmptyState title="Nenhuma conta carregada" text="Use telefone + data de nascimento apenas para resgate ou consulta pontual." />
      )}
    </Shell>
  );
}
