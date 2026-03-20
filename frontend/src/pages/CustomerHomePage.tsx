import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button, Card, EmptyState, Shell, TopBar } from "../components/ui";
import { api } from "../lib/api";
import { clearRedemptionCue, readRedemptionCue, readSummarySnapshot, saveSummarySnapshot, type RedemptionCue } from "../lib/engagement";
import { formatDateTime, formatPhone, transactionLabel, transactionOriginLabel } from "../lib/format";
import type { CustomerHistoryResponse, CustomerSummary, SessionUser } from "../lib/types";

function clampPoints(points: number) {
  return Math.min(10, Math.max(0, points));
}

export function CustomerHomePage({ user, onLogout }: { user: SessionUser; onLogout: () => Promise<void> }) {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [history, setHistory] = useState<CustomerHistoryResponse | null>(null);
  const [animatedPoints, setAnimatedPoints] = useState(0);
  const [levelUp, setLevelUp] = useState(false);
  const [rewardUnlocked, setRewardUnlocked] = useState(false);
  const [pointFlight, setPointFlight] = useState(false);
  const [eventLabel, setEventLabel] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const pendingCueRef = useRef<RedemptionCue | null>(null);
  const pendingSnapshotRef = useRef<{ points: number; freeCoffees: number } | null>(null);

  async function loadHome() {
    setIsLoading(true);
    setLoadError("");
    try {
      const [summaryResponse, historyResponse] = await Promise.all([
        api.get<CustomerSummary>("/customer/summary"),
        api.get<CustomerHistoryResponse>("/customer/history")
      ]);
      setSummary(summaryResponse);
      setHistory(historyResponse);
    } catch (error) {
      setLoadError((error as Error).message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadHome();
  }, []);

  useEffect(() => {
    if (!summary) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const currentPoints = clampPoints(summary.points_towards_next);
    const currentFreeCoffees = Math.max(0, summary.free_coffees_available);
    const storedSnapshot = readSummarySnapshot(user.id);
    const storedCue = readRedemptionCue(user.id);
    if (storedCue && storedSnapshot) {
      pendingSnapshotRef.current = storedSnapshot;
    }
    const previousSnapshot = pendingCueRef.current ? pendingSnapshotRef.current ?? storedSnapshot : storedSnapshot;
    const previousPoints = previousSnapshot ? clampPoints(previousSnapshot.points) : currentPoints;
    const previousFreeCoffees = previousSnapshot ? Math.max(0, previousSnapshot.freeCoffees) : currentFreeCoffees;
    if (storedCue) {
      pendingCueRef.current = storedCue;
      clearRedemptionCue();
    }
    const cue = pendingCueRef.current;

    setAnimatedPoints(currentPoints);
    setLevelUp(false);
    setRewardUnlocked(false);
    setPointFlight(false);
    setEventLabel("");

    const rewardFromSummary = currentFreeCoffees > previousFreeCoffees;
    const rewardFromCue = cue?.rewardGranted === true;

    if (reducedMotion || (!previousSnapshot && !rewardFromCue)) {
      pendingCueRef.current = null;
      pendingSnapshotRef.current = null;
      saveSummarySnapshot(user.id, { points: currentPoints, freeCoffees: currentFreeCoffees });
      return;
    }

    const cleanups: number[] = [];

    if (rewardFromSummary || rewardFromCue) {
      setRewardUnlocked(true);
      setEventLabel("Café grátis liberado");
      setAnimatedPoints(10);
      setLevelUp(true);
      if (cue) {
        cleanups.push(
          window.setTimeout(() => {
            setPointFlight(true);
          }, 120)
        );
      }
      cleanups.push(
        window.setTimeout(() => {
          setPointFlight(false);
          setAnimatedPoints(currentPoints);
        }, 950)
      );
      cleanups.push(
        window.setTimeout(() => {
          setRewardUnlocked(false);
          setLevelUp(false);
          setEventLabel("");
          pendingCueRef.current = null;
          pendingSnapshotRef.current = null;
        }, 2300)
      );
    } else if (cue && currentPoints > previousPoints) {
      setEventLabel(`+${cue.pointsAdded} ponto no seu copo`);
      setAnimatedPoints(previousPoints);
      cleanups.push(
        window.setTimeout(() => {
          setPointFlight(true);
        }, 120)
      );
      cleanups.push(
        window.setTimeout(() => {
          setAnimatedPoints(currentPoints);
          setLevelUp(true);
        }, 760)
      );
      cleanups.push(
        window.setTimeout(() => {
          setPointFlight(false);
          setLevelUp(false);
          setEventLabel("");
          pendingCueRef.current = null;
          pendingSnapshotRef.current = null;
        }, 2100)
      );
    } else if (currentPoints > previousPoints) {
      setAnimatedPoints(previousPoints);
      cleanups.push(
        window.setTimeout(() => {
          setAnimatedPoints(currentPoints);
          setLevelUp(true);
        }, 140)
      );
      cleanups.push(
        window.setTimeout(() => {
          setLevelUp(false);
        }, 1400)
      );
    } else {
      pendingCueRef.current = null;
      pendingSnapshotRef.current = null;
    }

    saveSummarySnapshot(user.id, { points: currentPoints, freeCoffees: currentFreeCoffees });

    return () => {
      cleanups.forEach((timeoutId) => window.clearTimeout(timeoutId));
    };
  }, [summary, user.id]);

  const currentPoints = summary ? clampPoints(summary.points_towards_next) : 0;
  const missing = Math.max(0, 10 - currentPoints);
  const displayMissing = rewardUnlocked ? 0 : missing;
  const progressPct = (animatedPoints / 10) * 100;
  const recentTransactions = history?.transactions.slice(0, 5) ?? [];
  const confettiPieces = Array.from({ length: 12 }, (_, index) => ({
    id: index,
    left: 8 + index * 7,
    delay: (index % 4) * 0.08,
    rotate: -34 + index * 8
  }));
  const milestonePreview = useMemo(
    () =>
      [1, 2, 3].map((step) => ({
        step,
        points: Math.min(10, currentPoints + step),
        label:
          currentPoints + step >= 10
            ? "fecha o ciclo"
            : `${Math.max(0, 10 - (currentPoints + step))} para o grátis`
      })),
    [currentPoints]
  );

  if (isLoading && !summary && !loadError) {
    return (
      <Shell>
        <Card className="empty-card loading-card">
          <p className="eyebrow dark">Cantina na URI</p>
          <h3>Carregando seu copo e seu saldo.</h3>
          <p className="muted">Buscando seus pontos, seus cupons e seu histórico.</p>
        </Card>
      </Shell>
    );
  }

  if (loadError && !summary) {
    return (
      <Shell>
        <Card className="error-surface">
          <p className="eyebrow dark">Não foi possível carregar</p>
          <h3>Seu painel não abriu agora.</h3>
          <p className="muted">{loadError}</p>
          <div className="hero-actions compact">
            <Button onClick={() => void loadHome()}>Tentar novamente</Button>
          </div>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <TopBar
        title={`Olá, ${user.name.split(" ")[0]}`}
        subtitle="Seu saldo, seus cupons e seu progresso em uma leitura rápida."
        meta={
          <div className="topbar-meta-grid">
            <div className="topbar-stat">
              <span>Grátis liberados</span>
              <strong>{summary?.free_coffees_available ?? 0}</strong>
            </div>
            <div className="topbar-stat">
              <span>Pontos no ciclo</span>
              <strong>{currentPoints}/10</strong>
            </div>
            <div className="topbar-stat">
              <span>Cafés pagos</span>
              <strong>{summary?.coffees_paid_total ?? 0}</strong>
            </div>
          </div>
        }
        actions={
          <>
            <button className="pill" onClick={() => navigate("/customer/history")}>
              Histórico
            </button>
            <button className="pill" onClick={() => onLogout()}>
              Sair
            </button>
          </>
        }
      />

      <Card className={`board-hero customer-hero ${missing <= 2 ? "customer-hero-warm" : ""}`}>
        <div className="board-hero-grid board-hero-grid-strong customer-hero-stage">
            <div className="board-copy">
              <p className="eyebrow dark">Seu saldo</p>
              <h2>{rewardUnlocked ? "Você acabou de liberar outro café grátis." : missing === 0 ? "Você já liberou outro café grátis." : `Faltam ${missing} cafés para o próximo grátis.`}</h2>
              <p className="muted">Valide seus cupons quando quiser e acompanhe tudo por aqui.</p>

            <div className="hero-quick-stats">
              <div className="hero-stat-chip">
                <span>Conta</span>
                <strong>{formatPhone(user.phone)}</strong>
              </div>
              <div className="hero-stat-chip">
                <span>No ciclo</span>
                <strong>{currentPoints}/10</strong>
              </div>
              <div className="hero-stat-chip">
                <span>Disponível</span>
                <strong>{summary?.free_coffees_available ?? 0} grátis</strong>
              </div>
            </div>

            <div className="hero-actions">
              <Button className="btn-alt" onClick={() => navigate("/customer/scan-coupon")}>
                Validar cupom
              </Button>
              <Button className="btn-ghost" onClick={() => navigate("/customer/history")}>
                Ver histórico completo
              </Button>
            </div>

            <Card className={`daily-brief ${missing <= 2 ? "daily-brief-warm" : ""}`}>
              <p className="eyebrow dark">Resumo do dia</p>
              <h3>{rewardUnlocked ? "O ciclo fechou e o próximo grátis já entrou na sua conta." : missing <= 2 ? "Você está muito perto do próximo grátis." : "Cada QR validado sobe o nível do seu copo."}</h3>
              <p className="muted">
                {rewardUnlocked
                  ? "Agora o copo volta ao início do próximo ciclo, mas o seu novo café grátis já está disponível."
                  : summary?.free_coffees_available
                  ? "Você já tem saldo disponível e pode continuar enchendo o próximo ciclo."
                  : "Entrou ponto novo? Ele aparece aqui e no seu histórico imediatamente."}
              </p>
            </Card>
          </div>

          <div className={`coffee-progress-card ${levelUp ? "coffee-progress-card-active" : ""}`}>
            <div className="coffee-progress-head">
              <p className="eyebrow dark">Seu copo de café</p>
              <strong>{currentPoints} de 10 cafés no ciclo</strong>
            </div>

            <div className={`coffee-cup-stage ${rewardUnlocked ? "coffee-cup-stage-unlocked" : ""}`}>
              {rewardUnlocked ? <div className="coffee-stage-glow" aria-hidden="true" /> : null}
              {pointFlight ? <div className="coffee-point-flight" aria-hidden="true" /> : null}
              <div className="coffee-steam coffee-steam-a" />
              <div className="coffee-steam coffee-steam-b" />
              <div className="coffee-steam coffee-steam-c" />
              <div className={`coffee-cup-takeaway ${rewardUnlocked ? "coffee-cup-takeaway-complete" : ""}`} style={{ ["--cup-fill" as string]: `${progressPct}%` }}>
                <div className="coffee-cup-body">
                  <div className="coffee-liquid">
                    <div className="coffee-liquid-wave coffee-liquid-wave-a" />
                    <div className="coffee-liquid-wave coffee-liquid-wave-b" />
                  </div>
                  <div className="coffee-foam" />
                  <div className={`coffee-cup-mark ${rewardUnlocked ? "coffee-cup-mark-reward" : ""}`} aria-hidden="true">
                    <span className="coffee-cup-mark-medallion">
                      <span className="coffee-cup-bean coffee-cup-bean-left" />
                      <span className="coffee-cup-bean coffee-cup-bean-right" />
                    </span>
                  </div>
                  <div className="coffee-gloss" />
                </div>
              </div>
              {rewardUnlocked ? (
                <>
                  <div className="coffee-reward-burst" aria-hidden="true" />
                  <div className="coffee-reward-token-pop" aria-hidden="true">
                    <span>1</span>
                    <strong>grátis</strong>
                  </div>
                  <div className="coffee-confetti" aria-hidden="true">
                    {confettiPieces.map((piece) => (
                      <span
                        key={piece.id}
                        className="coffee-confetti-piece"
                        style={{
                          ["--left" as string]: `${piece.left}%`,
                          ["--delay" as string]: `${piece.delay}s`,
                          ["--rotate" as string]: `${piece.rotate}deg`
                        }}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </div>

            <div className={`coffee-event-card ${eventLabel ? "coffee-event-card-visible" : ""}`}>
              <span className="badge badge-contrast">{rewardUnlocked ? "Prêmio liberado" : "Atualização do saldo"}</span>
              <strong>{eventLabel || "Seu progresso aparece aqui."}</strong>
            </div>

            <div className="coffee-progress-copy">
              <strong>{displayMissing === 0 ? "Copo cheio. Seu próximo grátis está liberado." : `${displayMissing} cafés para completar o copo.`}</strong>
              <p>Cada compra validada faz o nível subir. Quando o copo enche, o próximo café grátis entra na sua conta.</p>
            </div>

            <div className="coffee-progress-dots" aria-hidden="true">
              {Array.from({ length: 10 }, (_, index) => (
                <span key={index} className={index < animatedPoints ? "coffee-dot active" : "coffee-dot"} />
              ))}
            </div>

            <div className="milestone-preview">
              {milestonePreview.map((preview) => (
                <article key={preview.step} className="milestone-card">
                  <span>{`+${preview.step}`}</span>
                  <strong>{preview.points}/10</strong>
                  <p>{preview.label}</p>
                </article>
              ))}
            </div>
          </div>
        </div>

        <div className="hero-progress-label">
          <span>{animatedPoints}/10 pontos do ciclo atual</span>
          <span>{displayMissing === 0 ? "grátis liberado" : `${displayMissing} para fechar`}</span>
        </div>
        <div className="progress progress-strong">
          <div className="progress-bar" style={{ width: `${progressPct}%` }} />
        </div>
      </Card>

      {rewardUnlocked ? (
        <Card className="reward-banner reward-banner-active">
          <span className="panel-tag">Conquista</span>
          <h3>Seu café grátis está pronto.</h3>
          <p className="muted">O ciclo fechou, o copo encheu e o próximo café grátis já entrou na sua conta.</p>
          <div className="hero-actions compact">
            <Button onClick={() => navigate("/customer/history")}>Ver no histórico</Button>
            <Button className="btn-ghost" onClick={() => navigate("/customer/scan-coupon")}>
              Continuar juntando
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="grid-2 customer-home-grid">
        <Card className="action-card action-card-accent">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Validar cupom</p>
              <h3>Use o QR e some seu ponto.</h3>
            </div>
            <button className="pill" onClick={() => navigate("/customer/scan-coupon")}>
              Abrir leitura
            </button>
          </div>
          <ol className="step-list">
            <li>Abra a leitura do cupom no celular.</li>
            <li>Escaneie o QR ou digite o código manualmente.</li>
            <li>Confirme e veja o ponto correndo para o seu copo.</li>
          </ol>
        </Card>

        <Card className="action-card customer-focus-card">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Sua conta</p>
              <h3>{summary?.free_coffees_available ? "Você já tem saldo pronto." : "Seu próximo grátis está no radar."}</h3>
            </div>
            <span className="badge badge-outline">{summary?.active_campaign_tickets ?? 0} fichas ativas</span>
          </div>
          <p className="muted">
            {summary?.free_coffees_available
              ? "Seu saldo já está disponível para uso. Continue validando cupons para abrir o próximo ciclo."
              : `Faltam ${missing} cafés para liberar o próximo café grátis.`}
          </p>
          <div className="reward-token-stack" aria-hidden="true">
            {Array.from({ length: Math.max(1, Math.min(3, summary?.free_coffees_available ?? 0)) }, (_, index) => (
              <span key={index} className={index < (summary?.free_coffees_available ?? 0) ? "reward-token active" : "reward-token"} />
            ))}
          </div>
          <div className="landing-ribbon customer-ribbon">
            <div className="ribbon-item">
              <span className="ribbon-label">Conta</span>
              <strong>{formatPhone(user.phone)}</strong>
            </div>
            <div className="ribbon-item">
              <span className="ribbon-label">Disponível</span>
              <strong>{summary?.free_coffees_available ?? 0} cafés grátis prontos para uso.</strong>
            </div>
            <div className="ribbon-item">
              <span className="ribbon-label">Acúmulo</span>
              <strong>{summary?.coffees_paid_total ?? 0} cafés pagos registrados.</strong>
            </div>
          </div>
        </Card>
      </div>

      {recentTransactions.length > 0 ? (
        <Card className="data-surface">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Movimentações recentes</p>
              <h3>Últimos registros</h3>
            </div>
            <button className="pill" onClick={() => navigate("/customer/history")}>
              Ver tudo
            </button>
          </div>
          <ul className="timeline">
            {recentTransactions.map((tx) => (
              <li key={tx.id}>
                <div className="timeline-title">{transactionLabel(tx.transaction_type)}</div>
                <div className="timeline-meta">{tx.quantity} unidade(s) · {transactionOriginLabel(tx.origin)} · {formatDateTime(tx.created_at)}</div>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState title="Sem movimentações ainda" text="Seu histórico aparece aqui assim que o primeiro café for registrado." />
      )}
    </Shell>
  );
}
