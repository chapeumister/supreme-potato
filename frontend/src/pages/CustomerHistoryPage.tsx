import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button, Card, EmptyState, Shell, TopBar } from "../components/ui";
import { api } from "../lib/api";
import { formatDateTime, transactionLabel, transactionOriginLabel } from "../lib/format";
import { CustomerHistoryResponse, CustomerTransaction, SessionUser } from "../lib/types";

type HistoryFilter = "all" | "points" | "free" | "coupons";

function transactionTone(type: string) {
  if (type === "coupon_redeem") return "success";
  if (type === "free_redeem") return "accent";
  if (type === "coffee_purchase") return "warm";
  return "default";
}

function transactionStamp(type: string) {
  const map: Record<string, string> = {
    coffee_purchase: "CAF",
    coupon_redeem: "QR",
    free_redeem: "GR",
    admin_adjustment: "AJ"
  };
  return map[type] ?? "OK";
}

function transactionNarrative(transaction: CustomerTransaction) {
  const map: Record<string, string> = {
    coffee_purchase: "Compra registrada no seu ciclo de fidelidade.",
    coupon_redeem: "Cupom validado direto no celular.",
    free_redeem: "Café grátis usado com sucesso.",
    admin_adjustment: "Ajuste aplicado ao seu saldo."
  };
  return map[transaction.transaction_type] ?? "Movimentação registrada na sua conta.";
}

function matchesFilter(transaction: CustomerTransaction, filter: HistoryFilter) {
  if (filter === "all") return true;
  if (filter === "free") return transaction.transaction_type === "free_redeem";
  if (filter === "coupons") return transaction.transaction_type === "coupon_redeem";
  return transaction.transaction_type === "coffee_purchase" || transaction.transaction_type === "coupon_redeem";
}

export function CustomerHistoryPage({ user, onLogout }: { user: SessionUser; onLogout: () => Promise<void> }) {
  const navigate = useNavigate();
  const [history, setHistory] = useState<CustomerHistoryResponse | null>(null);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  async function loadHistory() {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await api.get<CustomerHistoryResponse>("/customer/history");
      setHistory(response);
    } catch (error) {
      setLoadError((error as Error).message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  const transactions = history?.transactions ?? [];
  const coupons = history?.coupons ?? [];
  const filteredTransactions = useMemo(() => transactions.filter((tx) => matchesFilter(tx, filter)), [transactions, filter]);
  const featuredMoment = filteredTransactions[0] ?? transactions[0] ?? null;

  if (isLoading && !history && !loadError) {
    return (
      <Shell>
        <Card className="empty-card loading-card">
          <p className="eyebrow dark">Histórico</p>
          <h3>Buscando seus movimentos.</h3>
          <p className="muted">Assim que a conta responder, seus pontos e resgates aparecem aqui.</p>
        </Card>
      </Shell>
    );
  }

  if (loadError && !history) {
    return (
      <Shell>
        <Card className="error-surface">
          <p className="eyebrow dark">Não foi possível carregar</p>
          <h3>Seu histórico não abriu agora.</h3>
          <p className="muted">{loadError}</p>
          <div className="hero-actions compact">
            <Button onClick={() => void loadHistory()}>Tentar novamente</Button>
          </div>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <TopBar
        title="Histórico"
        subtitle="Cada ponto, cada cupom e cada café grátis aparecem em ordem na sua conta."
        meta={
          <div className="topbar-meta-grid">
            <div className="topbar-stat">
              <span>Movimentos</span>
              <strong>{transactions.length}</strong>
            </div>
            <div className="topbar-stat">
              <span>Cupons usados</span>
              <strong>{coupons.length}</strong>
            </div>
            <div className="topbar-stat">
              <span>Último registro</span>
              <strong>{featuredMoment ? formatDateTime(featuredMoment.created_at) : "Sem movimentação"}</strong>
            </div>
          </div>
        }
        actions={
          <>
            <button className="pill" onClick={() => navigate("/customer/home")}>
              Home
            </button>
            <button className="pill" onClick={() => onLogout()}>
              Sair
            </button>
          </>
        }
      />

      <Card className="board-hero history-hero">
        <div className="board-hero-grid board-hero-grid-strong history-hero-grid">
          <div className="board-copy">
            <p className="eyebrow dark">Linha do tempo da conta</p>
            <h2>{featuredMoment ? "Seu histórico mostra quando cada ponto entrou e quando cada saldo foi usado." : "Seu histórico vai aparecer aqui assim que o primeiro movimento entrar."}</h2>
            <p className="muted">Use os filtros para ver só pontos, só cafés grátis ou apenas os cupons que você já confirmou.</p>

            <div className="history-filter-row" role="tablist" aria-label="Filtros do histórico">
              <button className={filter === "all" ? "history-filter-chip active" : "history-filter-chip"} onClick={() => setFilter("all")}>
                Tudo
              </button>
              <button className={filter === "points" ? "history-filter-chip active" : "history-filter-chip"} onClick={() => setFilter("points")}>
                Pontos
              </button>
              <button className={filter === "free" ? "history-filter-chip active" : "history-filter-chip"} onClick={() => setFilter("free")}>
                Grátis
              </button>
              <button className={filter === "coupons" ? "history-filter-chip active" : "history-filter-chip"} onClick={() => setFilter("coupons")}>
                Cupons
              </button>
            </div>
          </div>

          <div className="history-featured">
            <span className="panel-tag">Último momento</span>
            {featuredMoment ? (
              <>
                <div className={`history-moment-icon history-moment-icon-${transactionTone(featuredMoment.transaction_type)}`}>{transactionStamp(featuredMoment.transaction_type)}</div>
                <strong>{transactionLabel(featuredMoment.transaction_type)}</strong>
                <p>{transactionNarrative(featuredMoment)}</p>
                <div className="landing-meta">
                  <span className="badge badge-outline">{transactionOriginLabel(featuredMoment.origin)}</span>
                  <span className="badge badge-outline">{formatDateTime(featuredMoment.created_at)}</span>
                </div>
              </>
            ) : (
              <>
                <strong>Nenhuma movimentação ainda.</strong>
                <p>Quando o primeiro café entrar na conta, ele aparece aqui e na lista logo abaixo.</p>
              </>
            )}
          </div>
        </div>
      </Card>

      <div className="history-layout">
        {filteredTransactions.length ? (
          <Card className="data-surface">
            <div className="section-head">
              <div>
                <p className="eyebrow dark">Momentos da conta</p>
                <h3>{filter === "all" ? "Tudo em ordem de chegada" : `Filtro ativo: ${filter === "points" ? "Pontos" : filter === "free" ? "Grátis" : "Cupons"}`}</h3>
              </div>
              <span className="badge badge-outline">{filteredTransactions.length} registro(s)</span>
            </div>

            <div className="history-moment-feed">
              {filteredTransactions.map((transaction) => (
                <article key={transaction.id} className={`history-moment-card history-moment-card-${transactionTone(transaction.transaction_type)}`}>
                  <div className={`history-moment-icon history-moment-icon-${transactionTone(transaction.transaction_type)}`}>{transactionStamp(transaction.transaction_type)}</div>
                  <div className="history-moment-copy">
                    <div className="section-head">
                      <div>
                        <p className="eyebrow dark">Movimento</p>
                        <h3>{transactionLabel(transaction.transaction_type)}</h3>
                      </div>
                      <span className="badge badge-outline">{transaction.quantity} unidade(s)</span>
                    </div>
                    <p className="muted">{transactionNarrative(transaction)}</p>
                    <div className="landing-meta">
                      <span className="badge badge-outline">{transactionOriginLabel(transaction.origin)}</span>
                      <span className="badge badge-outline">{formatDateTime(transaction.created_at)}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Card>
        ) : (
          <EmptyState title="Nada neste filtro" text="Mude o filtro acima para ver os outros movimentos da sua conta." />
        )}

        {coupons.length ? (
          <Card className="data-surface coupon-vault history-coupon-panel">
            <div className="section-head">
              <div>
                <p className="eyebrow dark">Cupons confirmados</p>
                <h3>QRs que já viraram ponto</h3>
              </div>
              <span className="badge badge-success">{coupons.length} usados</span>
            </div>

            <div className="history-coupon-list">
              {coupons.map((coupon) => (
                <article key={coupon.id} className="history-coupon-card">
                  <span className="badge badge-success">QR validado</span>
                  <strong>{coupon.public_code}</strong>
                  <p>{coupon.redeemed_at ? `Entrou no saldo em ${formatDateTime(coupon.redeemed_at)}` : "Cupom registrado."}</p>
                </article>
              ))}
            </div>
          </Card>
        ) : (
          <EmptyState title="Sem cupons usados" text="Assim que você confirmar um QR, ele aparece nesta lista." />
        )}
      </div>
    </Shell>
  );
}
