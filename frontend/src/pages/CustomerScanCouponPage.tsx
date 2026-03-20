import jsQR from "jsqr";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Button, Card, Shell, TopBar } from "../components/ui";
import { api } from "../lib/api";
import { readSummarySnapshot, saveRedemptionCue } from "../lib/engagement";
import type { CustomerSummary, SessionUser } from "../lib/types";

function normalizeCouponCode(value: string) {
  const raw = value.trim();
  if (!raw) return "";

  function extractFromPath(path: string) {
    const match = path.match(/\/coupon\/([^/?#]+)/i);
    if (!match?.[1]) return null;
    try {
      return decodeURIComponent(match[1]).toUpperCase();
    } catch {
      return match[1].toUpperCase();
    }
  }

  try {
    const parsed = new URL(raw);
    const fromUrl = extractFromPath(parsed.pathname);
    if (fromUrl) return fromUrl;
  } catch {
    // value não é uma URL absoluta; segue fluxo normal
  }

  const fromRaw = extractFromPath(raw);
  if (fromRaw) return fromRaw;

  return raw.toUpperCase();
}

export function CustomerScanCouponPage({ user, onLogout }: { user: SessionUser; onLogout: () => Promise<void> }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [code, setCode] = useState(normalizeCouponCode(searchParams.get("code") ?? ""));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [successCode, setSuccessCode] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<BarcodeDetector | null>(null);
  const frameRequestRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  function stopCamera() {
    if (frameRequestRef.current !== null) {
      cancelAnimationFrame(frameRequestRef.current);
      frameRequestRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  }

  async function readWithBarcodeDetector(video: HTMLVideoElement) {
    if (!detectorRef.current) return null;
    const detections = await detectorRef.current.detect(video);
    if (!detections.length || !detections[0].rawValue) return null;
    return normalizeCouponCode(String(detections[0].rawValue));
  }

  function readWithJsQr(video: HTMLVideoElement) {
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
    if (!video.videoWidth || !video.videoHeight) return null;

    const canvas = canvasRef.current ?? document.createElement("canvas");
    canvasRef.current = canvas;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const result = jsQR(image.data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
    if (!result?.data) return null;

    return normalizeCouponCode(result.data);
  }

  async function decodeImageFile(file: File) {
    const imageUrl = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Falha ao carregar imagem."));
        img.src = imageUrl;
      });

      const canvas = canvasRef.current ?? document.createElement("canvas");
      canvasRef.current = canvas;
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;

      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(imageData.data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" });
      if (!result?.data) return null;
      return normalizeCouponCode(result.data);
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  }

  async function scanLoop() {
    if (!videoRef.current || !streamRef.current) return;

    try {
      const video = videoRef.current;
      const scannedCode = detectorRef.current ? await readWithBarcodeDetector(video) : readWithJsQr(video);

      if (scannedCode) {
        setCode(scannedCode);
        setMessage("QR lido. Toque em Validar cupom.");
        stopCamera();
        return;
      }
    } catch {
      setError("Não foi possível ler o QR nesta câmera. Tente novamente ou digite o código.");
      stopCamera();
      return;
    }

    frameRequestRef.current = requestAnimationFrame(() => {
      void scanLoop();
    });
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Este navegador não abre a câmera. Use a foto do QR ou digite o código.");
      return;
    }

    setMessage("");
    setError("");
    setSuccessCode("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      streamRef.current = stream;

      if (!videoRef.current) {
        throw new Error("Elemento de vídeo indisponível.");
      }

      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      detectorRef.current = "BarcodeDetector" in window ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
      setCameraOn(true);
      frameRequestRef.current = requestAnimationFrame(() => {
        void scanLoop();
      });
    } catch (err) {
      stopCamera();
      const details = err instanceof Error ? err.message.toLowerCase() : "";
      if (details.includes("permission") || details.includes("denied")) {
        setError("Permita o acesso à câmera para ler o QR do seu café.");
        return;
      }
      if (details.includes("secure") || details.includes("https")) {
        setError("A câmera ao vivo não abriu aqui. Use a foto do QR e siga normalmente.");
        return;
      }
      setError("Não consegui abrir a câmera neste aparelho. A foto do QR continua disponível.");
    }
  }

  async function scanFromPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setMessage("");
    setError("");
    setSuccessCode("");
    try {
      const scannedCode = await decodeImageFile(file);
      if (!scannedCode) {
        setError("Não consegui ler o QR na foto. Tente outra foto ou digite o código.");
        return;
      }
      setCode(scannedCode);
      setMessage("QR lido na foto. Toque em Validar cupom.");
    } catch {
      setError("Não foi possível processar a foto do QR.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    setSuccessCode("");
    const normalizedCode = normalizeCouponCode(code);
    if (!normalizedCode) {
      setError("Informe um código válido.");
      return;
    }
    try {
      setBusy(true);
      const previousSnapshot = readSummarySnapshot(user.id);
      await api.post<{ message: string }>("/customer/redeem-coupon", { code: normalizedCode });
      const currentSummary = await api.get<CustomerSummary>("/customer/summary");
      saveRedemptionCue({
        userId: user.id,
        code: normalizedCode,
        pointsAdded: 1,
        rewardGranted: previousSnapshot ? currentSummary.free_coffees_available > previousSnapshot.freeCoffees : false,
        createdAt: Date.now()
      });
      stopCamera();
      setSuccessCode(normalizedCode);
      setMessage("Ponto enviado para o seu copo. Volte para a home para ver o nível subir.");
      setCode("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <TopBar
        title="Validar café"
        subtitle="Escaneie o QR do seu café ou use o código do cupom."
        meta={
          <div className="topbar-meta-grid">
            <div className="topbar-stat">
              <span>Conta</span>
              <strong>{user.name}</strong>
            </div>
            <div className="topbar-stat">
              <span>Leitura</span>
              <strong>{cameraOn ? "Apontando para o QR" : successCode ? "Ponto confirmado" : code ? "Código pronto" : "Esperando seu cupom"}</strong>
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
      <div className="scan-layout">
        <Card className="control-card scanner-stage">
          <div className="section-head">
            <div>
              <p className="eyebrow dark">Leitura do cupom</p>
              <h3>Seu próximo ponto começa aqui.</h3>
            </div>
            <div className="hero-actions compact">
              {!cameraOn ? (
                <Button className="btn-alt" type="button" onClick={startCamera}>
                  Abrir câmera
                </Button>
              ) : (
                <Button className="btn-ghost" type="button" onClick={stopCamera}>
                  Fechar câmera
                </Button>
              )}
              <Button className="btn-ghost" type="button" onClick={() => fileInputRef.current?.click()}>
                Ler foto do QR
              </Button>
            </div>
          </div>

          <div className="scanner-status-strip">
            <div className={`scan-status-chip ${cameraOn ? "scan-status-chip-live" : ""}`}>
              <span>Status</span>
              <strong>{cameraOn ? "Escaneando agora" : successCode ? "Ponto confirmado" : "Pronto para ler"}</strong>
            </div>
            <div className={`scan-status-chip ${code ? "scan-status-chip-ready" : ""}`}>
              <span>Código</span>
              <strong>{code || "Aguardando leitura"}</strong>
            </div>
          </div>

          <div className="scan-grid">
            <div className="scanner-shell">
              <div className="scanner-hero-copy">
                <p className="muted">A câmera é o caminho mais rápido. Se ela não abrir, a foto do QR e o código manual continuam funcionando.</p>
              </div>

              <div className={`scanner-frame ${cameraOn ? "scanner-frame-live" : ""}`}>
                <div className="scanner-frame-corners" aria-hidden="true" />
                {cameraOn ? <div className="scanner-frame-line" aria-hidden="true" /> : null}
                <video ref={videoRef} className={cameraOn ? "scanner-video" : "scanner-video hidden"} muted playsInline />
                {!cameraOn ? (
                  <div className="scanner-placeholder">
                    <span className="badge badge-outline">QR do café</span>
                    <strong>Aponte a câmera para o código</strong>
                    <p>Ou toque em "Ler foto do QR" se preferir usar uma imagem.</p>
                  </div>
                ) : null}
              </div>

              <div className="landing-ribbon scan-ribbon">
                <div className="ribbon-item">
                  <span className="ribbon-label">Câmera</span>
                  <strong>Melhor para o QR impresso e direto na tela.</strong>
                </div>
                <div className="ribbon-item">
                  <span className="ribbon-label">Foto</span>
                  <strong>Ideal quando a câmera não abre no navegador.</strong>
                </div>
                <div className="ribbon-item">
                  <span className="ribbon-label">Código</span>
                  <strong>Digite o código se quiser validar manualmente.</strong>
                </div>
              </div>
            </div>

            <div className="scan-side-panel">
              <form className="stack scan-manual-form" onSubmit={submit}>
                <label htmlFor="coupon-code">Código do cupom</label>
                <input
                  id="coupon-code"
                  placeholder="Ex: CCP-ABCD1234"
                  value={code}
                  onChange={(e) => {
                    setSuccessCode("");
                    setCode(e.target.value.toUpperCase());
                  }}
                  required
                />
                <Button disabled={busy}>{busy ? "Validando..." : "Validar cupom"}</Button>
              </form>

              <Card className={`scan-success-card ${successCode ? "scan-success-card-visible" : ""}`}>
                <div className="scan-success-orbit" aria-hidden="true" />
                <span className="panel-tag">Recompensa</span>
                <h3>{successCode ? "Seu ponto entrou no copo." : "Cada leitura sobe seu progresso."}</h3>
                <p className="muted">
                  {successCode
                    ? `Cupom ${successCode} confirmado. Vá para a home e veja seu copo de café subir.`
                    : "Assim que o cupom for validado, o ponto aparece na home e no histórico."}
                </p>
                <div className="hero-actions compact">
                  <Button onClick={() => navigate("/customer/home")}>Voltar para a home</Button>
                  <Button
                    className="btn-ghost"
                    type="button"
                    onClick={() => {
                      setSuccessCode("");
                      setMessage("");
                      setError("");
                      setCode("");
                    }}
                  >
                    Ler outro cupom
                  </Button>
                </div>
              </Card>

              {message ? <p className="success pulse">{message}</p> : null}
              {error ? <p className="error">{error}</p> : null}
            </div>
          </div>

          <input ref={fileInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={scanFromPhoto} />
        </Card>
      </div>
    </Shell>
  );
}
