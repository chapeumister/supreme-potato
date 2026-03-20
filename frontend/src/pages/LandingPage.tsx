import { Navigate, useNavigate } from "react-router-dom";

import { BrandLogo, Button, Card, Shell } from "../components/ui";
import type { SessionUser } from "../lib/types";

export function LandingPage({ user }: { user: SessionUser | null }) {
  const navigate = useNavigate();

  if (user) {
    return <Navigate to={user.role === "customer" ? "/customer/home" : user.role === "attendant" ? "/attendant" : "/admin"} replace />;
  }

  return (
    <Shell>
      <Card className="landing-hero landing-stage landing-clean landing-public-shell landing-clean-minimal">
        <div className="landing-grid landing-grid-clean landing-public-grid landing-minimal-grid">
          <div className="landing-copy landing-copy-clean landing-column-stack landing-copy-minimal">
            <BrandLogo className="brand-lockup-hero" />
            <p className="eyebrow dark">Cantina na URI</p>
            <h1 className="landing-title">Seu café vale recompensa.</h1>
            <p className="landing-text">Junte pontos, acompanhe seu saldo e use seus cupons direto no celular.</p>

            <div className="hero-actions hero-actions-stack">
              <Button className="btn-xl" onClick={() => navigate("/login")}>
                Entrar
              </Button>
              <Button className="btn-alt" onClick={() => navigate("/register")}>
                Criar conta
              </Button>
            </div>

            <div className="landing-inline-highlights">
              <div className="landing-inline-item">
                <span>1 café</span>
                <strong>1 ponto</strong>
              </div>
              <div className="landing-inline-item">
                <span>10 pontos</span>
                <strong>1 grátis</strong>
              </div>
              <div className="landing-inline-item">
                <span>QR único</span>
                <strong>uso rápido</strong>
              </div>
            </div>
          </div>

          <div className="landing-panel landing-panel-stack landing-panel-minimal">
            <div className="landing-panel-card landing-control-board landing-clean-flow landing-feature-stack landing-showcase-card landing-showcase-minimal">
              <div className="landing-cup-wrap">
                <img src="/copo-principal.png" alt="Copo promocional da Cantina na URI" className="landing-cup-image" />
              </div>
              <div className="landing-minimal-steps">
                <div className="landing-minimal-step">
                  <span>01</span>
                  <strong>Compre</strong>
                </div>
                <div className="landing-minimal-step">
                  <span>02</span>
                  <strong>Valide</strong>
                </div>
                <div className="landing-minimal-step">
                  <span>03</span>
                  <strong>Acompanhe</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </Shell>
  );
}
