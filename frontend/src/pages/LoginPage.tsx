import { FormEvent, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Button, Card, Shell, TopBar } from "../components/ui";
import { api } from "../lib/api";
import { SessionUser } from "../lib/types";

export function LoginPage({ onSession }: { onSession: (user: SessionUser) => void }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const user = await api.post<SessionUser>("/auth/login", { phone, birth_date: birthDate });
      onSession(user);
      const next = searchParams.get("next");
      navigate(next && next.startsWith("/") ? next : user.role === "customer" ? "/customer/home" : user.role === "attendant" ? "/attendant" : "/admin");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Shell>
      <TopBar
        title="Entrar"
        subtitle="Use seu telefone e sua data de nascimento para voltar ao saldo, ao histórico e aos cupons."
        meta={
          <div className="topbar-meta-grid">
            <div className="topbar-stat">
              <span>Acesso</span>
              <strong>Telefone + nascimento</strong>
            </div>
            <div className="topbar-stat">
              <span>Conta</span>
              <strong>Entrada rápida</strong>
            </div>
          </div>
        }
      />
      <div className="auth-grid auth-grid-refined">
        <Card className="control-card">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Acesso principal</p>
              <h3>Entrar na conta</h3>
            </div>
          </div>
          <p className="muted">Use os dados do seu cadastro para abrir sua conta e continuar de onde parou.</p>
          <form className="stack" onSubmit={submit}>
            <label htmlFor="phone">Telefone</label>
            <input id="phone" placeholder="(55) 99999-9999" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            <label htmlFor="birth-date">Data de nascimento</label>
            <input id="birth-date" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} required />
            {error ? <p className="error">{error}</p> : null}
            <Button>Acessar</Button>
            <Button className="btn-ghost" type="button" onClick={() => navigate("/register")}>
              Criar conta
            </Button>
            <p className="muted auth-footnote">Se ainda não tem conta, o cadastro leva só alguns segundos.</p>
          </form>
        </Card>

        <Card className="action-card auth-aside">
          <p className="eyebrow dark">Antes de entrar</p>
          <h3>Volte em menos de um minuto.</h3>
          <p className="muted">A conta foi pensada para abrir rápido, mostrar o que importa e sair do caminho.</p>
          <div className="auth-inline-badges">
            <span className="badge badge-outline">Saldo na hora</span>
            <span className="badge badge-outline">Histórico salvo</span>
          </div>
          <div className="ops-grid compact-grid">
            <article className="ops-lane">
              <span>Saldo</span>
              <strong>Veja seus pontos na hora.</strong>
              <p>Acompanhe seu progresso e seus cafés grátis em uma só tela.</p>
            </article>
            <article className="ops-lane">
              <span>Histórico</span>
              <strong>Consulte seus registros quando quiser.</strong>
              <p>Seus cupons usados e seus movimentos ficam salvos na conta.</p>
            </article>
          </div>
        </Card>
      </div>
    </Shell>
  );
}
