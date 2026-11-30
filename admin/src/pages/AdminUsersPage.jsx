import { useState } from "react";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useAdminUsers } from "../hooks/useAdminUsers";
import { useAuth } from "../hooks/useAuth";
import { updateUser, sendUserPasswordEmail, deleteUser } from "../api/client";
import {
  PageHeader,
  StateMessage,
  TableWrapper,
  StatusBadge,
} from "../components/AdminUI";
import { ErrorMessage } from "../components/FormFields";
import {
  thClass,
  tdClass,
  smallSelectClass,
  iconButtonClass,
  rowClass,
  dangerIconButtonClass,
} from "../components/adminStyles";
import Pagination from "../components/Pagination";
import ConfirmDialog from "../components/ConfirmDialog";
import { useConfirm } from "../hooks/useConfirm";
import { PencilIcon, KeyIcon, MailIcon, TrashIcon } from "../components/Icons";
import SearchBox from "../components/SearchBox";
import { useLiveSearch } from "../hooks/useLiveSearch";
import StaffFormDialog from "../components/StaffFormDialog";
import StaffCodeDialog from "../components/StaffCodeDialog";
import InviteResultDialog from "../components/InviteResultDialog";
import { USER_ROLES } from "../utils/constants";
import { formatDate } from "../utils/format";

export default function AdminUsersPage() {
  const { t, i18n } = useTranslation();
  const { user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [reloadKey, setReloadKey] = useState(0);
  const { askConfirm, dialogProps } = useConfirm();
  const [actionError, setActionError] = useState("");
  // Popup: thêm nhân viên, sửa mã nhân viên, kết quả gửi email
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [editingCodeUser, setEditingCodeUser] = useState(null);
  const [mailResult, setMailResult] = useState(null);

  // 2 tab: "staff" = sale + admin (mặc định), "guest" = khách
  let tab = "staff";
  if (searchParams.get("tab") === "guest") {
    tab = "guest";
  }
  const q = searchParams.get("q") || "";
  let page = Number(searchParams.get("page"));
  if (!Number.isInteger(page) || page < 1) {
    page = 1;
  }

  // Chữ đang gõ trong ô tìm kiếm, tự lọc khi ngừng gõ
  const [keyword, setKeyword] = useLiveSearch(q, setSearchParams);

  // Tải cả 2 nhóm để tab nào cũng hiện được số lượng.
  // Nhóm không xem thì chỉ cần trang 1 (lấy tổng số).
  let staffPage = 1;
  let guestPage = 1;
  if (tab === "staff") {
    staffPage = page;
  } else {
    guestPage = page;
  }
  const staffResult = useAdminUsers({
    role: "staff",
    q: q,
    page: staffPage,
    reloadKey: reloadKey,
  });
  const guestResult = useAdminUsers({
    role: "guest",
    q: q,
    page: guestPage,
    reloadKey: reloadKey,
  });

  let activeResult = staffResult;
  if (tab === "guest") {
    activeResult = guestResult;
  }
  const users = activeResult.users;
  const totalPages = activeResult.totalPages;
  const loading = activeResult.loading;
  const error = activeResult.error;
  const isStaffTab = tab === "staff";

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

  // Bấm Enter thì tìm ngay, không chờ
  function handleSearchSubmit() {
    updateParam("q", keyword.trim());
  }

  // Đổi tab thì về trang 1. Tab nhân viên là mặc định nên không ghi lên URL.
  function handleTabChange(newTab) {
    let value = "";
    if (newTab === "guest") {
      value = "guest";
    }
    updateParam("tab", value);
  }

  function handlePageChange(newPage) {
    updateParam("page", String(newPage));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveChanges(user, changes) {
    setActionError("");
    try {
      await updateUser(user.id, changes);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setActionError(t("errors." + err.code));
    }
  }

  // Đổi vai trò nào cũng hỏi lại, vì người đó sẽ bị đăng xuất.
  // Ô chọn vẫn giữ vai trò cũ cho tới khi bấm xác nhận (giá trị lấy từ dữ liệu server).
  function handleRoleChange(user, newRole) {
    let message = t("admin.users.confirmRole", {
      name: user.name,
      role: t("userRole." + newRole),
    });
    // Cấp quyền admin là việc lớn nên nói rõ hơn
    if (newRole === "admin") {
      message = t("admin.users.confirmMakeAdmin", { name: user.name });
    }

    askConfirm({
      title: t("admin.users.roleTitle"),
      message: message,
      confirmLabel: t("admin.users.changeRole"),
      action: () => saveChanges(user, { role: newRole }),
    });
  }

  function handleToggleActive(user) {
    // Mở khoá thì làm luôn, không cần hỏi
    if (!user.isActive) {
      saveChanges(user, { isActive: true });
      return;
    }

    askConfirm({
      title: t("admin.users.lockTitle"),
      message: t("admin.users.confirmLock", { name: user.name }),
      confirmLabel: t("admin.users.lock"),
      action: () => saveChanges(user, { isActive: false }),
    });
  }

  // Xoá hẳn tài khoản: hỏi lại vì không hoàn tác được
  function handleDeleteUser(user) {
    askConfirm({
      title: t("admin.users.deleteTitle"),
      message: t("admin.users.confirmDelete", { name: user.name, email: user.email }),
      confirmLabel: t("admin.common.delete"),
      action: async () => {
        setActionError("");
        try {
          await deleteUser(user.id);
          // Xoá người cuối cùng của trang (không phải trang 1) thì lùi về trang trước, tránh trang trống
          if (users.length === 1 && page > 1) {
            updateParam("page", String(page - 1));
          } else {
            setReloadKey((key) => key + 1);
          }
        } catch (err) {
          setActionError(t("errors." + err.code));
        }
      },
    });
  }

  function handleOpenStaffForm() {
    setShowStaffForm(true);
  }

  function handleCloseStaffForm() {
    setShowStaffForm(false);
  }

  // Kết quả từ server ({ user, emailSent, link?, mailError? }) → dữ liệu cho popup kết quả
  function toMailResult(title, result) {
    return {
      title: title,
      name: result.user.name,
      email: result.user.email,
      emailSent: result.emailSent,
      link: result.link,
      mailError: result.mailError,
    };
  }

  // Tạo xong: đóng form, báo đã gửi email mời (hoặc hiện link nếu gửi lỗi), tải lại danh sách
  function handleStaffCreated(result) {
    setShowStaffForm(false);
    setMailResult(toMailResult(t("admin.users.staffCreatedTitle"), result));
    setReloadKey((key) => key + 1);
  }

  function handleCloseMailResult() {
    setMailResult(null);
  }

  function handleEditCode(user) {
    setEditingCodeUser(user);
  }

  function handleCloseEditCode() {
    setEditingCodeUser(null);
  }

  function handleCodeSaved() {
    setEditingCodeUser(null);
    setReloadKey((key) => key + 1);
  }

  // Nhân viên chưa kích hoạt: gửi lại lời mời. Đã có mật khẩu: gửi link đặt lại mật khẩu.
  function handleSendPasswordEmail(user) {
    let title = t("admin.users.resetTitle");
    let message = t("admin.users.confirmReset", { name: user.name, email: user.email });
    let confirmLabel = t("admin.users.sendResetEmail");
    if (user.pendingInvite) {
      title = t("admin.users.resendTitle");
      message = t("admin.users.confirmResend", { name: user.name, email: user.email });
      confirmLabel = t("admin.users.resendInvite");
    }

    askConfirm({
      title: title,
      message: message,
      confirmLabel: confirmLabel,
      tone: "neutral",
      action: async () => {
        setActionError("");
        try {
          const result = await sendUserPasswordEmail(user.id);
          let resultTitle = t("admin.users.resetSentTitle");
          if (result.purpose === "invite") {
            resultTitle = t("admin.users.inviteSentTitle");
          }
          setMailResult(toMailResult(resultTitle, result));
        } catch (err) {
          setActionError(t("errors." + err.code));
        }
      },
    });
  }

  const roleOptions = [];
  for (const item of USER_ROLES) {
    roleOptions.push({ value: item, label: t("userRole." + item) });
  }

  // Chỉ hiện "Đang tải" ở lần đầu. Đang gõ tìm thì giữ bảng cũ và làm mờ đi, đỡ bị nháy.
  let isFirstLoad = false;
  if (loading && users.length === 0) {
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
  } else if (users.length === 0) {
    let emptyText = t("admin.users.emptyStaff");
    if (!isStaffTab) {
      emptyText = t("admin.users.emptyGuests");
    }
    content = <StateMessage>{emptyText}</StateMessage>;
  } else {
    content = (
      <>
        <TableWrapper>
          <thead>
            <tr>
              <th className={thClass}>{t("admin.users.user")}</th>
              {isStaffTab ? (
                <th className={thClass}>{t("admin.users.staffCode")}</th>
              ) : null}
              <th className={thClass}>{t("admin.users.role")}</th>
              <th className={thClass}>{t("admin.users.createdAt")}</th>
              <th className={thClass}>{t("admin.users.status")}</th>
              <th className={thClass + " text-right"}>{t("admin.common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => {
              // Không cho tự đổi quyền / tự khoá mình (server cũng chặn)
              let isSelf = false;
              if (currentUser && currentUser.id === user.id) {
                isSelf = true;
              }

              let selfTag = null;
              if (isSelf) {
                selfTag = (
                  <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    {t("admin.users.you")}
                  </span>
                );
              }

              let statusBadge;
              let toggleLabel;
              let toggleClass =
                "rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40";
              if (user.isActive) {
                statusBadge = (
                  <StatusBadge status="available" label={t("admin.users.active")} />
                );
                toggleLabel = t("admin.users.lock");
                toggleClass =
                  toggleClass +
                  " border-rose-300 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40";
              } else {
                statusBadge = (
                  <StatusBadge status="closed" label={t("admin.users.locked")} />
                );
                toggleLabel = t("admin.users.unlock");
                toggleClass =
                  toggleClass +
                  " border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/40";
              }

              // Mã nhân viên: chỉ sale / admin mới có. Bấm bút chì để sửa.
              let staffCodeCell = (
                <span className="text-slate-400 dark:text-slate-500">—</span>
              );
              if (user.role === "sale" || user.role === "editor" || user.role === "admin") {
                let codeText = (
                  <span className="text-sm text-slate-400 dark:text-slate-500">
                    {t("admin.users.noStaffCode")}
                  </span>
                );
                if (user.staffCode) {
                  codeText = (
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {user.staffCode}
                    </span>
                  );
                }
                staffCodeCell = (
                  <div className="flex items-center gap-1">
                    {codeText}
                    <button
                      type="button"
                      onClick={() => handleEditCode(user)}
                      className={iconButtonClass}
                      aria-label={t("admin.users.editStaffCode", { name: user.name })}
                      title={t("admin.users.editStaffCode", { name: user.name })}
                    >
                      <PencilIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              }

              // Gửi email mật khẩu: không áp dụng cho chính mình, hay tài khoản không có email (Zalo).
              // Nhân viên chưa kích hoạt thì nút là "Gửi lại lời mời".
              let resetButton = null;
              if (!isSelf && user.email) {
                let resetLabel = t("admin.users.sendResetEmail");
                let ResetIcon = KeyIcon;
                if (user.pendingInvite) {
                  resetLabel = t("admin.users.resendInvite");
                  ResetIcon = MailIcon;
                }
                resetButton = (
                  <button
                    type="button"
                    onClick={() => handleSendPasswordEmail(user)}
                    className={iconButtonClass}
                    aria-label={resetLabel + " " + user.name}
                    title={resetLabel}
                  >
                    <ResetIcon className="h-4 w-4" />
                  </button>
                );
              }

              // Nhân viên đã tạo nhưng chưa bấm link trong email để đặt mật khẩu
              let pendingBadge = null;
              if (user.pendingInvite) {
                pendingBadge = (
                  <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                    {t("admin.users.pendingInvite")}
                  </span>
                );
              }

              return (
                <tr key={user.id} className={rowClass}>
                  <td className={tdClass}>
                    <p className="font-medium text-slate-800 dark:text-slate-100">
                      {user.name}
                      {selfTag}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                  </td>
                  {isStaffTab ? <td className={tdClass}>{staffCodeCell}</td> : null}
                  <td className={tdClass}>
                    <select
                      value={user.role}
                      onChange={(e) => handleRoleChange(user, e.target.value)}
                      disabled={isSelf}
                      aria-label={t("admin.users.role") + " " + user.name}
                      className={smallSelectClass + " disabled:opacity-60"}
                    >
                      {roleOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={tdClass + " whitespace-nowrap text-slate-600 dark:text-slate-300"}>
                    {formatDate(user.createdAt, i18n.language)}
                  </td>
                  <td className={tdClass}>
                    <div className="flex flex-col items-start">
                      {statusBadge}
                      {pendingBadge}
                    </div>
                  </td>
                  <td className={tdClass + " text-right"}>
                    <div className="inline-flex items-center gap-1">
                      {resetButton}
                      <button
                        type="button"
                        onClick={() => handleToggleActive(user)}
                        disabled={isSelf}
                        className={toggleClass}
                      >
                        {toggleLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(user)}
                        disabled={isSelf}
                        className={dangerIconButtonClass + " disabled:cursor-not-allowed disabled:opacity-40"}
                        aria-label={t("admin.common.delete") + " " + user.name}
                        title={t("admin.common.delete")}
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableWrapper>
        <Pagination page={page} totalPages={totalPages} onChange={handlePageChange} />
      </>
    );
  }

  // 2 tab nhỏ dưới tiêu đề, mỗi tab kèm số lượng
  const tabs = [
    { value: "staff", label: t("admin.users.tabStaff"), count: staffResult.total },
    { value: "guest", label: t("admin.users.tabGuests"), count: guestResult.total },
  ];

  return (
    <div>
      <PageHeader
        title={t("admin.nav.users")}
        subtitle={t("admin.users.count", { count: staffResult.total + guestResult.total })}
        onAdd={handleOpenStaffForm}
        addLabel={t("admin.users.addStaff")}
      />

      <div
        role="tablist"
        aria-label={t("admin.nav.users")}
        className="mb-4 inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
      >
        {tabs.map((item) => {
          const selected = item.value === tab;
          let tabClass =
            "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition";
          let countClass = "rounded-full px-2 py-0.5 text-xs font-semibold";
          if (selected) {
            tabClass =
              tabClass +
              " bg-white text-emerald-700 shadow-sm dark:bg-slate-900 dark:text-emerald-400";
            countClass =
              countClass +
              " bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300";
          } else {
            tabClass =
              tabClass +
              " text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100";
            countClass =
              countClass + " bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300";
          }

          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleTabChange(item.value)}
              className={tabClass}
            >
              {item.label}
              <span className={countClass}>{item.count}</span>
            </button>
          );
        })}
      </div>

      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        {t("admin.users.note")}
      </p>

      <div className="mb-4">
        <SearchBox
          value={keyword}
          onChange={setKeyword}
          onSubmit={handleSearchSubmit}
          placeholder={t("admin.users.searchPlaceholder")}
          label={t("admin.common.search")}
        />
      </div>

      <div className="space-y-4">
        <ErrorMessage message={actionError} />
        <div className={contentClass} aria-busy={loading}>
          {content}
        </div>
      </div>
      <ConfirmDialog {...dialogProps} />
      <StaffFormDialog
        open={showStaffForm}
        onClose={handleCloseStaffForm}
        onCreated={handleStaffCreated}
      />
      {/* key: mở cho người khác thì tạo lại popup để ô nhập lấy đúng mã của người đó */}
      <StaffCodeDialog
        key={editingCodeUser ? editingCodeUser.id : "closed"}
        user={editingCodeUser}
        onClose={handleCloseEditCode}
        onSaved={handleCodeSaved}
      />
      <InviteResultDialog result={mailResult} onClose={handleCloseMailResult} />
    </div>
  );
}
