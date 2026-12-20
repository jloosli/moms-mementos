import { BrowserRouter, Routes, Route, Navigate, useLocation, useSearchParams } from "react-router-dom";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { MyEstatesProvider } from "./contexts/MyEstatesContext";
import { LoadingScreen } from "./components/Screens";
import { safeReturnPath } from "./lib/returnPath";
import LoginPage from "./pages/LoginPage";
import LandingPage from "./pages/LandingPage";
import EstatePickerPage from "./pages/EstatePickerPage";
import EstateLayout from "./pages/EstateLayout";
import GalleryPage from "./pages/GalleryPage";
import AdminLayout, { AdminLanding } from "./pages/admin/AdminLayout";
import ItemsArea from "./pages/admin/ItemsArea";
import MembersAdminArea from "./pages/admin/MembersAdminArea";
import DistributionAdminArea from "./pages/admin/DistributionAdminArea";
import SettingsArea from "./pages/admin/SettingsArea";
import AddItemPage from "./pages/admin/AddItemPage";

/** Signed-out visitors go to sign-in, remembering the deep link. */
function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}

/** After sign-in, return to the deep link that sent the visitor here. */
function PublicRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  if (loading) return <LoadingScreen />;
  if (user) {
    // An emailed sign-in link carries the deep link as ?from=.
    const from = (location.state as { from?: string } | null)?.from ?? searchParams.get("from");
    return <Navigate to={safeReturnPath(from)} replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <MyEstatesProvider>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicRoute>
                  <LoginPage />
                </PublicRoute>
              }
            />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <LandingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/estates"
              element={
                <ProtectedRoute>
                  <EstatePickerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/e/:slug"
              element={
                <ProtectedRoute>
                  <EstateLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<GalleryPage />} />
              <Route path="admin" element={<AdminLayout />}>
                <Route index element={<AdminLanding />} />
                <Route path="items" element={<ItemsArea />} />
                <Route path="items/new" element={<AddItemPage />} />
                <Route path="members" element={<MembersAdminArea />} />
                <Route path="distribution" element={<DistributionAdminArea />} />
                <Route path="settings" element={<SettingsArea />} />
                <Route path="*" element={<AdminLanding />} />
              </Route>
            </Route>
            <Route path="/admin" element={<Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MyEstatesProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
