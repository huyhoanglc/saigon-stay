import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { SearchIcon } from "./Icons";
import { useQuickSearch } from "../hooks/useQuickSearch";

// Thanh tìm kiếm gọn trên header, dùng ở mọi trang (cách tìm: hooks/useQuickSearch.js).
//   autoFocus: tự đặt con trỏ vào ô (khi vừa bấm nút kính lúp trên điện thoại)
//   onDone(): gọi sau khi tìm được, để header đóng thanh tìm kiếm thả xuống
export default function HeaderSearch({ autoFocus, onDone }) {
  const { t } = useTranslation();
  // Mỗi ô 1 id riêng: trên màn nhỏ có lúc cả ô cạnh logo (đang ẩn) và ô thả xuống cùng nằm trong trang
  const inputId = useId();
  const [text, setText] = useState("");
  const { search, busy, hint, clearHint } = useQuickSearch();

  async function handleSubmit(event) {
    event.preventDefault();
    const applied = await search(text);
    if (applied && onDone) {
      onDone();
    }
  }

  function handleChange(event) {
    setText(event.target.value);
    clearHint();
  }

  let hintBox = null;
  if (hint !== "") {
    hintBox = (
      <p
        role="status"
        className="absolute left-0 right-0 top-full z-40 mt-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600 shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
      >
        {hint}
      </p>
    );
  }

  let iconClass = "h-4 w-4 shrink-0 text-slate-400";
  if (busy) {
    iconClass = iconClass + " animate-pulse text-emerald-600";
  }

  return (
    <form onSubmit={handleSubmit} className="relative w-full">
      <label htmlFor={inputId} className="sr-only">
        {t("home.searchLabel")}
      </label>
      <div className="flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 transition focus-within:border-emerald-500 focus-within:bg-white dark:border-slate-700 dark:bg-slate-800 dark:focus-within:border-emerald-500 dark:focus-within:bg-slate-900">
        <SearchIcon className={iconClass} />
        <input
          id={inputId}
          type="search"
          value={text}
          onChange={handleChange}
          maxLength={200}
          autoFocus={autoFocus}
          disabled={busy}
          placeholder={t("home.searchPlaceholder")}
          className="w-full min-w-0 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none disabled:opacity-60 dark:text-slate-100"
        />
        {/* Nhấn Enter là tìm; nút này để trình đọc màn hình có nút "Tìm" rõ ràng */}
        <button type="submit" className="sr-only">
          {t("home.searchButton")}
        </button>
      </div>
      {hintBox}
    </form>
  );
}
