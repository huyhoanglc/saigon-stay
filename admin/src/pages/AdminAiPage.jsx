import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAdminAi } from "../hooks/useAdminAi";
import { testAdminAi, updateAdminAiSettings } from "../api/client";
import { PageHeader, StateMessage } from "../components/AdminUI";
import ConfirmDialog from "../components/ConfirmDialog";
import { useConfirm } from "../hooks/useConfirm";
import { CheckIcon, CloseIcon } from "../components/Icons";
import { formatDate } from "../utils/format";

// Tab "Quản lý AI" (chỉ admin): trạng thái + thử kết nối, công tắc bật / tắt, thống kê lượt dùng 7 ngày.
// Server không bao giờ trả key / mật khẩu: chỉ cho biết "đã đặt" hay "chưa đặt".

const ERROR_KINDS = ["quota", "auth", "location", "other"];

const cardClass = "rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6";
const cardTitleClass = "font-semibold text-slate-800 dark:text-slate-100";

// 1 dòng trạng thái: tên + dấu ✓ / ✗ (hoặc chữ)
function StatusRow({ label, ok, value, hint }) {
  let mark;
  if (value) {
    mark = <span className="font-medium text-slate-700 dark:text-slate-200">{value}</span>;
  } else if (ok) {
    mark = <CheckIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />;
  } else {
    mark = <CloseIcon className="h-5 w-5 text-rose-500" />;
  }

  let hintText = null;
  if (hint) {
    hintText = <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>;
  }

  return (
    <li className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm text-slate-700 dark:text-slate-200">{label}</p>
        {hintText}
      </div>
      <span className="shrink-0">{mark}</span>
    </li>
  );
}

// Công tắc bật / tắt (role="switch")
function Toggle({ checked, onToggle, label, disabled }) {
  let trackClass = "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50";
  let thumbClass = "inline-block h-5 w-5 transform rounded-full bg-white shadow transition";
  if (checked) {
    trackClass = trackClass + " bg-emerald-600";
    thumbClass = thumbClass + " translate-x-5";
  } else {
    trackClass = trackClass + " bg-slate-300 dark:bg-slate-600";
    thumbClass = thumbClass + " translate-x-0.5";
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      disabled={disabled}
      className={trackClass}
    >
      <span className={thumbClass} />
    </button>
  );
}

function StatCard({ label, value, highlight }) {
  let valueClass = "mt-1 text-2xl font-bold text-slate-900 dark:text-slate-50";
  if (highlight) {
    valueClass = "mt-1 text-2xl font-bold text-rose-500";
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className={valueClass}>{value}</p>
    </div>
  );
}

// "2026-12-04" → "04/12"
function shortDate(key) {
  const parts = key.split("-");
  return parts[2] + "/" + parts[1];
}

export default function AdminAiPage() {
  const { t, i18n } = useTranslation();
  const [reloadKey, setReloadKey] = useState(0);
  const { data, loading, error } = useAdminAi(reloadKey);
  const { askConfirm, dialogProps } = useConfirm();

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testAdminAi();
      setTestResult(result);
    } catch (err) {
      setTestResult({ ok: false, kind: "request", code: err.code });
    }
    setTesting(false);
    // Lượt thử cũng được ghi lại (không tính vào lượt dùng), tải lại để cập nhật lỗi / cảnh báo nếu có
    setReloadKey(reloadKey + 1);
  }

  async function saveSetting(field, value) {
    setSaving(true);
    setSaveError("");
    try {
      const patch = {};
      patch[field] = value;
      await updateAdminAiSettings(patch);
      setReloadKey(reloadKey + 1);
    } catch (err) {
      setSaveError(t("errors." + err.code));
    }
    setSaving(false);
  }

  // Tắt AI là việc quan trọng (khách / sale mất tính năng) → hỏi xác nhận. Bật lại thì làm luôn.
  function handleToggle(field, currentValue) {
    if (!currentValue) {
      saveSetting(field, true);
      return;
    }
    askConfirm({
      title: t("admin.ai.toggles.offTitle"),
      message: t("admin.ai.toggles." + field + "OffMessage"),
      confirmLabel: t("admin.ai.toggles.turnOff"),
      action: () => saveSetting(field, false),
    });
  }

  let content;
  if (loading) {
    content = <StateMessage>{t("common.loading")}</StateMessage>;
  } else if (error) {
    content = <StateMessage isError>{t("errors." + error.code)}</StateMessage>;
  } else {
    const status = data.status;
    const settings = data.settings;
    const usage = data.usage;

    // ===== Kết quả nút "Thử kết nối" =====
    let testLine = null;
    if (testResult) {
      if (testResult.ok) {
        testLine = (
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
            {t("admin.ai.test.ok", { ms: testResult.ms, model: testResult.model })}
          </p>
        );
      } else {
        let reason;
        if (testResult.kind === "request") {
          reason = t("errors." + testResult.code);
        } else {
          reason = t("admin.ai.kinds." + testResult.kind);
        }
        testLine = (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-900/30 dark:text-rose-200">
            {t("admin.ai.test.failed")} {reason}
          </p>
        );
      }
    }

    let testButtonText = t("admin.ai.test.button");
    if (testing) {
      testButtonText = t("admin.ai.test.running");
    }

    // ===== Công tắc =====
    let saveErrorText = null;
    if (saveError !== "") {
      saveErrorText = <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">{saveError}</p>;
    }

    // ===== Lượt dùng 7 ngày (thanh tự vẽ) =====
    let maxDay = 1;
    for (const day of usage.days) {
      if (day.search + day.chat > maxDay) {
        maxDay = day.search + day.chat;
      }
    }

    const todayErrors = usage.today.search.error + usage.today.chat.error;

    let alertList;
    if (data.alerts.length === 0) {
      alertList = <p className="text-sm text-slate-500 dark:text-slate-400">{t("admin.ai.alerts.none")}</p>;
    } else {
      alertList = (
        <ul className="space-y-2">
          {data.alerts.map((alert) => (
            <li key={alert.kind} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-slate-700 dark:text-slate-200">{t("admin.ai.kinds." + alert.kind)}</span>
              <span className="shrink-0 text-slate-500 dark:text-slate-400">
                {formatDate(alert.lastSentAt, i18n.language)}{" "}
                {new Date(alert.lastSentAt).toLocaleTimeString(i18n.language === "en" ? "en-US" : "vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </li>
          ))}
        </ul>
      );
    }

    content = (
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Trạng thái + thử kết nối */}
          <section className={cardClass}>
            <h2 className={cardTitleClass}>{t("admin.ai.status.title")}</h2>
            <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
              <StatusRow label={t("admin.ai.status.key")} ok={status.configured} hint={t("admin.ai.status.keyHint")} />
              <StatusRow label={t("admin.ai.status.model")} value={status.model} />
              <StatusRow label={t("admin.ai.status.proxy")} ok={status.viaProxy && status.proxySecretSet} hint={t("admin.ai.status.proxyHint")} />
              <StatusRow
                label={t("admin.ai.status.alertEmail")}
                ok={status.alertEmailSet && status.mailConfigured}
                hint={t("admin.ai.status.alertEmailHint")}
              />
            </ul>
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
            >
              {testButtonText}
            </button>
            {testLine}
          </section>

          {/* Công tắc bật / tắt */}
          <section className={cardClass}>
            <h2 className={cardTitleClass}>{t("admin.ai.toggles.title")}</h2>
            <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
              {["searchEnabled", "chatEnabled"].map((field) => (
                <li key={field} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{t("admin.ai.toggles." + field)}</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t("admin.ai.toggles." + field + "Hint")}</p>
                  </div>
                  <Toggle
                    checked={settings[field]}
                    onToggle={() => handleToggle(field, settings[field])}
                    label={t("admin.ai.toggles." + field)}
                    disabled={saving}
                  />
                </li>
              ))}
            </ul>
            {saveErrorText}
          </section>
        </div>

        {/* Lượt dùng hôm nay */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label={t("admin.ai.usage.todaySearch")} value={usage.today.search.ok} />
          <StatCard label={t("admin.ai.usage.todayChat")} value={usage.today.chat.ok} />
          <StatCard label={t("admin.ai.usage.todayErrors")} value={todayErrors} highlight={todayErrors > 0} />
          <StatCard label={t("admin.ai.usage.avgTime")} value={usage.avgMs > 0 ? usage.avgMs + " ms" : "-"} />
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {/* 7 ngày */}
          <section className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={cardTitleClass}>{t("admin.ai.usage.title")}</h2>
              <span className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
                  {t("admin.ai.usage.search")}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" aria-hidden="true" />
                  {t("admin.ai.usage.chat")}
                </span>
              </span>
            </div>
            <ul className="mt-4 space-y-2.5">
              {usage.days.map((day) => {
                let errorText = null;
                if (day.errors > 0) {
                  errorText = (
                    <span className="text-rose-500">{t("admin.ai.usage.errors", { count: day.errors })}</span>
                  );
                }
                return (
                  <li key={day.date} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                    <span className="text-slate-500 dark:text-slate-400">{shortDate(day.date)}</span>
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-full bg-emerald-500" style={{ width: (day.search / maxDay) * 100 + "%" }} />
                      <div className="h-full bg-sky-500" style={{ width: (day.chat / maxDay) * 100 + "%" }} />
                    </div>
                    <span className="flex gap-2 text-right text-slate-700 dark:text-slate-200">
                      {day.search + day.chat}
                      {errorText}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{t("admin.ai.usage.note")}</p>
          </section>

          {/* Lỗi theo loại + cảnh báo email */}
          <section className={cardClass}>
            <h2 className={cardTitleClass}>{t("admin.ai.errors.title")}</h2>
            <ul className="mt-3 space-y-2">
              {ERROR_KINDS.map((kind) => (
                <li key={kind} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-700 dark:text-slate-200">{t("admin.ai.kinds." + kind)}</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{usage.errorsByKind[kind]}</span>
                </li>
              ))}
            </ul>
            <h3 className="mt-6 text-sm font-semibold text-slate-800 dark:text-slate-100">{t("admin.ai.alerts.title")}</h3>
            <div className="mt-2">{alertList}</div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title={t("admin.ai.title")} subtitle={t("admin.ai.subtitle")} />
      {content}
      <ConfirmDialog {...dialogProps} />
    </div>
  );
}
