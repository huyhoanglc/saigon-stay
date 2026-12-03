import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SearchIcon } from "./Icons";
import { useQuickSearch } from "../hooks/useQuickSearch";

// Ô tìm nhanh trên banner trang chủ (bản lớn, có gợi ý bấm thử).
// Cách tìm dùng chung với thanh tìm kiếm trên header: xem hooks/useQuickSearch.js
export default function HeroSearch() {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const { search, busy, hint } = useQuickSearch();

  function handleSubmit(event) {
    event.preventDefault();
    search(text);
  }

  function handleChange(event) {
    setText(event.target.value);
  }

  // Bấm 1 gợi ý thì điền vào ô và tìm luôn
  function handleExample(example) {
    setText(example);
    search(example);
  }

  const examples = t("home.searchExamples", { returnObjects: true });
  let exampleList = null;
  if (Array.isArray(examples)) {
    exampleList = (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-emerald-100">{t("home.searchTry")}</span>
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => handleExample(example)}
            className="rounded-full bg-white/15 px-3 py-1 text-white transition hover:bg-white/25"
          >
            {example}
          </button>
        ))}
      </div>
    );
  }

  let hintText = null;
  if (hint !== "") {
    hintText = (
      <p role="status" className="mt-3 text-sm text-emerald-50">
        {hint}
      </p>
    );
  }

  let buttonText = t("home.searchButton");
  if (busy) {
    buttonText = t("home.searchThinking");
  }

  return (
    <div className="mt-6 max-w-2xl">
      <form onSubmit={handleSubmit} className="flex gap-2 rounded-2xl bg-white p-1.5 shadow-lg dark:bg-slate-900">
        <label htmlFor="hero-search" className="sr-only">
          {t("home.searchLabel")}
        </label>
        <div className="flex min-w-0 flex-1 items-center gap-2 pl-3">
          <SearchIcon className="h-5 w-5 shrink-0 text-slate-400" />
          <input
            id="hero-search"
            type="search"
            value={text}
            onChange={handleChange}
            maxLength={200}
            placeholder={t("home.searchPlaceholder")}
            className="w-full min-w-0 bg-transparent py-2 text-base text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60 sm:px-6"
        >
          {buttonText}
        </button>
      </form>
      {exampleList}
      {hintText}
    </div>
  );
}
