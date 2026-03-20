import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Button, Card, Shell } from "../components/ui";
import { api } from "../lib/api";
import { readSummarySnapshot, saveRedemptionCue } from "../lib/engagement";
import type { CustomerSummary, SessionUser } from "../lib/types";

export function PublicCouponRedeemPage({ user }: { user: SessionUser | null }) {
  const navigate = useNavigate();
  const { code = "" } = useParams();
  const couponCode = useMemo(() => code.trim().toUpperCase(), [code]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lastAttemptRef = useRef("");

  useEffect(() => {
    if (!couponCode || !user || user.role !== "customer") return;
    const attemptKey = `${user.id}:${couponCode}`;
    if (lastAttemptRef.current === attemptKey) return;
    lastAttemptRef.current = attemptKey;
    setBusy(true);
    setMessage("");
    setError("");
    api
      .post<{ message: string }>("/customer/redeem-coupon", { code: couponCode })
      .then(async (res) => {
        const previousSnapshot = readSummarySnapshot(user.id);
        const currentSummary = await api.get<CustomerSummary>("/customer/summary");
        saveRedemptionCue({
          userId: user.id,
          code: couponCode,
          pointsAdded: 1,
          rewardGranted: previousSnapshot ? currentSummary.free_coffees_available > previousSnapshot.freeCoffees : false,
          createdAt: Date.now()
        });
        setMessage(res.message);
        setError("");
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setBusy(false));
  }, [couponCode, user]);

  const next = `/coupon/${couponCode}`;

  return (
    <Shell>
      <Card className="landing-hero landing-stage public-coupon-stage">
        <div className="hero-kicker">Cupom no celular</div>
        <div className="landing-grid landing-grid-strong public-coupon-grid">
          <div className="landing-copy">
            <p className="eyebrow dark">Cantina na URI</p>
            <h1 className="landing-title">Este QR vale mais um ponto no seu copo.</h1>
            <p className="landing-text">Abra sua conta, confirme o cupom e acompanhe seu progresso direto na home.</p>

            <div className="landing-ribbon public-coupon-ribbon">
              <div className="ribbon-item">
                <span className="ribbon-label">Código</span>
                <strong>{couponCode || "Não informado"}</strong>
              </div>
              <div className="ribbon-item">
                <span className="ribbon-label">Valor</span>
                <strong>+1 ponto no ciclo atual</strong>
              </div>
              <div className="ribbon-item">
                <span className="ribbon-label">Uso</span>
                <strong>Disponível até o primeiro resgate</strong>
              </div>
            </div>

            {!user ? (
              <div className="hero-actions">
                <Button onClick={() => navigate(`/login?next=${encodeURIComponent(next)}`)}>Entrar para resgatar</Button>
                <Button className="btn-alt" onClick={() => navigate(`/register?next=${encodeURIComponent(next)}`)}>
                  Criar conta
                </Button>
              </div>
            ) : null}

            {user && user.role !== "customer" ? (
              <Card className="inline-card">
                <p className="error">Este cupom precisa ser validado em uma conta de cliente.</p>
              </Card>
            ) : null}

            {user?.role === "customer" ? (
              <Card className={`inline-card data-surface public-coupon-feedback ${message ? "public-coupon-feedback-success" : ""}`}>
                <p className="muted">Conta conectada: {user.name}</p>
                {busy ? <p className="muted">Validando seu cupom...</p> : null}
                {message ? <p className="success">Ponto confirmado. Seu copo já pode subir na home.</p> : null}
                {error ? <p className="error">{error}</p> : null}
                <div className="hero-actions compact">
                  <Button onClick={() => navigate("/customer/home")}>Ver meu copo</Button>
                  <Button className="btn-ghost" onClick={() => navigate("/customer/history")}>
                    Ver histórico
                  </Button>
                </div>
              </Card>
            ) : null}
          </div>

          <div className="landing-panel landing-panel-stack public-coupon-panel">
            <div className="landing-panel-card landing-control-board public-coupon-cup-card">
              <span className="panel-tag">Como entra no saldo</span>
              <div className="public-coupon-mini-cup" aria-hidden="true">
                <div className="public-coupon-mini-lid" />
                <div className="public-coupon-mini-body">
                  <div className="public-coupon-mini-fill" />
                  <div className="public-coupon-mini-wave" />
                  <div className="public-coupon-mini-sleeve">+1</div>
                </div>
              </div>
              <div className="public-coupon-steps">
                <article className="ops-lane">
                  <span>01</span>
                  <strong>Entre na conta</strong>
                  <p>O cupom precisa estar ligado à sua conta para virar ponto.</p>
                </article>
                <article className="ops-lane">
                  <span>02</span>
                  <strong>Confirme o resgate</strong>
                  <p>O QR é de uso único e entra imediatamente no seu ciclo.</p>
                </article>
                <article className="ops-lane">
                  <span>03</span>
                  <strong>Veja o copo subir</strong>
                  <p>Depois disso, a home mostra o novo nível e o histórico registra tudo.</p>
                </article>
              </div>
            </div>

            {!user ? (
              <div className="landing-panel-card landing-panel-accent">
                <span className="panel-tag">Entrar ou criar conta</span>
                <p>Se você ainda não entrou, acesse sua conta para validar este cupom e acompanhar seu saldo.</p>
                <Link className="text-link" to="/login">
                  Já tenho conta
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      </Card>
    </Shell>
  );
}
