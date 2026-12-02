import { Link, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useAdminActivity } from "../hooks/useAdminActivity";
import { useLiveSearch } from "../hooks/useLiveSearch";
import { PageHeader, StateMessage } from "../components/AdminUI";
import { smallSelectClass } from "../components/adminStyles";
import SearchBox from "../components/SearchBox";
import Pagination from "../components/Pagination";
import { CloseIcon } from "../components/Icons";
import { formatFieldLabel, formatLogValue } from "../utils/activityFormat";

const TARGETS = ["building", "room", "user", "inquiry", "import", "street"];

// Màu nhãn hành động: thêm xanh, sửa xanh dương, xoá đỏ, còn lại xám
const ACTION_CLASSES = {
  create: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  update: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
  images: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
  delete: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
};
const OTHER_ACTION_CLASS = "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";

// Đối tượng còn mở được thì có link tới trang sửa
function getTargetLink(entry) {
  if (!entry.targetId || entry.action === "delete") {
    return null;
  }
  if (entry.target === "building") {
    return "/buildings/" + entry.targetId;
  }
  if (entry.target === "room") {
    return "/rooms/" + entry.targetId;
  }
  return null;
}

export default function AdminActivityPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  // Bộ lọc lưu trên URL
  const target = searchParams.get("target") || "";
  const user = searchParams.get("user") || "";
  const targetId = searchParams.get("targetId") || "";
  const q = searchParams.get("q") || "";
  let page = Number(searchParams.get("page"));
  if (!Number.isInteger(page) || page < 1) {
    page = 1;
  }

  const [keyword, setKeyword] = useLiveSearch(q, setSearchParams);

  const { items, total, totalPages, users, counts, loading, error } = useAdminActivity({
    target: target,
    user: user,
    targetId: targetId,
    q: q,
    page: page,
  });

  // Cập nhật 1 tham số trên URL, đổi bộ lọc thì quay về trang 1
  function updateParam(name, value) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(name, value);
    } else {
      next.delete(name);
    }
    if (name !== "page") {
      next.delete("page");
    }
    setSearchParams(next);
  }

  function handleFilterChange(event) {
    updateParam(event.target.name, event.target.value);
  }

  function handleSearchSubmit() {
    updateParam("q", keyword.trim());
  }

  function handleClearTargetId() {
    updateParam("targetId", "");
  }

  function handlePageChange(newPage) {
    updateParam("page", String(newPage));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Ngày giờ đầy đủ
  function formatDateTime(value) {
    let locale = "vi-VN";
    if (i18n.language === "en") {
      locale = "en-US";
    }
    return new Date(value).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
  }

  // Các tab nhỏ dưới tiêu đề: Tất cả + từng loại đối tượng, mỗi tab kèm số thao tác
  const tabs = [{ value: "", label: t("admin.activity.allTargets"), count: counts.all || 0 }];
  for (const item of TARGETS) {
    tabs.push({ value: item, label: t("admin.activity.targets." + item), count: counts[item] || 0 });
  }

  function handleTabChange(value) {
    updateParam("target", value);
  }

  const userOptions = [{ value: "", label: t("admin.activity.allUsers") }];
  for (const item of users) {
    userOptions.push({ value: item.id, label: item.name || item.email });
  }

  // Đang xem lịch sử của 1 đối tượng (bấm "Xem lịch sử" ở form sửa) → hiện thẻ để bỏ lọc
  let targetIdChip = null;
  if (targetId) {
    let chipLabel = t("admin.activity.oneTarget");
    if (items.length > 0 && items[0].label) {
      chipLabel = t("admin.activity.historyOf", { label: items[0].label });
    }
    targetIdChip = (
      <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-50 py-1 pl-3 pr-1 text-xs font-medium text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
        <span className="truncate">{chipLabel}</span>
        <button
          type="button"
          onClick={handleClearTargetId}
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
          aria-label={t("admin.activity.clearTarget")}
        >
          <CloseIcon className="h-3 w-3" />
        </button>
      </span>
    );
  }

  // Chỉ hiện "Đang tải" ở lần đầu, các lần sau giữ danh sách cũ và làm mờ
  let isFirstLoad = false;
  if (loading && items.length === 0) {
    isFirstLoad = true;
  }
  let contentClass = "transition-opacity";
  if (loading && !isFirstLoad) {
    contentClass = contentClass + " pointer-events-none opacity-60";
  }

  let content;
  if (isFirstLoad) {
    content = <StateMessage>{t("common.loading")}</StateMessage>;
  } else if (error) {
    content = <StateMessage isError>{t("errors." + error.code)}</StateMessage>;
  } else if (items.length === 0) {
    content = <StateMessage>{t("admin.activity.empty")}</StateMessage>;
  } else {
    content = (
      <ol className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {items.map((entry) => {
          let actionClass = ACTION_CLASSES[entry.action];
          if (!actionClass) {
            actionClass = OTHER_ACTION_CLASS;
          }

          let targetText = entry.label;
          if (!targetText) {
            targetText = t("admin.activity.targets." + entry.target);
          }
          const link = getTargetLink(entry);
          let targetNode = (
            <span className="font-medium text-slate-800 dark:text-slate-100">{targetText}</span>
          );
          if (link) {
            targetNode = (
              <Link
                to={link}
                className="font-medium text-slate-800 hover:text-emerald-700 hover:underline dark:text-slate-100 dark:hover:text-emerald-400"
              >
                {targetText}
              </Link>
            );
          }

          let noteLine = null;
          if (entry.note) {
            noteLine = <p className="text-sm text-slate-600 dark:text-slate-300">{entry.note}</p>;
          }

          let changeList = null;
          if (entry.changes.length > 0) {
            changeList = (
              <ul className="mt-1 space-y-0.5 text-sm">
                {entry.changes.map((change) => (
                  <li key={change.field} className="text-slate-600 dark:text-slate-300">
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatFieldLabel(t, change.field)}:
                    </span>{" "}
                    <span className="text-rose-600 line-through decoration-rose-300 dark:text-rose-400">
                      {formatLogValue(t, i18n.language, entry.target, change.field, change.from)}
                    </span>
                    {" → "}
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      {formatLogValue(t, i18n.language, entry.target, change.field, change.to)}
                    </span>
                  </li>
                ))}
              </ul>
            );
          }

          let userName = entry.userName;
          if (!userName) {
            userName = entry.userEmail || t("admin.activity.unknownUser");
          }

          return (
            <li key={entry._id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:gap-4">
              <div className="shrink-0 text-xs text-slate-500 dark:text-slate-400 sm:w-36">
                <p>{formatDateTime(entry.createdAt)}</p>
                <p className="font-medium text-slate-700 dark:text-slate-200">{userName}</p>
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={"rounded-full px-2 py-0.5 text-xs font-medium " + actionClass}>
                    {t("admin.activity.actions." + entry.action, { defaultValue: entry.action })}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {t("admin.activity.targets." + entry.target)}
                  </span>
                  {targetNode}
                </p>
                {noteLine}
                {changeList}
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  let pagination = null;
  if (!isFirstLoad && !error && items.length > 0) {
    pagination = <Pagination page={page} totalPages={totalPages} onChange={handlePageChange} />;
  }

  return (
    <div>
      <PageHeader
        title={t("admin.nav.activity")}
        subtitle={t("admin.activity.count", { count: total })}
      />

      {/* Điện thoại: tab cuộn ngang, không làm tràn màn hình */}
      <div className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label={t("admin.activity.target")} className="inline-flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {tabs.map((tab) => {
            const selected = tab.value === target;
            let tabClass =
              "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition";
            let countClass = "rounded-full px-2 py-0.5 text-xs font-semibold";
            if (selected) {
              tabClass = tabClass + " bg-white text-emerald-700 shadow-sm dark:bg-slate-900 dark:text-emerald-400";
              countClass = countClass + " bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300";
            } else {
              tabClass = tabClass + " text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100";
              countClass = countClass + " bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300";
            }
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleTabChange(tab.value)}
                className={tabClass}
              >
                {tab.label}
                <span className={countClass}>{tab.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchBox
          value={keyword}
          onChange={setKeyword}
          onSubmit={handleSearchSubmit}
          placeholder={t("admin.activity.searchPlaceholder")}
          label={t("admin.common.search")}
        />
        <select
          name="user"
          value={user}
          onChange={handleFilterChange}
          aria-label={t("admin.activity.user")}
          className={smallSelectClass + " py-2"}
        >
          {userOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {targetIdChip}
      </div>

      <div className="space-y-4">
        <div className={contentClass} aria-busy={loading}>
          {content}
        </div>
        {pagination}
      </div>
    </div>
  );
}
