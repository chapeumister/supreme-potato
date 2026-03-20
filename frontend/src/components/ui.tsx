import type { ButtonHTMLAttributes, PropsWithChildren, ReactNode } from "react";

export function Shell({ children }: PropsWithChildren) {
  return (
    <div className="app-shell">
      <div className="ambient-orb ambient-orb-a" />
      <div className="ambient-orb ambient-orb-b" />
      <div className="ambient-orb ambient-orb-c" />
      <div className="ambient-mesh" />
      <div className="grid-noise" />
      <main className="content">{children}</main>
    </div>
  );
}

export function Card({ children, className = "" }: PropsWithChildren<{ className?: string }>) {
  return <section className={`card ${className}`.trim()}>{children}</section>;
}

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={`btn ${props.className ?? ""}`.trim()} />;
}

export function BrandLogo({
  compact = false,
  showTagline = true,
  className = ""
}: {
  compact?: boolean;
  showTagline?: boolean;
  className?: string;
}) {
  return (
    <div className={`brand-lockup ${compact ? "brand-lockup-compact" : ""} ${className}`.trim()}>
      <div className={`brand-logo-frame ${compact ? "brand-logo-frame-compact" : "brand-logo-frame-hero"}`.trim()}>
        <img className={`brand-logo-image ${compact ? "brand-logo-image-compact" : "brand-logo-image-hero"}`.trim()} src="/logo-cantina.jpeg" alt="Cantina na URI" />
      </div>
      {showTagline ? <p className="brand-caption">seu café, seus pontos</p> : null}
    </div>
  );
}

export function TopBar({
  eyebrow = "Cantina na URI",
  title,
  subtitle,
  actions,
  meta
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <Card className="hero-card topbar-shell">
      <div className={`topbar-grid ${meta ? "topbar-grid-meta" : ""}`.trim()}>
        <div className="hero-head">
          <div className="topbar-copy">
            <BrandLogo compact showTagline={false} className="topbar-brand" />
            {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
            <h1 className="screen-title">{title}</h1>
            {subtitle ? <p className="muted">{subtitle}</p> : null}
          </div>
          {actions ? <div className="top-nav">{actions}</div> : null}
        </div>
        {meta ? <div className="topbar-meta">{meta}</div> : null}
      </div>
    </Card>
  );
}

export function MetricCard({
  label,
  value,
  tone = "default"
}: {
  label: string;
  value: ReactNode;
  tone?: "default" | "warm" | "success" | "accent";
}) {
  return (
    <div className={`metric-card metric-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <Card className="empty-card">
      <h3>{title}</h3>
      <p className="muted">{text}</p>
    </Card>
  );
}
