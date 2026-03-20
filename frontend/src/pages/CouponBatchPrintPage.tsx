import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";

import { api } from "../lib/api";
import type { CouponBatchDetail } from "../lib/types";

const COUPONS_PER_PAGE = 20;
const PRINT_QR_SIZE = 112;

export function CouponBatchPrintPage() {
  const navigate = useNavigate();
  const { batchId = "" } = useParams();
  const [batch, setBatch] = useState<CouponBatchDetail | null>(null);

  useEffect(() => {
    api.get<CouponBatchDetail>(`/admin/coupon-batches/${batchId}`).then(setBatch);
  }, [batchId]);

  const baseUrl = window.location.origin;
  const pages = useMemo(() => {
    const coupons = batch?.coupons ?? [];
    return Array.from({ length: Math.ceil(coupons.length / COUPONS_PER_PAGE) }, (_, index) =>
      coupons.slice(index * COUPONS_PER_PAGE, (index + 1) * COUPONS_PER_PAGE)
    );
  }, [batch]);

  if (!batch) {
    return <div className="print-loading">Carregando lote para impressao...</div>;
  }

  return (
    <div className="print-layout">
      <div className="print-toolbar">
        <div>
          <p className="eyebrow dark">Lote {batch.batch_code}</p>
          <h1 className="screen-title">Folha de cupons</h1>
          <p className="muted">{batch.quantity} cupons prontos para impressao.</p>
        </div>
        <div className="hero-actions compact">
          <button className="pill" onClick={() => navigate("/admin")}>
            Voltar ao admin
          </button>
          <button className="btn btn-alt" onClick={() => window.print()}>
            Imprimir folha A4
          </button>
        </div>
      </div>

      {pages.map((pageCoupons, pageIndex) => (
        <section key={pageIndex} className="print-sheet-page">
          <header className="print-sheet-header">
            <div className="print-sheet-brand">
              <img src="/logo-cantina.jpeg" alt="Cantina na URI" className="print-sheet-logo" />
            </div>
            <div className="print-sheet-meta">
              <strong>{batch.batch_code}</strong>
              <span>
                Pagina {pageIndex + 1} de {pages.length}
              </span>
            </div>
          </header>

          <div className="print-grid">
            {pageCoupons.map((coupon) => {
              const redeemUrl = `${baseUrl}/coupon/${coupon.public_code}`;
              return (
                <article key={coupon.id} className="print-coupon">
                  <div className="cut-mark cut-mark-top-left" />
                  <div className="cut-mark cut-mark-top-right" />
                  <div className="cut-mark cut-mark-bottom-left" />
                  <div className="cut-mark cut-mark-bottom-right" />

                  <div className="print-coupon-top">
                    <img src="/logo-cantina.jpeg" alt="Cantina na URI" className="print-coupon-logo" />
                    <span className="print-coupon-number">#{coupon.id}</span>
                  </div>

                  <div className="print-qr-frame">
                    <QRCodeSVG value={redeemUrl} size={PRINT_QR_SIZE} includeMargin={false} level="M" />
                  </div>
                  <strong className="print-coupon-code">{coupon.public_code}</strong>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
