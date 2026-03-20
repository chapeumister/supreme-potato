import { FormEvent, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Button, Card, Shell, TopBar } from "../components/ui";
import { api } from "../lib/api";
import { SessionUser } from "../lib/types";

export function RegisterPage({ onSession }: { onSession: (user: SessionUser) => void }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const user = await api.post<SessionUser>("/auth/register", {
        name,
        phone,
        birth_date: birthDate
      });
      onSession(user);
      const next = searchParams.get("next");
      navigate(next && next.startsWith("/") ? next : "/customer/home");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Shell>
      <TopBar
        title="Criar conta"
        subtitle="Cadastro rápido, direto e pensado para começar a juntar pontos sem fricção."
        meta={
          <div className="topbar-meta-grid">
            <div className="topbar-stat">
              <span>Identificação</span>
              <strong>Telefone + nascimento</strong>
            </div>
            <div className="topbar-stat">
              <span>Objetivo</span>
              <strong>Começar em instantes</strong>
            </div>
          </div>
        }
      />
      <div className="auth-grid">
        <Card className="control-card">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Primeiro acesso</p>
              <h3>Abrir conta</h3>
            </div>
          </div>
          <p className="muted">Depois do cadastro, seu painel já abre pronto para acompanhar seus pontos e seus cupons.</p>
          <form className="stack" onSubmit={submit}>
            <label htmlFor="name">Nome</label>
            <input id="name" placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} required />
            <label htmlFor="phone">Telefone</label>
            <input id="phone" placeholder="(55) 99999-9999" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            <label htmlFor="birth-date">Data de nascimento</label>
            <input id="birth-date" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} required />
            <label className="terms">
              <input type="checkbox" required /> Aceito os termos simples do programa
            </label>
            {error ? <p className="error">{error}</p> : null}
            <Button>Criar conta</Button>
            <Button className="btn-ghost" type="button" onClick={() => navigate("/login")}>
              Já tenho conta
            </Button>
          </form>
        </Card>

        <Card className="action-card auth-aside">
          <p className="eyebrow dark">Depois do cadastro</p>
          <h3>Você entra em um painel claro, simples e pronto para usar.</h3>
          <div className="ops-grid compact-grid">
            <article className="ops-lane">
              <span>01</span>
              <strong>Receba o cupom</strong>
              <p>Use o QR que você recebeu para somar seus pontos.</p>
            </article>
            <article className="ops-lane">
              <span>02</span>
              <strong>Resgate depois</strong>
              <p>Valide no seu celular, no seu tempo, sem complicação.</p>
            </article>
          </div>
          <div className="inline-card">
            <p className="muted">Seu histórico, seus pontos e seus cafés grátis ficam organizados em uma conta fácil de acompanhar.</p>
          </div>
        </Card>
      </div>
    </Shell>
  );
}
