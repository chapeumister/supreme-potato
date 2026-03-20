import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { Card, Shell } from "./components/ui";
import { api } from "./lib/api";
import type { SessionUser } from "./lib/types";
import { AdminPage } from "./pages/AdminPage";
import { AttendantPage } from "./pages/AttendantPage";
import { CouponBatchPrintPage } from "./pages/CouponBatchPrintPage";
import { CustomerHistoryPage } from "./pages/CustomerHistoryPage";
import { CustomerHomePage } from "./pages/CustomerHomePage";
import { CustomerScanCouponPage } from "./pages/CustomerScanCouponPage";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { PublicCouponRedeemPage } from "./pages/PublicCouponRedeemPage";
import { RegisterPage } from "./pages/RegisterPage";

function useSession() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<SessionUser | null>("/auth/me")
      .then((sessionUser) => setUser(sessionUser))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  return { user, setUser, loading };
}

function roleHome(user: SessionUser | null) {
  if (!user) return "/";
  if (user.role === "customer") return "/customer/home";
  if (user.role === "attendant") return "/attendant";
  return "/admin";
}

export function App() {
  const { user, setUser, loading } = useSession();

  async function logout() {
    await api.post("/auth/logout");
    setUser(null);
  }

  if (loading) {
    return (
      <Shell>
        <Card className="empty-card loading-card">
          <p className="eyebrow dark">Cantina na URI</p>
          <h3>Preparando seu painel</h3>
          <p className="muted">Carregando sessão, atalhos e seu acesso.</p>
        </Card>
      </Shell>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<LandingPage user={user} />} />
      <Route path="/register" element={<RegisterPage onSession={setUser} />} />
      <Route path="/login" element={<LoginPage onSession={setUser} />} />
      <Route path="/coupon/:code" element={<PublicCouponRedeemPage user={user} />} />
      <Route
        path="/customer/home"
        element={user?.role === "customer" ? <CustomerHomePage user={user} onLogout={logout} /> : <Navigate to="/" replace />}
      />
      <Route
        path="/customer/scan-coupon"
        element={user?.role === "customer" ? <CustomerScanCouponPage user={user} onLogout={logout} /> : <Navigate to="/" replace />}
      />
      <Route
        path="/customer/history"
        element={user?.role === "customer" ? <CustomerHistoryPage user={user} onLogout={logout} /> : <Navigate to="/" replace />}
      />
      <Route
        path="/attendant"
        element={
          user && (user.role === "attendant" || user.role === "admin") ? (
            <AttendantPage user={user} onLogout={logout} />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />
      <Route
        path="/admin"
        element={user?.role === "admin" ? <AdminPage user={user} onLogout={logout} /> : <Navigate to="/" replace />}
      />
      <Route
        path="/admin/batches/:batchId/print"
        element={user?.role === "admin" ? <CouponBatchPrintPage /> : <Navigate to="/" replace />}
      />
      <Route path="*" element={<Navigate to={roleHome(user)} replace />} />
    </Routes>
  );
}
