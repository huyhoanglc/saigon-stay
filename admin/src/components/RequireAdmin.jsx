import { Navigate, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../hooks/useAuth";
import Container from "./Container";
import { canUseAdminSite, isFullAdmin } from "../utils/roles";

// Bọc các trang admin. Đây chỉ là chặn ở giao diện cho tiện,
// bảo vệ thật sự là middleware requireRole ở server.
// adminOnly: trang chỉ admin được vào (Người dùng, Nhật ký), editor sẽ thấy 403.
export default function RequireAdmin({ children, adminOnly }) {
  const { t } = useTranslation();
  const { user, loading, logout } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <Container className="py-16 text-center text-slate-500 dark:text-slate-400">
        {t("admin.checking")}
      </Container>
    );
  }

  if (!user) {
    // Đăng nhập xong sẽ quay lại đúng trang đang muốn vào
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={"/login?redirect=" + redirect} replace />;
  }

  let allowed = canUseAdminSite(user.role);
  if (adminOnly && !isFullAdmin(user.role)) {
    allowed = false;
  }

  if (!allowed) {
    return (
      <Container className="py-16 text-center">
        <p className="text-5xl font-bold text-slate-300 dark:text-slate-700">
          403
        </p>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          {t("admin.forbidden")}
        </p>
        <button
          type="button"
          onClick={logout}
          className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {t("admin.switchAccount")}
        </button>
      </Container>
    );
  }

  return children;
}
