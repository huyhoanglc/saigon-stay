import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../hooks/useAuth";
import { useAdminActivity } from "../hooks/useAdminActivity";
import { isFullAdmin } from "../utils/roles";
import { HistoryIcon } from "./Icons";

// Dòng nhỏ ở form sửa tòa / phòng: "Cập nhật lần cuối: Hoàng Huy · 30/11/2026 22:10 · Xem lịch sử".
// Chỉ admin xem được nhật ký, nên editor sẽ không thấy dòng này.
export default function LastActivityNote({ targetId }) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const allowed = isFullAdmin(user.role);

  const { items, loading } = useAdminActivity({
    targetId: targetId,
    page: 1,
    limit: 1,
    skip: !allowed,
  });

  if (!allowed || loading || items.length === 0) {
    return null;
  }

  const entry = items[0];
  let locale = "vi-VN";
  if (i18n.language === "en") {
    locale = "en-US";
  }
  const time = new Date(entry.createdAt).toLocaleString(locale, {
    dateStyle: "short",
    timeStyle: "short",
  });

  let name = entry.userName;
  if (!name) {
    name = entry.userEmail;
  }

  return (
    <p className="-mt-4 mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
      <HistoryIcon className="h-3.5 w-3.5" />
      <span>{t("admin.activity.lastUpdate", { name: name, time: time })}</span>
      <Link
        to={"/activity?targetId=" + targetId}
        className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
      >
        {t("admin.activity.viewHistory")}
      </Link>
    </p>
  );
}
